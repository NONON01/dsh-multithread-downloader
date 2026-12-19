# 多线程下载器 · DSH 插件

[![npm](https://img.shields.io/npm/v/dsh-multithread-downloader?style=flat-square)](https://www.npmjs.com/package/dsh-multithread-downloader)
[![license](https://img.shields.io/badge/license-MIT-blue?style=flat-square)](LICENSE)

**为 [DeepSeek Harness](https://github.com/deepseek-ai) 提供原生文件下载能力。**
基于 HTTP Range 的分片并行传输、断点续传、指纹校验、连接预算与自适应调度全部运行于 Host 进程，Agent 通过 `downloader` 工具调用，Web GUI 呈现任务面板与实时进度。

> A multi-threaded (HTTP Range) downloader plugin for DeepSeek Harness. Provides a native `downloader` tool for the agent and a live progress panel, with resumable transfers, fingerprint verification and adaptive concurrency.

![下载器面板](https://cdn.jsdelivr.net/gh/NONON01/dsh-multithread-downloader@main/docs/screenshots/panel-tasks.png)

## 能力概览

| 场景 | 实现机制 |
|---|---|
| Agent 获取远端文件 | `downloader({ action: 'add', url })` 创建任务，分片并行写入本机磁盘，进度在面板与对话条同步呈现 |
| 分钟级任务的结果等待 | `list` 携带 `waitSeconds` 单次阻塞至完成；`etaSeconds` 提供剩余时间预估 |
| 源站限流与风控 | 命中 403/429/503/567 后按注册域降低并发、叠加聚合限速与冷却重试，各域独立计权 |
| 下载期间的本机负载 | 每 2 秒采样 CPU 与内存，持续高负载时收缩并发，压力回落后逐级恢复 |
| 高频小文件 | 低于静默阈值的任务静默完成，面板与对话条仅呈现达到阈值的任务 |
| 需要登录态的地址 | 站点 Cookie 管理与 `cookies` 工具提供凭据注入，主流平台自动补预设 Referer |

## 安装

**npm**

```bash
npm i dsh-multithread-downloader
```

或以 bundle 形式在 DSH 插件管理中安装，重启或热重载后生效；面板入口位于侧边栏「多线程下载器」。

**运行环境**

- DSH `>=0.2.1-rc.2`，已在 `0.2.2-rc.5` 与 `0.3.0-rc.1` / `0.3.0-rc.2` / `0.3.0-rc.4` 上验证
- Node `>=22`
- 传输对象为 HTTP/HTTPS 直链

**DSH 版本兼容**

`0.3.0-rc.1` 的客户端破坏性变更不涉及本插件用到的接口，升级后无需改动即可加载（bundle `enabled`、fiber `active`、三个界面插槽全部就绪）：

- React 19 运行时：客户端组件仅使用 `createElement` / `useState` / `useEffect` / `useCallback` / `useRef`，未调用 `ReactDOM.render`、`findDOMNode` 等已移除接口，也未打包自带的 React 副本
- `ui-slots` 动态插件化：未引入 `ui-slots` / `ui-primitives` / `ui-dockkit`，三个插槽沿用既有名称（`main`、`sidebar.panellist`、`conversation.input.dock`）
- Web 注册点调整：仅调用 `ctx.webServer.register`，不使用 `renderIndex` / `collectIndexInjections`
- 工具与执行环境：四个工具均为无条件注册，不引用 `tool-executor-*` 包名，不涉及执行环境守护进程

`0.3.0-rc.2` 的升级指引共四项，均围绕自动电脑操作与内置聊天预设（CUA 默认开启、默认提供 `computer-use` 技能、旧原生构建产物清理、聊天模式工具收窄为网页工具），与本插件无关；`0.3.0-rc.3` 与 `0.3.0-rc.4` 没有新增任何升级指引条目。升级到 `0.3.0-rc.4` 后 bundle 直接为 `active`。

跨版本升级本插件只需重新启用 bundle；若 DSH 版本超出清单声明的 peer 范围（`@deepseek-ai/dsh`），插件管理会以 `incompatible-version` 跳过加载，此时升级本插件或等待兼容版本即可。

## 功能特性

### 传输

- HTTP Range 分片并行；源站返回完整响应（200）时切换为单连接传输
- 断点续传：续传前与收尾阶段均以 ETag / Last-Modified 指纹复核，分片请求携带 `If-Range`，源文件变更时整个任务重新传输
- 分片级指数退避重试（识别 `Retry-After`）、请求超时、镜像回退、批量 URL（单次上限 20 个）
- 停滞看门狗：以窗口吞吐识别半死连接并轮换连接组，该路径独立于重试预算；连续两轮判定为慢速链路时标记 `slow` 并继续传输
- 校验算法：SHA-256 / SHA-512 / SHA-1 / MD5 / CRC32；任务启动前检查目标磁盘可用空间
- 自定义请求头（Cookie / Referer / Authorization）；401/403 响应附带缺失凭据类型
- 站点 Cookie 管理：按一级域分组，标注过期状态，支持全选、批量删除与逐条编辑
- 主流平台预设 Referer：GitHub / Google Drive / 百度网盘 / 腾讯云 COS / 阿里云 OSS / 123 云盘 / 蓝奏云 / MediaFire / MEGA / B 站 / Hugging Face 等；用户显式提供的请求头优先
- 跟随重定向并复用最终地址（如 GitHub Release 的签名 CDN 直链），分片请求直接命中终态 URL

### 调度与自适应

- 连接预算：连接数 = 并发任务数 × 单任务线程数，默认 16（范围 1..128），超出部分排队；工具调用指定的线程数同样受该预算约束
- 设备负载自适应：每 2 秒采样 CPU / 内存，持续高负载才收缩（规避握手尖峰），空闲时回到设定值
- 站点风控自适应：按注册域独立降档、聚合限速与冷却
- 全局限速（KB/s）按令牌桶在全部任务间共享
- 分片数按文件大小自动取 4/6/8；运行期若每条连接均被限速且全局预算有余量，则逐步切分剩余区间并爬升至 8 条连接，先完成的分片将连接交还调度器，收尾阶段维持满并发，已下载字节原地保留

### 界面

- 侧边栏面板：任务列表、进度条、速度、剩余时间与大文件速度曲线
- 三种列表密度：**基本**（名称 / 状态 / 进度）、**详细信息**（默认，附大小 / 速度 / 线程 / 路径）、**完整**（附速度曲线与提示）
- 对话输入框上方的实时进度条：多任务分段呈现，包含百分比、速度与预估剩余时间
- 「设置」卡片集中全部选项，默认收起，标题栏显示当前并发、限速、阈值与 DoH 状态
- 目录选择复用 DSH 的目录选择能力（桌面壳调用系统对话框）；其余环境由面板提供路径输入

![对话进度条](https://cdn.jsdelivr.net/gh/NONON01/dsh-multithread-downloader@main/docs/screenshots/dock.png)

### Agent 配套工具

- `doh_lookup`：经 DNS over HTTPS 解析 A/AAAA/CNAME/TXT/MX 等记录，本机 DNS 不可信时获取真实地址
- `http_probe`：仅发送 HEAD 或单字节 Range 请求，返回大小、Range 支持、ETag 与 403 原因，不传输正文
- 两个工具各自独立于下载任务，连接预算仅由下载任务占用

## 工具接口

```js
// 新建任务（返回任务 id、保存路径、剩余字节与 ETA）
downloader({ action: 'add', url: 'https://example.com/big.iso' })

// 单次阻塞等待至完成或超时
downloader({ action: 'list', id: 'a1b2c3d4', waitSeconds: 120 })

// 任务控制
downloader({ action: 'pause', id: 'a1b2c3d4' })
downloader({ action: 'resume', id: 'a1b2c3d4' })
```

任务对象字段：`status`、`progress`、`speed`、`remainingBytes`、`etaSeconds`、`path`、`error`。静默任务同样可由 `list` 查询。看门狗轮换连接时附加 `stallNote` 与 `stallResets`；判定慢速链路时置 `slow: true` 并暂停 ETA 输出。

## 面板与设置

![面板](https://cdn.jsdelivr.net/gh/NONON01/dsh-multithread-downloader@main/docs/screenshots/panel.png)

设置集中于面板底部的「设置」卡片，分四组：**连接与带宽**、**下载与续传**、**Agent 与阈值**、**网络与站点**。收起态标题栏显示并发数、限速、静默阈值与 DoH 状态。

- **并发限制数**：1..128，默认 16；约束连接总数（并发任务数 × 单任务线程数），工具调用与手动下载均在其中
- **静默下载阈值**：默认 16 MB；作用于 Agent 发起的任务，手动下载始终显示
- **单线程阈值**：默认 4 MB；低于该值的 Agent 任务以单连接传输
- **Agent 自主模式**：默认开启，允许 Agent 指定 `threads` / `singleThread`
- **DoH 解析** / **GitHub 模式** / **预设 Referer**：前两项默认关闭并附开启说明；Referer 默认开启，用户显式提供时不覆盖
- **Cookie 管理**：新建下载卡片右上角入口，四个页签——已保存 / 从浏览器导入 / 手动填写 / 批量粘贴。已保存视图按一级域分组（`example.com` 下挂子域），逐条显示名称、路径、到期与状态（已过期为红色、有效为绿色、会话 Cookie 默认配色）；支持全选、批量删除、按组删除与单条重编辑（清空到期即转为会话 Cookie）

全部设置持久化至 profile 目录的 `multithread-downloader.json`，Host 重启后恢复。

## 站点 Cookie 来源

| 通道 | 适用环境 | 机制 |
|---|---|---|
| 手动填写 / 批量粘贴 | 任意 | 表单录入；文本解析支持 Cookie 头、逐行、DevTools 表格、JSON 与单条表单 |
| 浏览器扩展桥 | Edge / Chrome / Brave 等 Chromium 系 | 插件目录 `extension/` 为最小 MV3 扩展，加载后凭固定扩展 ID 自动连接；Cookie 由浏览器进程内 `chrome.cookies` 解密后经 `127.0.0.1:53821` 回传整份快照，面板勾选站点后直接在 Host 侧完成导入 |
| Firefox 直接读取 | Firefox | `cookies.sqlite` 以明文存储 Cookie；读取 `profiles.ini` 列出配置，只读打开目标库，活库回退为临时副本（副本在读取后删除），原文件保持不变 |
| Agent 转写 | 任意 | Cookie 文本直接交 `cookies({ action: 'save' })`；图像由 Agent 模型转写为文本后提交同一接口 |

所有通道按域过滤后写入站点 Cookie 存储，合并规则为「域 + 路径 + 名称」覆盖、其余保留。Cookie 值仅在 Host 内存与 profile 文件中流转，面板与状态接口仅暴露域名与条数。

## 配置（`cordis.patch.yml`）

```yaml
threads: 4              # 显式/上限分片数 1..16
autoThreads: true       # 未指定线程数时按大小自动 4/6/8
fingerprintResume: true # 续传前与收尾校验 ETag/Last-Modified
maxConnections: 16      # 并发限制数（连接数），设备负载自适应在此上限内调节
loadAdaptive: true      # 设备负载自适应
siteAdaptive: true      # 站点风控自适应
largeFileMb: 16         # 静默阈值（MB），仅作首次默认值
silentEnabled: true
minThreadMb: 4          # 单连接阈值（MB）
minThreadEnabled: true
agentAutonomy: true
rateLimitKb: 102400     # 全局限速 KB/s，0 表示不限
dohEnabled: false
dohProvider: alidns
githubEnabled: false
refererPresets: true    # 主流平台自动补 Referer，用户显式提供时不覆盖
```

## 默认下载目录

- **Windows**：读取 `HKCU\...\User Shell Folders` 中的 Downloads Known Folder（支持重定向至 OneDrive 或其他盘符），失败时回退 `%USERPROFILE%\Downloads`
- **Linux**：读取 `~/.config/user-dirs.dirs` 的 `XDG_DOWNLOAD_DIR`，回退 `~/Downloads`；文件名按 POSIX 规则清理（转义 `/` 与 NUL）
- **macOS**：`~/Downloads`
- 显式传入的 `directory` 或面板选定的目录优先；路径支持中文与空格
- 目录选择复用 DSH 的目录选择能力；其余环境由面板提供路径输入

## 技术规格

| 项目 | 规格 |
|---|---|
| 协议 | HTTP / HTTPS 直链 |
| 分片 | HTTP Range；单任务 1..16 线程，自动模式按大小取 4/6/8 |
| 续传校验 | ETag / Last-Modified 指纹 + `If-Range`；源站未提供指纹时按文件大小判断 |
| 校验算法 | md5 / sha1 / sha256 / sha512 / crc32 |
| 本地接口 | `/api/mtd/*` 仅监听 loopback 并校验 Host 与 Origin，接受同源请求 |
| 凭据存储 | 自定义请求头与站点 Cookie 明文存储于 profile 目录（POSIX 权限 0600） |
| 重定向 | 跨域跳转时移除 `Cookie`、`Authorization`、`Proxy-Authorization` |
| 任务恢复 | Host 重启后未完成任务转为暂停态，已完成文件保留 |

授权与配置项存放在 `cordis.patch.yml` 的插件挂载块中，安全模型与实测矩阵见 [SECURITY.md](SECURITY.md)。

## 开发

```bash
npm test            # node --test，179 项
npm pack --dry-run  # 26 个文件（运行所需；docs/ 与 test/ 随仓库维护）
```

| 路径 | 职责 |
|---|---|
| `index.js` | 插件入口：四个工具、`/api/mtd/*` 路由（含 Cookie 面板、扩展桥与 Firefox 导入）、任务管理、系统提示与技能 |
| `client.js` | Web GUI 面板、设置卡片、对话进度条、侧边栏图标 |
| `lib/doh.js` | DoH 解析（TTL 缓存）与 undici dispatcher |
| `lib/net.js` | URL / 请求头规范化、重定向跟随、HEAD 与 Range 探测、指纹比较、GitHub 资产解析 |
| `lib/limits.js` | 连接配额、令牌桶限速、负载自适应、站点风控 |
| `lib/files.js` | 目录解析、文件名规范化（Windows / POSIX）、同名避让、磁盘空间 |
| `lib/referer.js` | 主流平台预设 Referer |
| `lib/cookies.js` | 站点 Cookie 解析、合并与匹配；面板使用的一级域分组、状态与逐条视图 |
| `lib/firefox.js` | Firefox 配置枚举与 `cookies.sqlite` 只读读取（WAL 活库回退副本） |
| `lib/cookie-bridge.js` | 浏览器扩展桥：回环接收器、固定扩展 ID 的 Origin 自动连接、0600 token、Cookie 快照、长轮询与本地导入 |
| `lib/checksum.js` | md5 / sha1 / sha256 / sha512 / crc32 |
| `lib/index.js` | 可复用模块入口 |

`lib/*` 以独立模块导出，仅依赖 Node 运行时，其他插件可通过 `import { doh, net, limits } from 'dsh-multithread-downloader/lib'` 复用。

开发文档随仓库维护（npm 包仅收录运行所需文件）：`docs/DEVELOPMENT.md` 为索引，各分册位于 `docs/dev/`（架构、任务状态、下载流程、分片爬升、续传指纹、限速自适应、停滞看门狗、网络与 DoH、设置 schema、HTTP 路由、客户端、工具与提示词、测试、发布、已知限制、联动表）。使用说明见 [docs/GUIDE.md](docs/GUIDE.md)，安全模型见 [SECURITY.md](SECURITY.md)，发布流程见 [PUBLISHING.md](PUBLISHING.md)。

## 参与

问题反馈与功能建议提交至 [Issues](https://github.com/NONON01/dsh-multithread-downloader/issues)，附下载地址（可脱敏）、错误信息与面板截图有助于定位。项目采用 MIT 许可证，见 [LICENSE](LICENSE)。
