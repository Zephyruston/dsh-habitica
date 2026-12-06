# dsh-plugin-template

一个 DeepSeek Harness (dsh) 插件模板:单包内含 host 工具、HTTP 路由与浏览器面板。

> 本目录是模板仓库的一半:**复制整个目录(含隐藏文件)作为新插件的仓库根来使用**,完整流程见[根仓库 README](../README.md) 的「用模板起步一个新插件」;改名 checklist 在 [CONTRIBUTING.md](CONTRIBUTING.md) 末尾。直接在本目录里开发也可以(模板维护视角)。

## 这是什么

这是一个**可直接安装运行**的模板插件——装进 dsh 后你会得到:

- **model tool** `template_greet`:模型可调用的示例工具(`ctx.tools.register` + `defineTool`,参数校验、输出渲染齐全)
- **HTTP 路由** `/dsh-plugin-template/api/greeting`:带每请求鉴权(`connection.requestRejection`,fail-closed 403)的 JSON 接口
- **浏览器面板**:挂载在 `main` slot 的 React 面板,fetch 上面的路由;侧栏入口挂 `sidebar.panellist`
- **配置 schema**:`greeting` / `uppercase` 常规字段 + `suffix` `.volatile()` 字段(设置页保存即生效,不重挂插件)
- **i18n**:zh/en 双语词典 + key 集一致性测试
- **完整工程链**:tsdown 双产物、oxlint(type-aware)、tsc strict、vitest per-file 100% coverage、lefthook、tag 驱动 npm 发布

把示例改名替换成你的功能,就是一个生产级插件的起点。

## 安装

需要 dsh 0.2.2+、Node.js ≥ 24.9。

本地开发安装:

```sh
pnpm install
pnpm run register     # dsh plugin --profile web add .
pnpm run web          # dsh web --no-open
```

发布后,用户只需:

```sh
dsh plugin --profile web add dsh-plugin-template
```

## 使用

装好后:

1. 侧栏出现「Greeting / 问候」入口,点开是示例面板,输入称呼按「问候」会请求 host 路由
2. 对话里对模型说「用 template_greet 跟 Ada 打个招呼」可以触发示例 tool
3. 插件管理页的「配置」里改 `suffix`(volatile 字段)保存后立即生效

## 目录结构

```
├── package.json            # dsh.bundle.patch / dsh.client 声明、exports、files 白名单、钉版依赖
├── cordis.patch.yml        # bundle patch 层(宿主 loader 行)
├── tsdown.config.ts        # host ESM + client CJS(ModuleLoader 协议 + bundle 纯度门)
├── vitest.config.ts        # host/client 双 project + per-file 100% coverage 阈值
├── .oxlintrc.json          # 官方同款 type-aware lint 规则集
├── lefthook.yml            # pre-commit staged lint / pre-push typecheck
├── src/host/               # Node 侧:name/inject/Config/apply + tool + route
├── src/client/             # 浏览器半:i18n + 面板 + slots 注册
├── src/shared/             # 双端共享纯函数
├── tests/                  # host(真 cordis Context)/ client(jsdom kit)/ shared
├── scripts/                # check 闸门 / register / watch / web / publish
└── .github/workflows/      # CI(pr-checks)与 Release(tag → npm publish)
```

## 开发

见 [CONTRIBUTING.md](CONTRIBUTING.md);agent 编码规范见 [AGENTS.md](AGENTS.md)。开发/发布/质量三个 skill 在仓库根 `.agents/skills/`。

## 改名

把模板变成你的插件:按 [CONTRIBUTING.md](CONTRIBUTING.md) 末尾的改名 checklist 全局替换 `dsh-plugin-template` 等标识。

## License

[MIT](LICENSE)
