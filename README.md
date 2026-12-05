# 多线程下载器 · DSH 插件

[![npm](https://img.shields.io/npm/v/dsh-multithread-downloader?style=flat-square)](https://www.npmjs.com/package/dsh-multithread-downloader)
[![license](https://img.shields.io/badge/license-MIT-blue?style=flat-square)](LICENSE)

**不用装 aria2，让 DSH Agent 原生下载文件到这台机器。**
分片并发、断点续传、指纹校验、限速与站点自适应都在 Host 里跑，Agent 一个工具调用就能用，面板里看得见进度。

> A multi-threaded (HTTP Range) downloader plugin for [DeepSeek Harness](https://github.com/deepseek-ai). Gives the agent a native `downloader` tool and a live progress panel — no external download manager needed.

![下载器面板](https://cdn.jsdelivr.net/gh/NONON01/dsh-multithread-downloader@main/docs/screenshots/panel-tasks.png)

## 30 秒看懂

| 你会遇到的场景 | 这个插件怎么做 |
|---|---|
| Agent 要下载一个大文件 | `downloader({ action: 'add', url })`，分片并发下到本机，进度在面板与对话条里实时可见 |
| 下载要几分钟，Agent 一直问「好了吗」 | `list` 带 `waitSeconds`，一次等完成，或看 `etaSeconds` 预估剩余时间 |
| 站点 403 / 429 风控 | 自动按站点降并发、加聚合限速、冷却重试；不同站点互不影响 |
| 机器同时在跑别的东西 | 按 CPU / 内存占用自动收缩并发，负载下去再逐步恢复 |
| 小文件也要弹面板 | 小于阈值的任务静默完成，不刷屏 |

## 安装

**npm（推荐）**

```bash
npm i dsh-multithread-downloader
```

或在 DSH 的插件管理里把这个包作为 bundle 安装，重启 / 热重载后生效。面板在侧边栏「多线程下载器」。

- 最低 DSH `>=0.2.1-rc.2`，已在 **0.2.2-rc.5** 验证
- Node `>=22`
- 只支持 HTTP/HTTPS 直链（见[限制](#限制与非目标)）

## 为什么不用浏览器下载 / 外部下载器

| | 浏览器 | aria2 + 脚本 | 本插件 |
|---|---|---|---|
| Agent 能直接调用 | ✗ | 需要自己包一层 | ✓ 原生工具 + 技能 |
| 进度在对话里可见 | ✗ | ✗ | ✓ 面板 / 对话条 / 侧边栏计数 |
| 断点续传 + 版本校验 | 部分 | ✓ | ✓ 指纹旁证 + `If-Range`，远端换版本自动重下 |
| 设备负载 / 站点风控自适应 | ✗ | 需手工配置 | ✓ 默认开启，可按站点独立降档 |
| 安装成本 | 0 | 装二进制 + 写配置 | 一条 `npm i` |

## 功能

**下载能力**

- HTTP Range 分片并发，服务器不支持 Range 时自动回退单连接
- 断点续传：续传前与收尾都用 ETag / Last-Modified 指纹复核，分片请求带 `If-Range`，远端换版本自动从头重下
- 分片指数退避重试（含 `Retry-After`）、请求超时、镜像回退、批量 URL（一次最多 20 个）
- 停滞看门狗：连接半死却还在涓流（几 B/s）时，按窗口吞吐判定停滞并换一组连接，不消耗重试预算；两次仍极慢就标记「远端极慢」继续下，不判失败
- 多算法校验：SHA-256 / SHA-512 / SHA-1 / MD5 / CRC32；下载前检查磁盘空间
- 自定义请求头（Cookie / Referer / Authorization），401/403 直接告诉你缺什么
- **站点 Cookie 管理面板**：按一级域分组列出每条 Cookie（已过期标红、未过期标绿、会话 Cookie 不着色），支持全选/批量删除/单条重编辑；来源可以是**手动填写**、**批量粘贴解析**、**浏览器扩展桥**（自带一个最小扩展，用浏览器自己的 `chrome.cookies` 读，由浏览器解密；manifest 里写了固定 `key`，**加载完自动连上、连上就把整份 Cookie 快照推过来让你勾选**，没有配对码；导入直接用这份快照，只走 127.0.0.1、Cookie 值不进日志。不复制配置、不用关浏览器、不碰 App-Bound 加密），或 **Firefox 直接读取**（Firefox 的 Cookie 是明文，只读打开 `cookies.sqlite` 即可）；也可以把 Cookie 的截图或整段文本发给 Agent，由 `cookies` 工具导入（截图由 Agent 自己读图，插件不做 OCR）
- **主流平台预设 Referer**：GitHub / Google Drive / 百度网盘 / 腾讯云 COS / 阿里云 OSS / MediaFire / MEGA / B 站 / Hugging Face 等自动补 Referer

**可控与自适应**

- 并发限制数：连接数 = 任务数 × 线程数，默认 16（1..128），超出排队，Agent 不能绕过
- 设备负载自适应：每 2 秒采样 CPU / 内存，持续高负载才收缩（避开握手尖峰），空闲时直接回到设定值，压力回落后逐步恢复
- 站点风控自适应：命中 403/429/503/567 后按注册域降并发 + 聚合限速 + 冷却，各站点独立
- 跟随重定向后复用最终地址（GitHub Release 资产的签名 CDN 直链），分片不再每次都走一遍 302
- 全局限速（KB/s）、自动分片数（按大小 4/6/8）、单线程阈值、静默阈值都可调
- 分片数运行时爬升：不少站点是**单连接限速**（4 条 × 300 KB/s 只能到 1.2 MB/s，而预算里还空着十多条）。每条连接都不快、全局连接有富余时，起步阶段每 1.2 秒（之后每 3 秒）把一段剩余区间切给新连接（每次最多 2 条），自动模式最多 8 条；先跑完的分片交还的连接会立刻被填上，收尾阶段也保持满并发。已下载的字节原地保留，不需要为提速重建任务

**界面**

- 侧边栏面板：任务列表、进度条、速度、**剩余时间**、大文件速度曲线
- 任务列表三种查看方式：**基本**（名称/状态/进度条）、**详细信息**（默认，加大小/速度/线程/路径）、**完整**（再加速度曲线与提示）
- 对话输入框上方的实时进度条：多任务分段显示，带百分比、速度与**预估剩余时间**（收起后也保留）
- 一张「设置」卡片收拢全部选项，默认收起，标题栏显示当前并发 / 限速 / 阈值
- 目录选择走 DSH 自己的目录选择能力（桌面壳是系统对话框）；没有原生选择器的环境（纯 Web、部分 Linux）直接提示「无可用目录选择器，请直接输入下载路径」

**给 Agent 的配套工具**

- `doh_lookup`：直接走 DNS over HTTPS 解析 A/AAAA/CNAME/TXT/MX 等记录，本机 DNS 被污染时先拿真实 IP
- `http_probe`：只发 HEAD / 1 字节 Range，返回大小、是否支持 Range、ETag 与 403 原因，不下载正文
- 两个工具都不创建任务、不占连接配额

## Agent 用法

```js
// 新建下载（返回任务 id、路径、剩余字节与 ETA）
downloader({ action: 'add', url: 'https://example.com/big.iso' })

// 要等结果就一次等到底，不要轮询
downloader({ action: 'list', id: 'a1b2c3d4', waitSeconds: 120 })

// 控制
downloader({ action: 'pause', id: 'a1b2c3d4' })
downloader({ action: 'resume', id: 'a1b2c3d4' })
```

任务对象包含 `status`、`progress`、`speed`、`remainingBytes`、`etaSeconds`、`path`、`error`，静默任务也仍可用 `list` 查到。半死连接被看门狗换掉时会带上 `stallNote` 与 `stallResets`；判定「远端极慢」时 `slow: true` 且不再给 ETA。

## 面板与设置

设置全部收在面板底部的「设置」卡片里，展开后分四组：**连接与带宽**、**下载与续传**、**Agent 与阈值**、**网络与站点**。收起时标题栏显示当前并发数、限速、静默阈值与 DoH 状态。

- **并发限制数**：1..128，默认 16；限制的是连接数（并发任务数 × 单任务线程数），Agent 自主模式同样受它约束
- **静默下载阈值**：默认 16 MB，仅约束 Agent 发起的下载；用户手动下载始终显示
- **单线程阈值**：默认 4 MB，小于它的 Agent 任务单连接下载
- **Agent 自主模式**：默认开，Agent 可自行指定 `threads` / `singleThread`
- **DoH 解析** / **GitHub 模式** / **预设 Referer**：前两项默认关、开启前有说明；Referer 默认开，用户显式给的不覆盖
- **Cookie 管理**：新建下载卡片右上角点「Cookie 管理」，四个页签——已保存 / 从浏览器导入 / 手动填写 / 批量粘贴。已保存按一级域分组（`example.com` 下挂子域），每条显示名字、路径、到期与状态：**已过期标红、未过期标绿、没有到期时间按会话 Cookie 处理不着色**；可全选、批量删除、按组删除、单条重编辑（改名/域/路径/值/到期，清空到期即变会话 Cookie）。「从浏览器导入」有两条路：
  - **Edge / Chrome / Brave：浏览器扩展桥**（推荐）：插件目录下的 `extension/` 是一个最小 MV3 扩展，在 `chrome://extensions`（Edge 是 `edge://extensions`）里打开开发者模式、「加载已解压的扩展程序」选它即可——扩展 manifest 带固定 `key`，ID 恒定，加载完几秒内会凭 `Origin: chrome-extension://<id>` **自动连上，没有配对码这回事**（面板会显示「已连接 · N 个站点 / M 条」）。连上的同时扩展把**整份 Cookie 快照**推给面板（由浏览器自己用 `chrome.cookies` 解密，经 `127.0.0.1:53821` 回传），面板只把域名和条数摆出来给你勾选；点「导入所选」时**不再回去问扩展**，Host 直接从快照里挑出这几个站点写进站点 Cookie 存储。所以导入是即时的，浏览器关掉也能导；快照旧了（重新登录过、换了站点）点「读取」或扩展弹窗里的「读取并发送」重新推一份。不复制配置、不用退出浏览器、不碰 App-Bound 加密；Cookie 值只在内存里、不进日志、不进对话，面板与状态接口只显示域名与条数。
  - **Firefox：直接读取**：Firefox 的 Cookie 值在 `cookies.sqlite` 里就是明文（NSS 密钥库只用于登录密码），所以不需要扩展。面板「Firefox（直接读取）」自动读 `profiles.ini` 列出全部配置与条数，点某个配置的「导入」就只读打开它的 Cookie 库（活库读不动时把 db + `-wal` + `-shm` 复制到临时目录再读，读完删掉）——不用关浏览器、不改原文件。同样可填域名过滤（留空 = 全部）。
  两条路都按域过滤后导入，Cookie 值只在 Host 里流转，页面只显示域名与条数。「手动填写」与「批量粘贴」就是原来的逐条表单与文本解析（Cookie 头、每行一条、DevTools 表格、JSON、单条表单）。合并规则是同「域+路径+名」覆盖、其余保留。Agent 侧等价能力是同插件的 `cookies` 工具：用户把文本或截图发给 Agent，文本直接保存，截图由 Agent 自己读成文字后保存（插件不做 OCR）

全部设置持久化到 profile 目录下的 `multithread-downloader.json`，DSH 重启后恢复。

## 配置（`cordis.patch.yml`）

```yaml
threads: 4              # 显式/上限分片数 1..16
autoThreads: true       # 未指定线程数时按大小自动 4/6/8
fingerprintResume: true # 续传前与收尾校验 ETag/Last-Modified
maxConnections: 16      # 并发限制数（连接数），设备负载自适应在此上限内调节
loadAdaptive: true      # 设备负载自适应
siteAdaptive: true      # 站点风控自适应
largeFileMb: 16         # 静默阈值（MB），仅首次默认值
silentEnabled: true
minThreadMb: 4          # 单连接阈值（MB）
minThreadEnabled: true
agentAutonomy: true
rateLimitKb: 102400     # 全局限速 KB/s，0 不限
dohEnabled: false
dohProvider: alidns
githubEnabled: false
refererPresets: true    # 主流平台自动补 Referer（用户显式给的不覆盖）
```

## 默认下载目录

- **Windows**：读 `HKCU\...\User Shell Folders` 的 Downloads Known Folder（支持重定向到 OneDrive / 其他盘），失败回退 `%USERPROFILE%\Downloads`
- **Linux**：`~/.config/user-dirs.dirs` 的 `XDG_DOWNLOAD_DIR`，回退 `~/Downloads`；文件名按 POSIX 规则清理（只替换 `/` 与 NUL）
- **macOS**：`~/Downloads`
- 显式传入的 `directory` / 面板里选了目录时以它为准；路径含中文、空格都支持
- 目录选择交给 DSH 的目录选择能力；没有原生选择器时面板提示「无可用目录选择器，请直接输入下载路径」

## 开发

```bash
npm test            # node --test，104 项
npm pack --dry-run  # 21 个文件；docs/ 与 test/ 不进包
```

| 路径 | 作用 |
|---|---|
| `index.js` | 插件入口：四个工具、`/api/mtd/*` 路由（含 Cookie 面板、扩展桥与 Firefox 导入）、任务管理、系统提示与技能 |
| `client.js` | Web GUI 面板、设置卡片、对话进度条、侧边栏图标 |
| `lib/doh.js` | DoH 解析（带 TTL 缓存）与 undici dispatcher |
| `lib/net.js` | URL / 请求头规范化、跟随重定向、HEAD/Range 探测、指纹比较、GitHub 资产解析 |
| `lib/limits.js` | 连接配额、令牌桶限速、负载自适应、站点风控 |
| `lib/files.js` | 目录解析、文件名规范化（Windows/POSIX）、同名避让、磁盘空间 |
| `lib/referer.js` | 主流平台预设 Referer |
| `lib/cookies.js` | 站点 Cookie 解析、合并（按域+路径+名判重）与按域/路径/到期匹配；面板用的一级域分组、状态与逐条视图 |
| `lib/firefox.js` | Firefox 直接读取：`profiles.ini` 解析、按平台找配置根目录、`cookies.sqlite` 只读打开（WAL 活库回退到副本）并把行翻成条目 |
| `lib/cookie-bridge.js` | 浏览器扩展桥：127.0.0.1 回环接收器、固定扩展 ID 的 Origin 自动连接（`/hello`）、0600 token、Cookie 快照（`/index`，值只在内存）、长轮询刷新（`/cmd`）、从快照本地导入（不再往返） |
| `lib/checksum.js` | md5 / sha1 / sha256 / sha512 / crc32 |
| `lib/index.js` | 可复用模块入口（包内 `./lib` 等子路径导入） |

`lib/*` 不依赖 DSH 上下文，其它插件可以直接 `import { doh, net, limits } from 'dsh-multithread-downloader/lib'`。

开发文档是**本地文档**（不入库、不进 npm 包）：`docs/DEVELOPMENT.md` 是索引，各模块分册在 `docs/dev/`（架构、任务状态、下载流程、分片爬升、续传指纹、限速自适应、停滞看门狗、网络与 DoH、设置 schema、HTTP 路由、客户端、工具与提示词、测试、发布、已知限制、联动表）。完整使用说明见 [docs/GUIDE.md](docs/GUIDE.md)，安全见 [SECURITY.md](SECURITY.md)，发布见 [PUBLISHING.md](PUBLISHING.md)。

## 限制与非目标

只支持 HTTP/HTTPS 直链。以下能力**已明确放弃、不会实现**：FTP / SFTP、BT / 磁力、**离线解密浏览器 Cookie 数据库**（DPAPI / App-Bound / 密钥环）、代理配置、HLS / DASH。

浏览器 Cookie 的受支持通道有两条：**浏览器扩展桥**（Chromium 系：扩展在浏览器进程内调 `chrome.cookies`，由浏览器解密后经回环交给插件——不碰磁盘上的密文）与 **Firefox 直接读取**（Firefox 把 Cookie 明文存在 `cookies.sqlite`，只读打开即可）。插件**不做离线解密**（DPAPI / App-Bound / 密钥库一概不碰）。曾有的「磁盘快照」（复制配置起无窗口实例）与「连调试端口」（CDP）已移除：前者在 Chrome/Edge 127+ 上因 App-Bound 必读 0 条，后者要求浏览器自己开调试端口、日常浏览器没有。

其它限制：

- 需要登录或防盗链的资源：先在「Cookie 管理」里填、用扩展桥或 Firefox 配置导入，或把截图/文本交给 Agent 导入；也可以显式提供 Cookie / Referer / Authorization。主流平台的 Referer 会自动补
- 自定义请求头与导入的站点 Cookie 会明文保存在 profile 目录（POSIX 权限 0600），使用敏感 Cookie 时注意本机权限
- 本地 `/api/mtd/*` 路由只接受 loopback + 同源请求（浏览器里打开的网页调用不到），细节与实测矩阵见 [SECURITY.md](SECURITY.md)
- 跨域重定向会剥离 `Cookie`、`Authorization`、`Proxy-Authorization`
- 指纹校验依赖源站返回 ETag / Last-Modified；都没有时只能按大小判断
- 未完成任务重启后恢复为暂停状态；已完成文件保留

## 支持这个项目

如果这个插件帮你省下了装下载器、写脚本的时间，**点一个 ⭐ 就是最好的支持** —— 它能让更多在找 DSH 下载方案的人看到这个项目。

发现问题欢迎开 [Issue](https://github.com/NONON01/dsh-multithread-downloader/issues)，附上下载地址（可脱敏）、返回的错误信息和面板截图会更快定位。

## 许可证

MIT，见 [LICENSE](LICENSE)。
