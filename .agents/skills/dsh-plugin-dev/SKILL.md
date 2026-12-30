---
name: dsh-plugin-dev
description: 开发 DeepSeek Harness (dsh) 插件:插件类型决策(服务模型/UI 面板/外部接入/插件生态)、双端架构决策、能力注册(tool/route/slot/locale/config)、本地调试循环。当用户要新建 dsh 插件功能、注册 model tool、添加浏览器面板、写配置项,或问 dsh/cordis 插件 API 怎么用时使用。
---

# dsh-plugin-dev

开发 DeepSeek Harness (dsh) 插件。单包形态是 host + client + tool 同包,组合包形态是根 bundle + 子包。改动任何插件代码前,先读仓库根的 `AGENTS.md`;支持的 dsh 版本线和源码标记以 `compatibility.json` 为准,新增线按 `UPGRADING.md`。

## 第一步:确定插件类型(新建时先问,不要猜)

用户说"做个 dsh 插件"时往往只会描述愿景。先用 **AskUserQuestion 问两个问题**——主类型(4 选 1)与伴随能力(多选)——再动工。类型决定 `inject`、注册 API 与包形态;用户已明确说清的部分不用重复问。

### 主类型(单选)

**1. 服务模型** —— 给模型加能力,或改它的行为
- 加工具:`ctx.tools.register(defineTool({...}))`(defineTool 是 typed 助手;也直接收 raw JSON Schema ToolDefinition,MCP 桥就是"发现工具 → register")
- 加技能:`inject: ['skills']` + `ctx.skills.registerProvider(...)`,candidate 带 `rank: 600`(让位用户自装同名 skill)
- 加子代理:`ctx.subagents.registerProvider(...)`(spawn/fork 协议由提供方定义)
- 改行为(钩子插件):`ctx.on('tools/pre-execute')` waterfall 权限门(返回 deny / ask 配 `ctx.approval` 应答,放行调 `next()`);`tools/execute` 包裹(超时/重试/指标,仅可替换 `exec.signal`);`tools/result` 观察审计(不可变结果);`agent/pre-step`(压缩/压力检查)
- 改提示词:`inject: ['systemPrompt']` + `systemPrompt.section()`(带排序与 scope;勿破坏活跃的 PTC/结构化输出协议段)

**2. 服务用户(UI)** —— Web 界面扩展,host 半可以很薄
- 一级面板:`ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: 包名 }, props => h(Panel, props)))` + 侧栏入口挂 `'sidebar.panellist'`
- 右栏工作区:`sidebarRightTabs.register({ id, kind, patterns: ['*.pdf', ...] })`(patterns 抢对应资源的打开权,agentero pdf 范例)+ 槽 `sidebar.right.pane.tab`
- 会话内挂件:`conversation.chat.node`(keyed 业务节点渲染器)/ `conversation.input.dock`;自定义工具卡:`tool.call.toolview`(按工具 wire 名 keyed)
- 全局浮层/主题/右键菜单/快捷键:`shell.overlay`、`theme.register`、`contextMenus`、`shortcuts`
- 向**别人声明**的槽贡献内容必须 `ctx.slots.inject('槽名', ...)`,不能裸 register

**3. 接入外部** —— 把外部世界带进 harness
- HTTP API / 独立应用:`inject: ['webServer']` + `ctx.webServer.register({ kind: 'prefix', path, auth: 'required', handler })`;dsh 0.3+ 鉴权在路由上声明(`'required'` 默认 / `'anonymous'` / `'deny'`,也可传函数),未通过则在 handler 之前被拒,handler 可选接收 `peer` 参数;当前支持线(0.3/0.4)统一写 `auth: 'required'`,不要再带 0.2 的 `connection.requestRejection` 兼容分支(范例 `src/host/route.ts`);POST + buffered body 走 `ctx.get('connection').fetch.register`(dsh-context 的 14 条 API 范式)
- 协议驱动(别的客户端接进来):经 `agents` 创建/恢复 agent,把协议请求映射为 `followup()`/`cancel()`(ACP stdio 模式,上游 packages/acp 是完整样本)
- 新模型 provider:`ctx.llm.registerAdapter(providers, adapter)`(LlmAdapter 子类)

**4. 服务插件(生态基建)** —— 给其他插件当地基
- host 侧服务:`class X extends Service` + `declare module '@deepseek-ai/cordis' { interface Context { x: X } }`,消费方 `inject: ['x']`
- client 侧服务:`ctx.provide('服务名', ...)`,消费方包的 `dsh.client.inject` 写提供方包名(agentero 的 `agentero` 服务范例)
- 跨端 API:host `typert.remotes.register(...)`,client 得到 `remote.<namespace>` 服务
- 自定义槽位:在 `contract/slots.ts` 里 `declare module '@deepseek-ai/dsh-client-ui-slots' { interface SlotMap }`,其他包 `slots.inject` 往里填(agentero 的 `agentero.pdf.notes` 范例)

