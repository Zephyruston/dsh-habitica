---
name: dsh-plugin-publish
description: 发布 dsh 插件:先确认分发渠道(npm registry / GitHub Release 的 tgz 资产 / GitHub 源码),再执行对应流程,含版本兼容声明与发布后验收。当用户说"发版、发布、publish"、发预发布、改分发方式,或问 `dsh plugin add` 支持哪些来源时使用。
---

# dsh-plugin-publish

发布 = 让用户能用 `dsh plugin add` 装上。渠道有三条,产物、安装命令、验收方式都不同,**先说清楚要哪条,不要默认 npm**。

## 第 0 步:确认渠道(必须问)

用 AskUserQuestion 问,可多选(npm 与 Release 经常一起做):

- **npm registry** — 推包,用户 `add <包名>[@版本]`
- **GitHub Release** — 打 tag 并附 tgz 资产,用户 `add <tgz 路径或资产 URL>`
- **GitHub 源码** — 推 tag/commit,用户 `add github:owner/repo#<sha>`,安装时跑 `prepare` 构建

| 渠道 | 产物 | 用户 spec | 安装时构建 | 前置 |
|---|---|---|---|---|
| npm | registry 上的包 | `pkg`、`pkg@1.2.3` | 否 | `NPM_TOKEN`、包名可用 |
| GitHub Release | tag + `.tgz` 资产 | `./x.tgz`、资产 https URL | 否 | tag 与版本一致 |
| GitHub 源码 | 仓库的 tag/commit | `github:o/r#<40位sha>`、`git+https://…#<sha>` | 是 | `prepare` 自包含、用户授权 |

`add` 还接受本地目录(`.`、`file:`、`link:`)——装的是当前 checkout,不跑构建,先 `pnpm build`。git 源与 tgz 的版本兼容检查都在**安装之后**,失败回滚 profile 与 lockfile。

同一个包两端通用:`dsh web` 用 `--profile web`;DeepSeek Harness Desktop 用 Desktop 独占管理的 `desktop` profile——用户需先打开过一次 Desktop 并完全退出,用 Desktop 菜单 **Manage dsh Command…** 安装的 `dsh` 执行 `dsh plugin --profile desktop add ...`(npm 版 `dsh` 会拒绝),或在 Desktop 的 **Plugins → Add plugin** 添加包名/tgz/绝对路径。给用户的安装说明按端区分,Desktop 没有隔离 sandbox 验收环境,需在真实 Desktop 退出/重开验证。

## 三条渠道共用的前置

1. `pnpm run check` 全绿。`manifest`/compat 闸门是 `engines.dsh`、钉版、peer 与分线源码标记的唯一本地拦截;契约读 `compatibility.json`。
2. `pnpm pack --pack-destination dist` 后抽查 `tar -tzf dist/*.tgz`:必须含 `package/cordis.patch.yml`、运行入口、`locale/*.json`、icon、README。
3. tag 与 `package.json` 版本一致(判据同 `scripts/check-release-version.mjs`)。
4. 插件页资源齐:`icon`、`locale/<lang>.json` 的 `meta.title`/`meta.description`/`meta.detail`(细节见文末)。

## 渠道 A:npm registry

single-package:

```sh
pnpm run check
npm version patch            # 或 minor / prerelease --preid=rc
git push --follow-tags       # v* tag 触发 release.yml
```

monorepo(先统一改版本再打 tag):

```sh
pnpm run check
pnpm run bump 0.1.1
git commit -am "chore(release): v0.1.1" && git tag v0.1.1
git push --follow-tags
```

tag 触发 `release.yml`:全绿后构建、`pnpm pack` 并把 tgz 挂到 GitHub Release,再按是否配置 `NPM_TOKEN` 决定发不发 npm。带 `-` 的版本发 `next` dist-tag,稳定版发 `latest`;稳定版发完后 `npm view <pkg> dist-tags` 确认 `next` 没停在旧预发布上。

本地手动发布(备用):single `pnpm run release`(会先查重、必要时自动 bump,按版本选 dist-tag);monorepo `pnpm build && pnpm -r publish --access public --tag next`(稳定版把 `next` 换成 `latest`)。2FA 用 `NPM_OTP=123456` 前缀。

## 渠道 B:GitHub Release 附 tgz

```sh
pnpm run check
pnpm run build                         # monorepo 必须先构建;single 的 prepack 已含构建
pnpm pack --pack-destination dist
sha256sum dist/*.tgz                   # macOS: shasum -a 256
gh release create v0.1.1 dist/dsh-habitica-0.1.1.tgz \
  --title v0.1.1 --notes-file .tmp/release-notes.md
# 预发布加 --prerelease
```

- **monorepo 靠 `bundleDependencies`**:根包 `dependencies` 是 `workspace:^`,没有该字段时 pack 出的 tgz 会去 registry 找子包并 404(把子包 tgz 一起 `add` 也一样)。模板根包已声明全部子包;新增 workspace 依赖要同步数组,`pnpm run manifest` 会拦。
- 资产名带版本号,不要覆盖已发布的同名资产:profile 记录的是 URL 或绝对路径,覆盖会让旧安装指向新内容。
- notes 分三节:Install(给 `dsh plugin --profile web add <资产 URL>`)、What's New、Commits。
- 推 tag 后 `release.yml` 会建 Release(自动生成 notes)并挂 tgz;想自己写 notes,就先 `gh release create`(tag 不存在时它负责创建并触发 CI,CI 随后只补传资产)。

