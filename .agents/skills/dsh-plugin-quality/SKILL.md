---
name: dsh-plugin-quality
description: dsh 插件的代码质量闸门:提交前跑 check(lint/typecheck/duplication/manifest/coverage)、盖章机制、测试策略、编码铁律。当用户要提交代码、审查改动、修 lint/coverage 报错,或问本仓库的质量标准时使用。
---

# dsh-plugin-quality

质量闸门对齐 dsh 官方体系(deepseek-harness 的 run-gates/verify-*、dsh-context 的 check 闸门)。**任何提交前必须 `pnpm run check` 全绿**——闸门并发执行,日志留在 `.tmp/check-logs/`;绿跑会把 worktree 的 tree-hash 盖进 `.tmp/check.stamp`(60 分钟 TTL),内容未变时直接跳过,`--full` 强制全量重跑;闸门运行期间 worktree 被改动会拒绝盖章。单包与组合包各自独立跑。

## 分层:本地快闸门 vs CI 穷尽门禁

- **pre-commit(staged,快)**:lefthook 用 `.oxlintrc.staged.json`(`typeAware: false`)只 lint staged 文件并 `stage_fixed: true` 自动 re-stage;`git diff --cached --check` 查空白错误。
- **pre-push**:只跑增量 `pnpm run typecheck`。
- **check(提交前本地,必须)**:`lint`(oxlint type-aware)+ `typecheck`(tsc strict)+ `duplication`(jscpd 克隆检测)+ `manifest`(依赖钉版/发布白名单 lockstep)+ `test`。
- **CI**:build → lint → typecheck → duplication → test → **publint**(发布视图闭包检查)→ 产物契约抽查;release 另加 `bowenliang123/dsh-plugin-checker`(真实安装 + `--dump-config` 验证 bundle layer)+ tag/版本一致性。本地不要重复 CI 已跑过的检查;每个行为变更选能命中其回归的最小测试即可。

## 五个闸门

- **lint**:`pnpm run lint`(oxlint,type-aware)。规则集是官方同款(`.oxlintrc.json`),报错就改代码,不删规则。src 里用到 node 内建类型时,文件头加 `/// <reference types="node" />`(tsgolint 已知局限,官方同款处理)。
- **typecheck**:tsc strict 拉满(`strict` + `noUncheckedIndexedAccess` + `exactOptionalPropertyTypes` + `verbatimModuleSyntax`,类型导入必须 `import type`)。
- **duplication**:`pnpm run duplication`(jscpd,`minTokens: 60`)。发现克隆即失败;确需重复的代码块用 `/* jscpd:ignore-start */ ... /* jscpd:ignore-end */` 行内豁免;抽函数永远优于豁免。
- **manifest**(发布完整性 lockstep):单包是 `tests/compat/manifest.spec.ts`,组合包是 `pnpm run manifest`。强制:`@deepseek-ai/*` devDeps 全部精确 pin(npm 的 `latest` tag 是占位版本);`engines.dsh` 严格等于 `compatibility.json` 的闭合分线 union;probes 准入/拒绝正确;peer 与 devDeps pin 一致;每条支持线的源码标记存在(0.3/0.4 `auth: 'required'`);`exports`/`dsh.bundle.patch`/`icon` 引用的产物都在 `files` 白名单里;组合包三包版本必须一致。**适配新 dsh 版本线时这里会红,按插件仓库的 `UPGRADING.md` 改**。
- **test**:单包 vitest **per-file 100% coverage**(阈值在 `vitest.config.ts`,失败时自定义 reporter `scripts/coverage-uncovered-locations.cjs` 打印每个未覆盖点的 `path:line:col`);组合包 `node --test` 直接跑 TS 源。未覆盖的行通常是该删的死代码;确需豁免写在 config exclude 并给理由。i18n 有四重断言:key 集一致 / 无死 key(字典 key 必须被源码引用)/ 无 typo key(`t('...')` 必须存在)/ 占位符逐 locale 一致。

## 测试策略(写新功能时同步写测试)

- specs 直接 import `src/`,不 import `lib/`,无需先 build。
- host 侧:起真 cordis `Context` + `ctx.provide` fake service,把插件当真插件启动,断言注册内容与 `fiber.dispose()` 后的逆序清理(范例 `tests/host/index.spec.ts`)。
- client 侧:jsdom + 自建 mount/click/typeText kit(范例 `tests/client/harness.ts`)。
- 纯逻辑抽到 `shared/` 或独立模块再测;不 mock 被测对象本身。与外部服务联调前用 `scripts/dev-sandbox.sh`(隔离 `DSH_HOME` 的沙盒,不碰 `~/.dsh`)。桌面端没有隔离沙盒:先 `pnpm build`,完全退出 Desktop 后用 `pnpm run register desktop` 或 Desktop 插件页安装验证。

## 编码铁律(写码时即遵守,不靠闸门兜底)

- 代码、注释、测试、commit message 只用英文;Conventional Commits,一次提交只做一件事,不带 emoji。
- 源码与测试不写解释性注释;公开契约用类型与 `.description()` 自说明。工具指令(`/// <reference types="node" />`、`v8 ignore`、`jscpd:ignore-*`)除外。
- 每个源文件/测试文件 ≤ 1000 行;临时文件只放 `.tmp/`,用完即删。
- 一切注册都是 effect:disposer 交给 `ctx.effect` 管理,卸载后不留悬挂定时器、子进程、监听器。
- 配置错误 fail loud;可选 service 用 shape guard 降级(没有该能力就不挂对应功能,不 throw、不 pending)。
- 不新增 `as unknown`;收窄用具体类型。防内存泄漏:不缓存浅切片,保留数据要有界。
- UI 布局:面板宽度是壳的中心列,用 container queries;窄面板折行收拢,不出横向滚动条。

## 兜底

改动完成的标准 = `pnpm run check` 全绿 + 新行为有对应测试 + diff 自查无调试残留。三者缺一,视同未完成。向上规模时对齐官方的进阶门禁:coverage 豁免名单带理由、`verify-package-meta` 式 icon/exports 深检、对真实 dsh 源码的 compat seam 矩阵(参考 dsh-context `tests/compat/`)。升级 dsh 版本线时以 `compatibility.json` 为契约、按 `UPGRADING.md` 执行。