### 伴随能力(多选,叠加到主类型上)

- **设置卡**:Config schema(schemastery)自动出现在 Plugins 页表单;需即时生效不重挂的字段 `.volatile()`(运行时 `config.字段.get()` 现读),凭据类 `role('secret')` 阻止进表单;深度定制走 `ctx.inject(['configForms'])` + `configForms.whileServed` + `plugins.bundle.config` 槽
- **会话数据观察**:`ctx.on('session/event', (_session, event) => ...)`——持久会话事件(assistant settlement、轮次边界、tool/call、tool/result)都从这里来;统计/审计/洞察类插件的原料。注意 `turn/*`、`tool/call` 是事件类型不是 Cordis 事件名
- **斜杠命令/输入触发**:client `inputTriggers.registerSource({ trigger: '/', name: '命令名' })`(dsh-context 的 `/context` 范式)
- **多语言**:`ctx.locale.register(命名空间, { en: {...}, zh: {...} })` + `ctx.locale.bind`;zh/en 是源语言,必须有测试保证各语言 key 集一致

### 真实样本对照(本地有 `reference/` 时,动手前值得开箱读)

| 样本 | 能力组合 |
|---|---|
| `dsh-context` | 洞察型天花板:session projections ×3 + 14 条 POST 路由 + prompt 前后缀注入 + 7 类槽位 + `/context` 命令 + 设置卡 + 8 语 locale;**无 tool** |
| `dsh-guizang-design` | skill 生态型:5 skill + 2 tool + webServer 页面 + iframe 面板(client 半极薄,主题/语言跟随) |
| `dsh-media-desk` | 独立应用型:约 20 条 API + 自管 JSON 设置 + 全屏 `main` 面板 + 侧栏入口 |
| `agentero-dsh-plugin` | monorepo 编排:1 个重 host 包(5 tool + 大 API 面)+ client 服务包 + 3 个纯 UI 面板包;包间 client 服务注入 + 自定义槽 + sidebarRightTabs |

### 包形态(类型定了再选)

| 需求 | 形态 | 范例 |
|---|---|---|
| 单包能装下的全形态(host + client + tool) | 单包仓库根 | `src/host/` + `src/client/` |
| 多个子插件组合发布,或大插件按功能拆包(重 UI/多面板/服务+面板分离) | 组合包仓库根 | `packages/host` + `packages/panel`;agentero 是 1+4 范例 |
| 纯 host(工具/钩子/接入,无界面) | 单包,删掉 `src/client/` 与 `dsh.client` 声明 | — |

不新建插件时跳过本节,直接用仓库已有结构。

## 双端架构(每端各一个入口)

- **host 半**(Node,`src/host/index.ts`):导出 `name`、`inject`(硬依赖的 service 数组)、`Config`(schemastery schema)、`apply(ctx, config)`。注册的生命周期规则见下方"注册细节铁律"。
- **client 半**(浏览器,`src/client/index.ts`):导出 `inject` + `apply(ctx)`。构建产物 `lib/client.js` 必须以 `window.__ModuleLoader__.load({ id, factory: (require) => {` 开头——`pnpm build` 后抽查文件头。
- client 侧**不要 import 宿主包的值**(react 除外,构建时 external);service 用 duck-type face(本地 interface + `ctx.get() as Face`),跨插件协作走 cordis service,不走跨包 import。
- package.json 关键声明:`dsh.bundle.patch` 指向 `cordis.patch.yml`;带界面的包加 `dsh.client.platform: "web"`;`exports` 必须含 `.` 与 `./client`;`files` 只带构建产物、patch、locale、icon。
- 同一份插件在 `dsh web` 与 DeepSeek Harness Desktop 两端通用:Desktop 是 Electron 壳,加载同一套 Web 应用与 client bundle,`platform: "web"` 不需要 desktop 变体;差异只在安装/调试入口(Desktop 独占管理 `$DSH_HOME/profiles/desktop`)。

## 面板 UI 实现层(先问 modern-web-guidance 再动手)

写/改 client 侧的**UI 实现层**——主面板、右栏 tab、会话挂件、浮层的布局、交互、样式、动画、可访问性、浏览器 API 用法——时,若仓库装有 `modern-web-guidance` skill,先查单一主题再写实现:优先按它的流程 search/retrieve(一次一题,2–5 个英文词,如 `"confirmation modal dialog"`;CLI 离线本地运行,仅首次 npx 需下载包);npx 挂起或离线时直接检索本地语料 `.agents/skills/modern-web-guidance/guides/`(按主题 rg + Read,如 `ui-components/dialog.md`)。TSX 按它的 React 适配规则落地。仅注册结构、i18n、config、host 侧的改动不用查它。

指南结论与 dsh 环境约定冲突时,约定优先:主题跟随 shell,不自带 dark mode/全局 reset(范式 `src/client/styles.ts`:`background: transparent` + `color: inherit` + `color-mix(in oklab, …)`);样式经 `ensureStyles()` 以插件前缀命名空间注入;文案走 `ctx.locale` 不硬编码。