## 渠道 C:GitHub 源码

作者侧要求:

- `prepare` 必须自包含:只跑构建,不依赖 `.git`、不假设旁边有 monorepo checkout、不引工作区协议。pnpm 会为 git 依赖安装 devDependencies 再执行它。
- 推送语义化 tag(`v1.2.3`);要可复现就让用户锁完整 40 位 commit。
- 版本兼容照样生效:装完检查 `engines.dsh`,不满足则回滚。

用户侧:pnpm ≥10 默认拒绝执行依赖的 `prepare`,首次 `add` 会失败并打印 `allowBuilds` key,写进该 profile 的 `pnpm-workspace.yaml` 再重试。授权等于允许该包安装时在本机执行代码,只对可信源做。

模板仓库现状:

- single-package 的 `prepare` 是 `lefthook install || true && tsdown`:仓库内有 git 时装 hook,git 依赖的解包目录里跳过并直接构建,该渠道可用(实测)。
- monorepo 根包是 `workspace:^`,git 安装时报 `no package named ... is present in the workspace`,**不支持该渠道**;要么改用 tgz,要么重构成单包。

## 版本与兼容(三渠道共用)

- `compatibility.json` 是支持的 dsh 版本的唯一事实源;`engines.dsh` 必须严格等于它的分线 union,dsh peer 与 `@deepseek-ai/*` 精确钉版同步。安装与启动只看 `engines.dsh`;一旦声明它,`peerDependencies` 里的 dsh 范围**完全被忽略**(peer 只服务 pnpm 与类型检查)。
- dsh 用 semver 默认规则比较 `engines.dsh`(不带 `includePrerelease`):预发布只有在 range 里出现同 `major.minor.patch` 元组的预发布比较符时才匹配。所以 `>=0.3.0-alpha.1` 既不匹配 `0.4.0-alpha.1`,也不匹配 `0.4.0-rc.1`。跨线必须写**闭合分线**,例如 `>=0.3.0-alpha.1 <0.4.0 || >=0.4.0-alpha.1 <0.5.0`;不要写开区间 `>=0.3.0-alpha.1 || >=0.4.0-alpha.1`,semver 会把 `0.5.0`、`1.0.0` 也判为满足。
- 空串、非法 range、`workspace:` 拒绝所有版本;非字符串视为 manifest 损坏。
- 被拒的补救:`dsh plugin --profile <p> allow-version <pkg>@<ver> --dsh-version <exact> --accept-risk`,配套 `version-exemptions` / `revoke-version`;记录在 profile 的 `compatibility.json`,只对精确的包版本×宿主版本生效,升级不继承。自己维护的插件应改 range,而不是要豁免。
- 换 dsh 版本线时看插件仓库的 `UPGRADING.md`:先改 `compatibility.json`,再改 `engines.dsh`、peer、devDeps 和 host route 的源码标记,最后跑 `pnpm run check --full` 并在每条线上 sandbox 验证。

## 发布后验收

按渠道各取一份"用户视角"的产物,在隔离 `DSH_HOME` 里装:

```sh
# npm
DSH_HOME=$(mktemp -d) dsh plugin --profile web add dsh-habitica@0.1.1
# Release
gh release download v0.1.1 -p '*.tgz' -D .tmp/asset
DSH_HOME=$(mktemp -d) dsh plugin --profile web add ./.tmp/asset/dsh-habitica-0.1.1.tgz
# GitHub 源码
DSH_HOME=$(mktemp -d) dsh plugin --profile web add github:owner/repo#<40位sha>
```

然后逐项确认:

1. `dsh --profile web --dump-config | grep -A2 '== dsh-habitica'` 有该 layer
2. `dsh web --no-open --port 0` 日志不出现 `did not activate`;打开面板、调一次 tool
3. 插件页 title/description/icon/详情图与 locale 一致

安装时 pnpm 报 `peer dependencies have issues` 属正常:peer 由宿主运行时解析,不是失败。

插件页读包根 `icon`(优先于 `./icon` 导出)与 `locale/<lang>.json` 的 `meta.title`/`meta.description`/`meta.detail`。`meta.detail` 指向包内 `.md`(惯例 `docs/DETAIL.md`),旁边放一张 640×300 特性图,文档与图都必须在 `files` 白名单里;写坏的 `meta.detail` 不回退 README,直接报错。monorepo 根包目前没有 `icon` 与 `locale`,插件页只显示 name/description。

## 硬边界

- 不替用户默认渠道;用户说"发版"而未指定时,先问。
- 若保留 npm 线,凭据只放 `NPM_TOKEN` secret;不要把 token 写进任何文件。
- tag 与 `package.json` 版本不一致时不要绕过,先统一版本。
