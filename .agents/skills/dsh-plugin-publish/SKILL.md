---
name: dsh-plugin-publish
description: 发布 dsh 插件到 npm:版本管理、兼容性声明、tag 驱动 release、prerelease dist-tag、发布后验证。当用户要发新版本、发 prerelease、适配新 dsh 版本、或问发布流程时使用。
---

# dsh-plugin-publish

发布 dsh 插件。发布 = 构建产物进 npm,用户安装时不执行任何构建脚本;禁止引导用户用 `github:` 源安装(会被 pnpm 拦 `prepare`)。

## 发布前检查

1. `pnpm run check` 全绿(lint + typecheck + coverage,详见 dsh-plugin-quality)。
2. `pnpm build` 后抽查产物:`lib/client.js` 以 `window.__ModuleLoader__.load(` 开头;`node --check lib/index.js` 过(monorepo 的 `pnpm build` 已内置这两项哨兵)。
3. `package.json` 的 `files` 白名单只含发布物,不含源码、tests、`node_modules`。
4. 更新 `README` 的安装命令、截图与 `locale/*.json` 的 `meta.description`(宿主插件市场按语言读它展示)。

## 版本与兼容性声明

- 版本号 X.Y.Z;prerelease 用 `-rc.N` / `-beta.N`。
- `engines.dsh` 是宿主准入闸门,写当前支持线的 floor:如 `">=0.2.2-rc.1 <0.3.0"`。
- semver 范围默认不跨 prerelease 元组:`>=0.2.2-rc.1` 匹配不到 `0.2.3-rc.1`。**适配新的 dsh 版本线时**,把 peerDependencies 与 engines.dsh 改成 union floors(官方 dsh-context 写法):`">=0.2.2-rc.1 || >=0.2.3-rc.1"`。
- devDependencies 里的 `@deepseek-ai/*` 同步钉到最低 floor 的精确版本,并在测试里断言(参考 dsh-context 的 `tests/compat/manifest.spec.ts` lockstep 测试)。
- 运行时探测宿主版本:低于 floor 时走零值 fallback 并提示升级,绝不崩(范例思路见 dsh-context `src/host/version.ts`,本地模板仓库 `reference/` 下)。

## 发布流程(tag 驱动,CI 负责 publish)

single-package(单包):

```sh
pnpm run check
npm version patch        # 或 minor / prerelease --preid=rc
git push --follow-tags   # 推 v* tag 触发 .github/workflows/release.yml
```

monorepo(组合包,先统一改版本再打 tag):

```sh
pnpm run check
pnpm run bump 0.1.1      # 根包与全部子包原子升版
git commit -am "chore(release): v0.1.1" && git tag v0.1.1
git push --follow-tags
```

CI 会:typecheck → build → lint → test → 校验 tag 与 package.json 一致(`scripts/check-release-version.mjs`)→ `npm publish`。带 `-` 的版本自动发到 `next` dist-tag,稳定版发 `latest`。

本地手动发布(备用):`pnpm run release`(single)或 `pnpm -r publish --access public`(mono);2FA 时 `NPM_OTP=123456` 前缀。

## 发布后验证

1. `npm view <包名> version` 与 dist-tag 符合预期。
2. 干净环境装一遍:`dsh plugin --profile test add <包名>` → `dsh web --no-open` → 日志出现插件 loaded、插件面板/工具可用。
3. 用 `dsh --profile test --dump-config` 确认 patch 行插入正确。
4. 发 GitHub Release:notes 按 Install / What's New(Features/Fixes/Changes)/ Commits 分节;关联并关闭已解决的 issue。
5. 可选:把插件提交到第三方 plugin index(JSON 索引,格式见 dsh 文档 `docs/user/guide/plugin-market.md`),并给仓库加 `dsh-plugin` topic。

## 硬边界

- CI 发布凭据只放 `NPM_TOKEN` secret;不要把 token 写进任何文件。
- tag 与 package.json 版本不一致时 CI 会拦下;不要绕过,先统一版本。
- 一次发布只做一件事;发完先验证再继续下一件事。
