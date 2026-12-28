# 升级到新的 dsh 版本线

`compatibility.json` 是支持的 dsh 版本的唯一事实源。`package.json` 的 `engines.dsh`、dsh peer 范围和 `@deepseek-ai/*` 精确钉版都必须与它一致；compat 闸门会在 `pnpm run check` 时校验。

## 第 0 步:同步模板受管文件

如果仓库有 `.dsh-template.json`,先运行:

```sh
pnpm run template:check -- --template <模板仓库路径>
# 或 DSH_TEMPLATE_HOME=<模板仓库路径> pnpm run template:check
```

它只读,报告模板是否落后、`UPGRADING.md`/skills 是否漂移、`compatibility.json` 是否缺少模板新增的版本线,以及本地 `engines.dsh`/钉版/peer/源码标记是否一致。

按报告同步**受管文件**:`.agents/skills/*`、`UPGRADING.md`、`compatibility.json` 的 `schema/lines/current`(不要照抄 `pins`/`peers`,它们按本插件当前线填写)、`AGENTS.md` 的 Compatibility 段、`.github/workflows/`、`scripts/` 里的 compat/产物闸门。不要动 `src/`、README、locale、业务测试。

模板仓库不在本地时,先 clone 或更新到最新 `dsh-v*` tag;模板仓库路径也可以指向集合仓库根或具体模板目录。

## 范围规则

每条线写闭合区间，例如：

```text
>=0.3.0-alpha.1 <0.4.0 || >=0.4.0-alpha.1 <0.5.0
```

不要写 `>=0.3.0-alpha.1 || >=0.4.0-alpha.1` 这种开区间。semver 会把 `0.5.0`、`1.0.0` 也判为满足，等于静默声称支持未测试的版本线。

## 新增一条线

1. 在 `compatibility.json` 的 `lines` 增加一条：`id`、闭合 `range`、该线需要的源码标记 `markers`。
2. 把 `current` 指向新线，更新 `pins`（新线实际依赖的精确版本）、`peers` 和 `probes`（准入/拒绝样例）。
3. 让 `engines.dsh` 等于所有 `range` 用 `" || "` 连接的结果；所有 dsh peer 同步改成同一个 union。
4. 在 host route（单包 `src/host/route.ts`，组合包 `packages/host/src/route.ts`）保留或增加该线的源码分支和标记；新增线要同步更新测试。
5. `pnpm install` 更新 lockfile。
6. `pnpm run check --full` 全绿。
7. 用隔离 `DSH_HOME` 的 `pnpm run sandbox` 在每条支持的线上真实安装、启动并验证面板与 tool。
8. 更新 README、AGENTS、CONTRIBUTING 里的版本说明和安装命令。

## 禁止

- 只放宽 `engines.dsh`，不升 devDeps、不补源码分支、不补测试。
- 声称支持 0.2，却删掉 `connection.requestRejection` 鉴权 fence。
- 声称支持 0.3 或 0.4，却把 `auth` 改成 `'anonymous'`，或依赖未经测试的默认行为。
- 安装 npm 的 `latest`；dsh 子包的 `latest` 可能是占位版本，必须查真实版本并精确钉住。
- 直接把旧仓库的 skill 或 AGENTS 当作最新说明；以本仓库的 `compatibility.json` 和本文件为准。

## 来源记录

`.dsh-template.json` 记录生成时使用的模板形态、来源仓库、base commit/tag、生成时间、改名表和 skill 哈希。不要手改或改名；升级时用它判断基线。模板集合仓库的只读 `fleet-doctor` 会读取它，报告是否落后或偏离契约。

## 验证

```sh
pnpm install
pnpm run check --full
pnpm build
pnpm run publint
pnpm run sandbox
```

compat 闸门会检查：`engines.dsh` 等于 union、钉版等于 `compatibility.json`、peer 范围一致、probes 准入/拒绝正确、每条线的源码标记存在。任何一项不满足都视为未完成，不要绕过。