## 注册细节铁律

类型选型见第一步;这里只放容易踩坑的注册细节(范例见仓库根的 `src/host/`):

- **model tool**:`ctx.tools.register(defineTool({ name, description, parameters, output: { schema, render }, execute }))`。`render(args, value)` 第二参才是返回值;description 写清路径约定与去重规则;结果截断防上下文爆炸。错误契约(dsh ≥0.2.2-rc.2):预期失败抛带稳定 `code` 的 `HarnessError` 子类——registry 只对它保留 `error.name`/`error.code`,普通 `Error` 一律归为未分类失败;DSL 没表达的参数约束手检后抛 `ToolArgsError`;取消时让 `exec.signal` 的 reason(或依赖抛出的 `AbortError`)原样传播,不要换成别的 `Error`。类与码表见官方 `dsh-error-handling` skill。
- **一切注册都是 effect**:所有注册与监听包在 `ctx.effect(() => 注册, '标签')` 里,`ctx.on(...)` 的监听器同理——插件卸载时自动逆序清理;需要手动清理的资源(网络连接等)在 effect 里返回 disposer。
- **可选依赖不强 inject**:服务可能缺席时用 `ctx.get('名字')` 现场取并判空,`inject` 只留给硬依赖——inject 的服务消失会连带 dispose 本插件,重新出现才重挂。

## 本地调试循环

**所有加载测试默认在 sandbox 进行,永不触碰用户的 `~/.dsh` 与用户正在跑的 dsh web。**`pnpm run sandbox`(`scripts/dev-sandbox.sh`)把插件装进隔离 `DSH_HOME`(`.tmp/dsh-home`,已 gitignore)并在 OS 分配的空闲端口起 `dsh web`,与用户环境零交集。

1. 改 `src/` 代码。
2. `pnpm build`;想免手动重建就后台跑 `pnpm run watch`(改动即重建产物)。
3. `pnpm run sandbox`,打开终端打印的带 token URL(每次启动都会重装最新产物、换新端口)。
4. 只改已有 patch 行的 `config` 时 cordis 会热替换;volatile 字段改完保存即生效;改了代码必须重启 sandbox。

冒烟测试不装包、直接加载 TS 源码时,写一份**不提交**的 `dev.patch.yml`(patch 里必须绝对路径),同样在隔离环境启动(`DSH_HOME` 不带隔离会加载用户真实 profile 的全部插件,还抢默认端口):

```sh
DSH_HOME="$PWD/.tmp/dsh-home" dsh web --patch ./dev.patch.yml --no-open --port 0
```

```yaml
- insert:
    - id: dsh-habitica
      name: /绝对路径/到/仓库根/src/host/index.ts
```

**例外**:仅当用户明确要求"装进我的 dsh web"时,才用 `pnpm run register web`(写真实 `~/.dsh/profiles/web/`)+ `pnpm run web`——这两条会把开发中的插件加载进用户日常使用的 web,不得默认走。撤回本地注册用 `pnpm run unregister web`(同时清理依赖、bundle 选择、锁文件与配置覆盖)。

**桌面端验证**:插件已 `pnpm build` 后,先打开过一次 DeepSeek Harness Desktop 并完全退出,再跑 `pnpm run register desktop`(要求 `dsh` 是 Desktop 安装的命令;Linux AppImage 即首次提示的 **Add dsh command to terminal**,默认在 `~/.local/bin/dsh`,脚本优先选它并支持 `DSH_DESKTOP_BIN` 覆盖;npm 版 `dsh` 会拒绝 `--profile desktop`),然后重新打开 Desktop。不用 CLI 也可在 Desktop 的 **Plugins → Add plugin** 填仓库绝对路径或 tgz。桌面端直接写真实 `desktop` profile,没有隔离 sandbox,也没有 `dev.patch.yml` 入口;改了代码需重新 build 并重新打开 Desktop。仅当用户明确要求装进其 Desktop 时才执行 `register desktop`;卸载用 `pnpm run unregister desktop`(Desktop 完全退出后)。

## 硬边界

- 不把本机绝对路径写进会提交的 `cordis.patch.yml`;sandbox 里需要的本机 patch 配置写 `.tmp/dsh-home/profiles/web/cordis.patch.yml`(`.tmp/` 已 gitignore,不会进库)。
- 依赖钉版:`@deepseek-ai/*` 在 devDependencies 里精确 pin(如 `0.4.0-rc.2`;cordis/schemastery 跟随 dsh 该版本的依赖声明,如 `4.3.0` / `3.21.0`),运行时需要的再进 peerDependencies;npm 上这些子包的 `latest`/`next` tag 可能滞后,绝不能装 `latest`,要用 `npm view <pkg> versions` 确认真实版本。支持的线和精确钉版统一写在 `compatibility.json`,compat 闸门会校验。
- 改完代码提交前走 dsh-plugin-quality 的 check 闸门,全绿才算完成。
