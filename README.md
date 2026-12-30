# dsh-habitica

一个 DeepSeek Harness（dsh）插件，通过模型工具和浏览器面板管理 Habitica 任务、角色属性和游戏化数据。

## 功能

- 5 个模型工具：查询用户属性、查询任务、创建任务、更新任务、任务加减分
- Habitica 网页风格面板：习惯、日常任务、待办事项三栏，支持筛选、快速加减分和分栏创建任务
- 独立的奖励区，展示奖励任务和价值
- Host 侧 Habitica API 客户端，支持超时、取消、响应校验和稳定错误码
- 浏览器通过 `/dsh-habitica/api` 代理访问，API Token 不会暴露到前端
- 中文和英文界面文案

## 环境要求

- Node.js 24.9 或更高（dsh 0.4 自身要求 `^24.22.3 || >=26.13.1`）
- DeepSeek Harness `0.3.0` 线或 `0.4.0` 线（`0.3` 从 `alpha.1` 起，含 `rc.1` 至终版；`0.4` 从 `alpha.1` 起，含 `rc.1`–`rc.2` 与终版）
- 一个 Habitica 账号，或者自建的 Habitica 实例

## 安装

本项目通过 [GitHub Releases](https://github.com/Zephyruston/dsh-habitica/releases) 分发构建好的 `.tgz` 安装包，不发布到 npm。

1. 打开最新 Release，下载 `dsh-habitica-<version>.tgz`。
2. 将安装包安装到 web profile：

```sh
dsh plugin --profile web add /absolute/path/to/dsh-habitica-<version>.tgz
dsh web --no-open
```

请使用下载文件的绝对路径。不要使用 `github:Zephyruston/dsh-habitica` 或源码目录安装：Git 安装获取的是源码，不包含构建后的 `lib/` 产物，而且可能触发构建脚本授权。Release 中的 `.tgz` 已包含 host 和 client 产物，无需额外构建。

桌面端（DeepSeek Harness Desktop，同一份产物，无需单独构建）：先打开过一次 Desktop 并完全退出，再用 Desktop 自带的 `dsh` 命令安装到桌面端 profile：

```sh
dsh plugin --profile desktop add /absolute/path/to/dsh-habitica-<version>.tgz
```

也可以直接在 Desktop 的 **Plugins → Add plugin** 中添加该 `.tgz` 的绝对路径。`dsh` 命令需从 Desktop 菜单 **Manage dsh Command…** 安装（Linux AppImage 首次打开会提示 **将 dsh 命令添加到终端**，默认装到 `~/.local/bin/dsh`）；npm 安装的 `dsh` 会拒绝操作 `desktop` profile。安装完成后重新打开 Desktop。

更新时下载新版 `.tgz`，重新执行同一条 `add` 命令。卸载：

```sh
dsh plugin --profile web remove dsh-habitica
dsh plugin --profile desktop remove dsh-habitica   # 先完全退出 Desktop
```

## 支持的 dsh 版本线

`compatibility.json` 是支持的 dsh 版本的唯一事实源：分线范围、精确钉版、peer 范围和源码标记都由它校验。当前支持 `0.3.0` 线与 `0.4.0` 线；`engines.dsh` 是两条闭合区间的并集，不会声称支持未测试的版本线。

升级或新增 dsh 版本线时按 [UPGRADING.md](UPGRADING.md) 执行；`pnpm run check` 的 compat 闸门会拒绝开区间、钉版不符、peer 不一致或缺少源码标记的改动。升级前先跑 `pnpm run template:check -- --template <模板仓库路径>` 只读检查模板受管文件是否漂移。

## 配置实际 Habitica 账号

### 1. 获取 Habitica 凭据

打开 [Habitica](https://habitica.com/)，进入：

```text
右上角头像 → Settings → Site Data
```

复制：

- **User ID**
- **API Token**

API Token 相当于密码，不要分享给他人，也不要提交到 Git。

### 2. 在 dsh 插件设置中填写

启动 dsh web：

```sh
dsh web --no-open
```

然后打开：

```text
左侧 Plugins → Installed plugins → Habitica → View Habitica
```

配置表单位于插件详情页的说明和 Components 之间，标题是 **Habitica 账号**。它不是通用设置页里的项目。

填写以下字段：

| 字段 | 说明 |
| --- | --- |
| `baseUrl` | Habitica 实例地址，默认 `https://habitica.com`；自建实例时修改 |
| `userId` | Habitica 的 User ID |
| `apiToken` | Habitica 的 API Token，按密钥字段保存 |
| `clientName` | 发送给 Habitica 的 `x-client` 标识，默认 `dsh-habitica` |
| `requestTimeoutMs` | 每次 Habitica API 请求的超时时间，默认 `15000` 毫秒 |
| `taskLimit` | `habitica_list_tasks` 最多返回的任务数，默认 `100` |

保存后配置立即生效。未配置 `userId` 或 `apiToken` 时插件也会正常加载，Habitica 面板会显示配置引导；配置完成后点击面板右上角刷新即可，如果页面未更新再重启 dsh web。

### 3. 配置文件位置

Habitica 配置（包括 `userId` 和 `apiToken`）集中保存在独立目录，不再写入 profile 的 `cordis.patch.yml`：

```text
~/.dsh/habitica/config.json
```

设置了 `DSH_HOME` 时为 `$DSH_HOME/habitica/config.json`。web 端和桌面端共用这一份配置。也可以手动编辑：

```json
{
  "baseUrl": "https://habitica.com",
  "userId": "你的 User ID",
  "apiToken": "你的 API Token",
  "clientName": "dsh-habitica",
  "requestTimeoutMs": 15000,
  "taskLimit": 100
}
```

该文件只保存在本机，建议保持 `0600` 权限，不要提交到 Git。修改后重启 dsh web 或重新打开 Desktop。

### 4. 如果插件设置页没有显示

确认插件已经安装：

```sh
dsh plugin --profile web list
```

如果列表中没有 `dsh-habitica`，请重新安装 Release 中的 `.tgz`。

如果设置页不能打开，可直接编辑 `~/.dsh/habitica/config.json`，修改后重启 dsh web。

## 模型工具

| 工具 | 用途 |
| --- | --- |
| `habitica_get_user` | 查询用户资料、生命、法力、经验、等级、金币和职业 |
| `habitica_list_tasks` | 查询任务，可按习惯、日常、待办或奖励筛选 |
| `habitica_create_task` | 创建习惯、日常任务、待办事项或奖励 |
| `habitica_update_task` | 更新任务内容、类型、备注、优先级或价值 |
| `habitica_score_task` | 对任务执行 `up` 加分或 `down` 减分 |

示例对话：

```text
查看我的 Habitica 角色属性。
列出我今天的 Habitica 日常任务。
创建一个 Habitica 待办，叫“Review API integration”。
把 Habitica 的“Read”任务标记为完成。
```

## 浏览器面板

注册并配置后，dsh 侧栏会出现 **Habitica** 入口。面板支持：

- 刷新角色属性和任务
- 跨过 Habitica 每日起始时间后自动执行 Cron 并刷新日常任务；重新打开或聚焦面板时也会同步
- 习惯任务加减分
- 日常任务和待办事项完成 / 撤销
- 按栏创建习惯、日常任务、待办事项和奖励
- 宽屏三栏、窄屏单栏布局

## 本地开发

```sh
pnpm install
pnpm run build
pnpm run sandbox
```

`pnpm run sandbox` 会把插件安装到 `.tmp/dsh-home` 的隔离环境，不修改真实的 `~/.dsh`。

明确要安装到本地 web profile 时：

```sh
pnpm run register web
pnpm run web
```

本地注册的卸载用 `pnpm run unregister web`（桌面端 `pnpm run unregister desktop`，Desktop 完全退出后），会同时清理依赖、bundle 选择、锁文件与配置覆盖残留。

安装到桌面端（同一份产物，先打开过一次 DeepSeek Harness Desktop 并完全退出）：

```sh
pnpm build
pnpm run register desktop
# 重新打开 DeepSeek Harness Desktop
```

`register desktop` 要求 `dsh` 是 Desktop 安装的命令（菜单 **Manage dsh Command…**；Linux AppImage 默认在 `~/.local/bin/dsh`，可用 `DSH_DESKTOP_BIN` 指定）；npm 安装的 `dsh` 会拒绝操作 `desktop` profile。桌面端 profile 由 Desktop 独占管理，没有隔离 sandbox；改了代码需要重新 `pnpm build` 并重新打开 Desktop。不用 CLI 时可在 Desktop 的 **Plugins → Add plugin** 填仓库绝对路径或 tgz。桌面端配置可在插件详情页的 **Habitica 账号** 表单填写，或编辑 `~/.dsh/profiles/desktop/cordis.patch.yml`。卸载用 `pnpm run unregister desktop`（Desktop 完全退出后）。

## 验证

```sh
pnpm run check
pnpm run build
pnpm run publint
```

`pnpm run check` 包含 lint、严格类型检查、重复代码检查和每个源文件 100% 覆盖率要求。

## 发布

维护者升级版本号、提交代码，并推送对应的 `v<version>` tag。CI 会校验 tag、打包插件，并将 `.tgz` 作为资产上传到 GitHub Release；不使用 npm。

## 安全说明

Habitica API Token 只保存在 host 侧，仅写入 `~/.dsh/habitica/config.json`（或 `$DSH_HOME/habitica/config.json`）并发送到配置的 Habitica 实例，不会进入浏览器响应或客户端构建产物。

## License

MIT
