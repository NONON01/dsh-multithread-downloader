# 多线程下载器（DSH 插件）完整说明

> 版本：1.4.2  
> 仓库：https://github.com/NONON01/dsh-multithread-downloader  
> npm：https://www.npmjs.com/package/dsh-multithread-downloader  
> 最低 DSH：`>=0.2.1-rc.2`；最低 Node：`>=22`

---

## 目录

1. [简介](#简介)
2. [功能总览](#功能总览)
3. [安装与升级](#安装与升级)
4. [界面说明](#界面说明)
5. [用户手动下载](#用户手动下载)
6. [Agent 下载与自主模式](#agent-下载与自主模式)
7. [阈值与显示规则](#阈值与显示规则)
8. [设置项](#设置项)
9. [负载与站点自适应](#负载与站点自适应)
10. [DoH 解析模式](#doh-解析模式)
11. [GitHub 模式](#github-模式)
12. [请求头、校验、镜像与批量](#请求头校验镜像与批量)
13. [断点续传与任务持久化](#断点续传与任务持久化)
14. [Agent 工具 API](#agent-工具-api)
15. [配套工具：doh_lookup 与 http_probe](#配套工具doh_lookup-与-http_probe)
16. [作为模块复用](#作为模块复用)
17. [本地 HTTP API](#本地-http-api)
18. [文件与路径](#文件与路径)
19. [安全说明](#安全说明)
20. [限制与非目标](#限制与非目标)
21. [故障排查](#故障排查)
22. [开发与测试](#开发与测试)
23. [版本与发布](#版本与发布)

---

## 简介

这是一个运行在 DeepSeek Harness（DSH）里的 HTTP/HTTPS 文件下载器。

它同时提供三种使用方式：

- **Web GUI 面板**：新建下载、查看任务、暂停/续传/取消
- **对话输入框上方的进度条**：显示进行中的下载
- **Agent 工具 `downloader`**：模型可以直接创建和管理下载任务

下载由 DSH Host 执行，文件写入 Host 所在机器，不需要浏览器保持页面打开。

![面板](screenshots/panel.png)

---

## 功能总览

- HTTP/HTTPS Range 分片并发下载，单任务最多 16 连接
- 断点续传：暂停/恢复、指纹旁证 + If-Range 校验、Range 被忽略时自动回退单连接
- 自动分片数：未显式指定时按大小选 4/6/8 条连接，运行中可爬到最多 8 条，收尾也保持满并发
- 未完成任务持久化，插件重载/DSH 重启后恢复为暂停状态
- 自定义请求头：Cookie / Referer / Authorization 等
- 401/403 给出明确提示
- 分片重试：指数退避，响应头超时 30 秒
- 停滞看门狗：连接半死但还在涓流时按窗口吞吐判定，换一组连接（最多 2 次），之后标记「远端极慢」继续下
- 镜像回退、批量 URL
- 可选多算法校验（SHA-256 / SHA-512 / SHA-1 / MD5 / CRC32）、下载前磁盘空间检查
- 全局限速（默认 100 MB/s）与并发限制数（默认 16 条连接，可调到 128；= 任务数 × 线程数，超出排队，Agent 自主模式同样受约束）
- 设备负载自适应：每 2 秒采样 CPU/内存，持续高负载才收缩，空闲时回到设定值，回落逐步恢复
- 站点风控自适应：403/429/503/567 后按站点降并发 + 聚合限速 + 冷却重试，站点之间互不影响
- 可选 DoH 解析（Cloudflare / AliDNS / Tencent）
- GitHub Release 直链自动转 API 资产链接
- 主流平台（GitHub / SourceForge / Google Drive / OneDrive / 百度网盘 / 腾讯云 COS / 阿里云 OSS / 123 云盘 / 蓝奏云 / MediaFire / MEGA / B 站 / Hugging Face 等）自动补预设 Referer
- 站点 Cookie 三个来源：手动填写（名称/内容/域必填，路径/发送/HttpOnly/创建/到期可选）、**浏览器扩展桥**（Chromium 系：自带扩展用 `chrome.cookies` 读，浏览器自己解密；固定扩展 ID，加载完自动连接、连上即推整份 Cookie 快照供勾选，导入直接在本地完成，没有配对码，只走 127.0.0.1）、或 **Firefox 直接读取**（Firefox 的 Cookie 是明文，只读打开 `cookies.sqlite`）；截图或文本也能交给 Agent 导入
- `forceDisplay` 强制显示低于静默阈值的任务，并显示速度曲线
- 面板、侧边栏未完成计数、对话进度条、速度曲线；任务列表支持「基本 / 详细信息 / 完整」三种查看方式
- Windows Known Folder / Linux XDG 默认目录；目录选择交给 DSH 的目录选择能力，缺失时提示直接输入路径

---

## 安装与升级

### 从 npm 安装

```bash
npm i dsh-multithread-downloader
```

或在 DSH 插件管理里安装 bundle：

```text
dsh-multithread-downloader
```

### 本地开发安装

在 DSH 插件管理里选择本地目录 / `link:` 安装：

```text
link:F:\DSH_Work\multithread-downloader
```

### 升级

- npm 安装：重新安装新版本，或在插件管理里执行更新
- 本地 link：直接更新目录内容后重载插件
- 设置和任务记录保存在 profile 目录，升级不会丢失

安装/重载后，如果页面仍显示旧界面，刷新一次浏览器页面。

---

## 界面说明

### 侧边栏面板

- 新建下载：URL、保存目录、线程数、开始下载；目录右侧的「选择…」只在 DSH 提供原生目录选择器时出现，否则提示「无可用目录选择器，请直接输入下载路径」；**卡片右上角是「Cookie 管理」按钮**（旁边显示当前站点已保存的条数，有 Cookie 时多一个「清除」），不用展开高级选项
- 高级选项：请求头、校验算法与校验值、批量 URL
- **设置**：面板底部一张可折叠卡片，默认收起；标题栏显示当前关键值（并发、限速、静默阈值、DoH 状态），点标题展开。展开后按四组排列：
  - **连接与带宽**：并发限制数（1–128）、全局限速、设备负载自适应
  - **下载与续传**：自动分片数、续传指纹校验、停滞看门狗
  - **Agent 与阈值**：Agent 自主模式、静默下载阈值、单线程阈值
  - **网络与站点**：站点风控自适应、DoH 解析与提供商、GitHub 模式、预设 Referer
- 任务列表：状态、进度、速度、**剩余时间（ETA）**、大小、操作按钮
- 统计栏显示进行中/已完成/总速度/预计剩余/连接数 x/y、设备负载
- 大文件任务在「完整」视图显示速度曲线

### 查看方式

任务列表右上角可在三种查看方式间切换，选择记在本机浏览器（`localStorage`），刷新后保持：

| 查看方式 | 内容 |
|---|---|
| 基本 | 文件名、状态、百分比、进度条、操作按钮（一行紧凑显示） |
| 详细信息 | 基本 + 大小、速度、ETA、线程数、保存路径（默认） |
| 完整 | 详细信息 + 大文件速度曲线与 ETA、停滞/指纹/风控提示 |

### 对话进度条

位于输入框上方，显示：

- 文件名
- 已下载 / 总大小
- 百分比
- 当前速度
- 预计剩余时间（速度有效时；收起后的窄条也保留）
- 分段进度条（多任务时按任务大小切段）
- 收起/恢复按钮

### 侧边栏计数

图标角标显示未完成任务数（排队/解析/下载/暂停）。

---

## 用户手动下载

在面板里手动填 URL、目录、线程数并提交，视为**用户手动下载**：

- 始终显示在面板和对话进度条
- 始终按所选线程数分片（选 1 线程则单连接）
- 不受静默阈值、单线程阈值影响
- 不受 Agent 自主模式影响

---

## Agent 下载与自主模式

Agent 通过 `downloader` 工具创建的任务视为 **Agent 下载**：

- 默认受静默阈值和单线程阈值约束
- Agent 自主模式开启时，Agent 可以用 `threads` / `singleThread` 指定自己的策略
- 可用 `forceDisplay: true` 强制显示低于静默阈值的任务
- 可用 `doh: true` / `github: true` 为单个任务启用对应模式

### Agent 自主模式

- 默认开启
- 开启后面板上的静默阈值、单线程阈值设置会被置灰，但数值仍继续约束 Agent 任务
- 用户手动下载不受影响
- 可随时在面板关闭

---

## 阈值与显示规则

### 静默阈值

- 默认开启，16 MB，单位 KB/MB/GB
- 仅约束 Agent 任务
- 小于阈值：任务照常下载，但不进入面板、对话条、侧边栏计数
- 大于等于阈值：显示任务并记录速度采样
- `forceDisplay: true` 可覆盖此规则
- 关闭开关后显示所有任务

### 单线程阈值

- 默认开启，4 MB，单位 KB/MB
- 仅约束 Agent 任务
- 小于阈值：单连接下载（仍使用 Range，支持续传）
- 关闭开关后 Agent 任务也不做尺寸降级
- `singleThread` 显式参数优先

### 自动分片数

- 默认开启；仅在调用方没给 `threads` 时生效
- < 32 MB：4 条；< 256 MB：6 条；更大：8 条
- 还要受最小分片 512 KB 和 `singleThread` 阈值约束
- 显式 `threads` 永远优先；关闭后统一用配置/面板线程数

### 分片数爬升（运行中自动提速）

起步分片数不是终局。很多站点限制的是**单条连接**（比如每条 300 KB/s），4 条连接只能跑 1.2 MB/s，而全局连接预算里还空着十几条——早先分片数在探测后固定，低并发起步的任务就再也追不回来。

现在任务运行中复核（起步阶段每 1.2 秒一次，之后每 3 秒一次），**同时**满足下列条件就把一个分片的剩余区间对半切开，多起一条连接：

- 服务器支持 Range，且当前不是单连接模式
- 平均每条连接速度 < 640 KB/s（说明瓶颈在单连接限速，而不是总带宽吃满）；没有任何速度采样时不扩容
- 该站点没有被风控降档（降档时瓶颈是站点配额，加连接只会更快撞墙）
- 全局连接预算还有空闲（不去抢别的任务的连接）
- 当前连接数没到上限；每次复核最多加 2 条，避免一次把站点打醒
- 要切的那段剩余区间还够分成两个 256 KB 以上的分片

进度过半、剩余不多时**不再停止爬升**：先跑完的分片会把连接交还回来，那一刻立刻把还长的剩余区间切一段给空闲连接，所以收尾阶段也能满并发跑完最后几 MB。并发上限管的是**同时在用的连接数**，分片条数可以超过它。

上限：自动模式下最多 8 条；调用方显式给了 `threads` 时**不爬升**（保持指定值）。切分按字节偏移进行，已下载的部分原样保留，**不需要取消重建任务**——重建只会把已下的字节重下一遍。

面板里的「n 线程」是当前还在跑的连接数，爬升后跟着变大；任务结束后显示这次真正用过的并发峰值，而不是分片条数。

### 停滞看门狗（默认开）

正文空闲超时只管「一个字节都不来」。连接半死却还在涓流时（实测 4 B/s：速度 10 B/s、ETA 两天、状态一直是「下载中」）它永远不会触发，任务就那么挂着。

看门狗改成看**窗口吞吐**：

- 每 60 秒一个窗口（`stallWindowSec`，可设 10..600），窗口内收到的字节低于下限就判定停滞
- 下限默认 64 KB；**你自己设的全局限速、以及站点风控后的聚合限速会先把下限压下来**（按预期吞吐的一半），否则限速一开每个任务都会被误判
- 没有在途连接（在排队等连接槽或站点冷却）不算停滞；剩余量不足一个下限也不必干预
- 判定停滞：换一组新连接从当前游标续上。**不消耗重试预算、不退避**，多地址时顺便换一个镜像
- 最多换 2 次（`STALL_MAX_RESETS`）；两次之后仍是涓流，标记「远端极慢」并**继续下载**，不判失败
- 速度低于 1 KB/s 时不再报 ETA——那时算出来是「约剩两天」，报出来只会误导

面板上会显示判定原因（`stallNote`），任务对象里也会带上 `stallNote` 与 `slow`。关掉这个开关就回到旧行为：只剩 30 秒正文空闲超时。

### 曲线显示条件

满足任一条件时显示速度曲线：

- 任务总大小 ≥ 静默阈值
- 任务设置了 `forceDisplay: true`

曲线最多 240 个点：最近两分钟是 1 秒一个，更早的会按档折叠（每格时长翻倍），所以长任务看到的是全程趋势，而不是只剩最近几分钟。

---

## 设置项

所有设置都在面板底部的「设置」卡片里，按四组分类；卡片收起时右侧显示 `并发 n · 限速 · 静默阈值 · DoH 状态` 摘要。

| 分组 | 设置 | 默认 | 范围 / 说明 |
|---|---|---|---|
| 连接与带宽 | 并发限制数 | 16 | 1–128；连接数 = 任务数 × 线程数，超出排队，Agent 不能绕过 |
| 连接与带宽 | 全局限速 | 100 MB/s | 0 表示不限 |
| 连接与带宽 | 设备负载自适应 | 开启 | 持续高负载收缩连接预算，空闲回满，回落逐步恢复 |
| 下载与续传 | 自动分片数 | 开启 | 按大小 4/6/8，运行中最多 8 条连接（收尾也保持满并发）；显式 threads 优先且不爬升 |
| 下载与续传 | 续传指纹校验 | 开启 | 续传/收尾核对 ETag、Last-Modified、If-Range |
| 下载与续传 | 停滞看门狗 | 开启 | 窗口内吞吐过低就换一组连接（最多 2 次），之后标记「远端极慢」继续下；关掉只剩 30 秒空闲超时 |
| Agent 与阈值 | Agent 自主模式 | 开启 | 阈值设置置灰但继续生效 |
| Agent 与阈值 | 静默下载阈值 | 16 MB | 1 KB–10 GB；可开关 |
| Agent 与阈值 | 单线程阈值 | 4 MB | 0–10 GB；可开关 |
| 网络与站点 | 站点风控自适应 | 开启 | 403/429/503/567 后按站点降档、限速、冷却 |
| 网络与站点 | DoH 解析 | 关闭 | Cloudflare / AliDNS / Tencent；开启前弹风险确认 |
| 网络与站点 | GitHub 模式 | 关闭 | GitHub Release 直链转 API 资产 |
| 网络与站点 | 预设 Referer | 开启 | 主流平台自动补 Referer；手动填写的不覆盖 |

设置保存在 profile 目录的：

```text
multithread-downloader.json
```

当前配置版本：15（站点 Cookie 改存条目数组，带路径/发送/HttpOnly/创建/到期；POSIX 上文件权限 0600）。

---

## 负载与站点自适应

两项策略都在用户设置里，Agent 工具没有开关，也不能绕过。

### 设备负载自适应（默认开）

每 2 秒采样一次系统 CPU 与内存，压力 = max(CPU 使用率, 内存压力)。

内存压力单独折算：Windows 的 `freemem()` 把系统缓存算成已用，空闲机器也常年 90%+，直接拿占用率当压力会把预算永久压到最低。因此**空闲物理内存还有 1.5 GiB 时一律忽略**，否则使用率要到 88% 才开始计入（88→100 线性放大到 0→100）。

| 压力 | 档位 | 实际连接预算 |
|---|---|---|
| < 55% | 正常 | 设定值 |
| 55–70% | 偏高 | 80% |
| 70–85% | 高 | 60% |
| 85–95% | 高 | 35% |
| ≥ 95% | 紧张 | 20%（至少 1） |

- **持续才收缩**：连续两个采样（约 4 秒）都高于阈值才下调；单次尖峰只记账不动作。下载刚起第一波连接时 TLS 握手会让 CPU 冲一下，这一次尖峰以前足以把预算打到最低。
- **空闲直接回满**：没有任何连接在跑时预算回到设定值，下一个任务不会带着被压低的预算起步。
- **恢复逐步进行**：压力回落到 55% 以下并连续两个采样周期后，每两周期抬一档（约设定值的 1/4），4 个采样左右回到满速。
- 预算同时决定活跃任务数上限，所以高负载时排队任务会自然变少。
- 面板统计里的「连接 used/effective」显示实际生效值；「负载」一段显示 CPU、内存与档位。
- 关闭后始终按设定值分配连接。

### 站点风控自适应（默认开）

站点按**注册域**归并：`cdn.example.com`、`www.example.com`、`example.com/a`、`example.com/b` 属于同一个站点；`a.example.com.cn`、`bbc.co.uk` 这类两级后缀按三段处理；GitHub 的 `api.github.com` / `objects.githubusercontent.com` 统一算 `github.com`。这样同站不同页面不会各自计数、轮番撞风控。

命中 403 / 429 / 503 / 509 / 567 时（567 是腾讯云 EdgeOne 的 WAF 拦截码，实测于 `drivers.amd.com`；509 是 Cloudflare 的带宽额度上限）：

| 档位 | 站点并发 | 站点聚合限速 | 冷却 |
|---|---|---|---|
| L1 | 4 | 2 MB/s | 3 s |
| L2 | 2 | 768 KB/s | 8 s |
| L3 | 1 | 256 KB/s | 20 s |
| L4 | 1 | 128 KB/s | 60 s |

- 同一波并发分片同时拿到 403 只算一次降档（按站点 2 秒去重），多个任务同时撞墙也不会一次降到最低档。
- 长时间没有新的风控信号（10 分钟）会自动回升一档，不会一直卡在最低档。
- 冷却在**槽位之外**等待：被风控站点的等待不占全局连接，其它站点照常下载。
- 下载进度不丢：降档后按各分片断点继续，不重新下载已收到的字节。
- 连续成功若干段后逐档回落到正常（每档需 24 × 档位 段）。
- 单任务最多降档重试 3 次；仍被拒绝则失败并说明「站点已降速重试 N 次」，需要时提示补 Cookie / Referer。
- WAF 用 200 状态返回一份 HTML 拦截页时同样按风控处理：宁可报「远端返回的是 HTML 页面」并说明原因，也不会把拦截页改名成 `.exe` 交付。
- 不同站点各自独立；面板「站点限速」列出当前被限速的站点、档位、并发、限速与剩余冷却。

---
## DoH 解析模式

DoH（DNS over HTTPS）把 DNS 查询封装在 HTTPS 中，用于绕过被污染的本地 DNS。

### 使用方式

- 面板开关「DoH 解析」，开启前会弹出风险确认
- 选择提供商：
  - Cloudflare：`https://cloudflare-dns.com/dns-query`
  - AliDNS：`https://dns.alidns.com/resolve`
  - Tencent：`https://doh.pub/dns-query`
- Agent 可按任务启用：

```json
{ "doh": true, "dohProvider": "alidns" }
```

### 行为

- 只影响下载器的 DNS 解析
- 不改系统 DNS、不改 hosts
- TLS 仍按原域名校验，SNI 不变
- DoH 查询失败时回退系统 DNS
- 默认关闭

### 风险

- DNS 查询会发送给所选第三方
- 提供商可能返回错误结果
- 某些网络中 Cloudflare DoH 不可达，可改用 AliDNS / Tencent

---

## GitHub 模式

用于绕过 `github.com` 被 DNS 污染的情况。

### 使用方式

- 面板开关「GitHub 模式」，默认关闭
- Agent 可按任务启用或覆盖：

```json
{ "github": true }
```

### 行为

识别：

```text
https://github.com/<owner>/<repo>/releases/download/<tag>/<file>
```

自动：

1. 调用 `api.github.com` 查询 release asset
2. 改用 `https://api.github.com/repos/<owner>/<repo>/releases/assets/<id>`
3. 附加 `accept: application/octet-stream`

非 GitHub Release 链接不受影响。

### 注意

- 使用 GitHub API 未认证额度（约 60 次/小时）
- 私有仓库暂不支持
- 只处理 Release 下载直链，不处理源码页面/压缩包页面

---

## 请求头、校验、镜像与批量

### 请求头

- 工具参数：`headers` 对象
- 面板：高级选项里按 `Key: value` 每行填写
- 禁止覆盖 `range`、`host`、`content-length`、`connection`、`accept-encoding`
- 401/403/407 会提示需要提供 Cookie / Referer / Authorization
- 请求头会随未完成任务以**明文**保存在 profile 目录

### 校验

- 工具参数：`checksum: { algorithm, value }`，算法支持 `md5` / `sha1` / `sha256` / `sha512` / `crc32`；旧参数 `sha256` 仍兼容
- 完成后流式计算校验
- 不匹配则任务失败，保留 `.mtd-part`

### 镜像

- 工具参数：`mirrors` 数组
- 主地址失败或分片出错时轮换重试

### 批量

- 工具参数：`urls` 数组，最多 20 个
- 面板：高级选项里每行一个 URL
- 批量时忽略 `filename`，由响应头/URL 推断

### 重试与超时

- 每分片最多 4 次尝试
- 指数退避，最长 8 秒
- 遵循 `Retry-After`
- 响应头超时 30 秒，正文空闲超时 30 秒
- 停滞看门狗换连接是健康检查，不消耗上面这 4 次预算，也不退避
- 可重试状态：408 / 425 / 429 / 500 / 502 / 503 / 504
- 不重试：401/403 等客户端错误、非标准 5xx（如 567）

### 预设 Referer

面板「网络与站点 → 预设 Referer」默认开启。命中下表平台且**用户没有显式给 Referer**时，自动补一个平台 Referer：

| 平台 | 匹配域名（含常见 CDN 子域） | Referer |
|---|---|---|
| GitHub | github.com / objects.githubusercontent.com / codeload.github.com | `https://github.com/` |
| SourceForge | sourceforge.net / downloads.sourceforge.net | `https://sourceforge.net/` |
| Google Drive | drive.google.com / docs.google.com | `https://drive.google.com/` |
| OneDrive / SharePoint | onedrive.live.com / 1drv.ms / *.sharepoint.com | `https://onedrive.live.com/` |
| 百度网盘 | pan.baidu.com / pcs.baidu.com | `https://pan.baidu.com/` |
| 腾讯云 COS | *.myqcloud.com | `https://cloud.tencent.com/` |
| 阿里云 OSS | *.aliyuncs.com | `https://www.aliyun.com/` |
| 七牛 | *.qiniudn.com / *.clouddn.com | `https://www.qiniu.com/` |
| 123 云盘 | 123pan.com / 123684.com / 123865.com | `https://www.123pan.com/` |
| 蓝奏云 | lanzou*.com / lanzoui.com / lanzoux.com / lanzouw.com | `https://www.lanzou.com/` |
| pixeldrain | pixeldrain.com | `https://pixeldrain.com/` |
| MediaFire | mediafire.com | `https://www.mediafire.com/` |
| MEGA | mega.nz / mega.co.nz | `https://mega.nz/` |
| 哔哩哔哩 | *.bilivideo.com / *.bilivideo.cn / *.hdslb.com | `https://www.bilibili.com/` |
| Hugging Face | huggingface.co / cdn-lfs.huggingface.co / cdn-lfs.hf.co | `https://huggingface.co/` |
| ModelScope | modelscope.cn / modelscope.oss-cn-beijing.aliyuncs.com | `https://modelscope.cn/` |
| Steam 内容 | *.steamcontent.com / *.steamusercontent.com | `https://steamcommunity.com/` |
| Discord 附件 | cdn.discordapp.com / media.discordapp.net | `https://discord.com/` |
| Twitter/X 媒体 | *.twimg.com | `https://x.com/` |
| Patreon | patreon.com / *.patreonusercontent.com | `https://www.patreon.com/` |

规则：大小写不敏感；用户给的 `Referer`（任意大小写）优先；未知域名不加任何头。完整表见 `lib/referer.js`。

### Cookie 管理

Cookie 有三个来源：**你手动填**、**浏览器扩展桥**（Chromium 系，自带一个最小扩展用浏览器自己的 `chrome.cookies` 读，连上就把 Cookie 快照摊给你勾选、导入不再往返，推荐），或者 **Firefox 直接读取**（Firefox 的 Cookie 本来就是明文）。

Chromium 系浏览器把 Cookie 加密存在本地数据库里（Windows DPAPI / App-Bound、Linux 密钥环），插件**不做离线解密**——密钥不归我们管，硬解也不稳；Chrome/Edge 127+ 的 App-Bound 密钥还绑在原始配置路径上，复制一份配置出来也解不开（实测副本读出来是 0 条）。但浏览器自己会解密，所以只要让它自己把 Cookie 交出来就行：扩展在浏览器进程里调 `chrome.cookies`，拿回来的就是明文。**Firefox 不一样**：它把 Cookie 明文存在 `cookies.sqlite`（NSS 密钥库只用于登录密码），所以插件直接只读打开那个库即可，不需要扩展，也不用关浏览器。

> 早先还有两条路——「磁盘快照」（复制配置 + 无窗口实例读回）与「连一个开着调试端口的浏览器」（CDP）——已经**移除**：前者在 Chrome/Edge 127+ 上一定读 0 条，后者要求浏览器自己开调试端口、日常浏览器没有。

面板：新建下载卡片右上角的「Cookie 管理」按钮，里面四个页签。

**① 已保存**

- 按一级域分组（`example.com` 下面挂 `api.example.com` / `www.example.com`，子域那行把父域压暗、缩进显示）
- 每条一行：勾选框、名字、路径、到期时间、状态
  - **已过期**：名字与状态标红、左侧红条，且**不再随请求发送**
  - **未过期**：状态标绿、左侧绿条
  - **没有到期时间**（会话 Cookie）：不着色、不标状态
- 支持全选、按组全选、按组删除整组、删除整站、单条删除
- **重编辑**：点某行的「编辑」，行内展开表单（名称/内容/域/路径/发送/HttpOnly/已创建/到期），改完保存；把到期时间清空就变回会话 Cookie；改了域名会搬到新的站点分组下

**② 从浏览器导入**

**A. 浏览器扩展桥（推荐）**

1. 插件目录下有个 `extension/`（随插件一起发布，不用去商店装）。在 `chrome://extensions`（Edge 是 `edge://extensions`）打开「开发者模式」→「加载已解压的扩展程序」→ 选这个目录
2. 回到面板，这一页顶部会显示**接收器状态**。扩展 manifest 里带固定 `key`，本插件据此算出扩展 ID，扩展加载后几秒内会自己连上（面板从「等待扩展连接」变成「已连接 · N 个站点 / M 条」），**没有配对码、也不用点扩展图标**。连上的同时扩展就把这个浏览器的**整份 Cookie 快照**推过来（值也在里面，但只放 Host 内存、不落盘），面板里直接出现一份可勾选的站点列表
3. 用筛选框找站点、勾选要导的站点（「全选」只作用于当前筛选出来的那些），点「导入所选」才真的落盘（同名同路径同域覆盖、其余保留）。导入直接用已收到的快照，**不会再向扩展要一次数据**，所以是即时的；扩展断开、浏览器关掉都能导
4. 正式导入后 Host 会对选中的域名各发一次 HEAD（最多 5 个）：`200` 说明 Cookie 没被踢；`401/403` 往往是 Cookie 失效或站点防盗链，面板会把状态码列出来
5. 扩展读的是浏览器自己解密好的值，**不复制配置、不用退出浏览器、不碰 App-Bound 加密**；快照只经 `127.0.0.1:53821` 回传一次并留在内存里，值不进日志、不进对话
6. 快照会过期（重新登录过、换了站点）：点面板上的「读取」，或点扩展图标 →「读取并发送」。扩展挂着长轮询，一般一秒内就有回音；它睡着了（MV3 的 alarm 下限 30 秒）最多等半分钟

> 安全边界：接收器只在打开这一页或点导入时启动，插件重载即关闭；调用它需要 token（`<profile>/multithread-downloader-bridge-token`，0600），扩展凭固定扩展 ID 的 Origin 自动换取（`POST /hello`）——**没有配对码这条路**，改了 manifest 的副本会被拒绝；token 不出现在任何接口响应里。Cookie 值只在扩展推快照时经回环传一次、只放 Host 内存；导入是本地挑选，不再产生第二次回传。

**B. Firefox（直接读取）**

> Firefox 把 Cookie 值明文存在 `cookies.sqlite` 里（NSS 密钥库只用于登录密码），所以这条路**不需要扩展、不需要退出 Firefox**。

1. 打开这个页签时会自动扫一次（也可以点「扫描 Firefox 配置」）：Host 读每个配置根目录下的 `profiles.ini`，列出配置名、Cookie 条数、会话条数，以及是否可读（读不到的会写出原因，比如「这个配置里还没有 Cookie 库」）
2. 在域名输入框里填要导的站点（逗号分隔，**留空 = 全部**）
3. 点某个配置右侧的「导入」：Host 只读打开它的 `cookies.sqlite`（活库在 WAL 上读不动时，把 `cookies.sqlite` + `-wal` + `-shm` 复制到临时目录再读，读完立刻删副本），按域名过滤后写进站点 Cookie 库，来源标记为「浏览器」
4. 填了域名时，导入后同样会对前 5 个域名各发一次 HEAD，把 `200` / `401/403` 列出来

> 原配置全程只读：不改文件、不启动 Firefox、不写回；Cookie 值不进日志、不进对话，页面只显示配置名、域名与条数。配置根目录按平台自动找（Windows `%APPDATA%\Mozilla\Firefox`、Linux `~/.mozilla/firefox` 以及 snap / flatpak、macOS `~/Library/Application Support/Firefox`）；便携版可以用构造参数 `firefoxRoots` 指过去。

**③ 手动填写**：名称、内容、域必填；路径、发送、HttpOnly、已创建、到期可选。点「添加一条」逐条填。

**④ 批量粘贴**：把整段文本贴进来点「解析」，会拆成条目并切到「手动填写」页签继续改。支持：

- Cookie 头 `a=1; b=2`
- 每行一条 `a=1`
- DevTools 表格（Tab 分隔，第三列是域名）
- `Set-Cookie: …; Domain=.example.com; Path=/dl`
- JSON（`[{name,value,domain}]` 或 `{"a":"1"}`）
- 「名称 / 内容 / 域 / 路径 / 发送 / 可供脚本使用 / 已创建 / 到期」这种单条表单

**合并规则**：同一个「域 + 路径 + 名称」覆盖旧的，其余保留——分几次填同一个站点不会清掉之前填的；同名但不同路径是两条不同的 Cookie（和浏览器一致）。

**把截图或文本交给 Agent**：同插件提供 `cookies` 工具

| 输入 | 工具调用 |
|---|---|
| 文本（粘贴 Cookie 头/表格/JSON/表单） | `cookies({ action: 'save', host, text })` |
| 截图 | 插件不做 OCR：直接把图片交给 Agent，由它读图后把内容（或条目）交给 `cookies({ action: 'save', … })` |
| 逐项说明 | `cookies({ action: 'save', entries: [{ name, value, domain, path?, hostOnly?, httpOnly?, createdAt?, expiresAt? }] })` |

- 截图只是「图」，插件不做识别：由 Agent 自己看图转写成文本（或条目）再保存，读错完全取决于模型的读图能力
- 从图片转写常会看错 `0`/`O`、`1`/`l`、长串大小写：值长的 Cookie 建议直接粘贴文本；拿不准的先跟 Agent 核对一遍
- 下载任务会自动带上与 URL 同域（含父域）、路径匹配、未过期的 Cookie；`headers.Cookie` 显式给出时以用户为准

Cookie 只保存在 Host 的设置文件里，POSIX 权限 `0600`。列表接口不下发 Cookie 值，只有你点「编辑」时才单独取一次。

---

## 断点续传与任务持久化

### 暂停/恢复

- 暂停保留 `.mtd-part` 分片文件
- 恢复前依次核对：`.mtd-meta` 旁证（地址/大小/ETag/Last-Modified）→ 远端重新探测
- 任一不一致：丢弃旧分片，按新版本从头下载
- 每个分片请求带 `If-Range`（强 ETag 优先，否则 Last-Modified）；服务器回 200 说明文件已换版本，自动整段重下
- 完成前再核对一次指纹；不一致直接判失败，不交付拼接文件
- 服务器忽略 Range 时自动降级为单连接重下
- 探测失败且本地有校验值时，拒绝在“无法校验”状态下续传（可关掉“续传指纹校验”恢复旧行为）

### 重启恢复

未完成任务写入：

```text
multithread-downloader-tasks.json
```

插件重载/DSH 重启后恢复为 **paused** 状态，分片游标保留，可手动/工具恢复。

完成、取消、失败的任务不会恢复。

---

## Agent 工具 API

工具名：`downloader`

### 参数

| 参数 | 类型 | 说明 |
|---|---|---|
| `action` | string | `add` / `list` / `pause` / `resume` / `cancel` / `remove` / `clean` |
| `url` | string | 单个下载地址 |
| `urls` | string[] | 批量地址，最多 20 |
| `mirrors` | string[] | 备用镜像 |
| `directory` | string | 保存目录，省略用默认目录 |
| `filename` | string | 保存文件名 |
| `threads` | int | 1–16 |
| `singleThread` | bool | 强制单连接/分片 |
| `headers` | object | 自定义请求头 |
| `checksum` | object | `{ algorithm, value }`；algorithm 支持 md5/sha1/sha256/sha512/crc32 |
| `sha256` | string | 兼容旧参数，等价于 `checksum.algorithm=sha256` |
| `doh` | bool | 该任务启用 DoH |
| `dohProvider` | string | `cloudflare` / `alidns` / `tencent` |
| `github` | bool | 该任务启用 GitHub 模式 |
| `forceDisplay` | bool | 覆盖静默阈值强制显示 |
| `id` | string | 控制任务时的任务 ID；`list` 时只返回该任务 |
| `limit` | int | `list` 返回条数，1–100，默认 20 |
| `waitSeconds` | int | `list` 时最多等多少秒（0–300，默认 0）：任务结束或超时后返回一次，替代反复轮询 |

### 示例

```json
{
  "action": "add",
  "url": "https://example.com/file.zip",
  "directory": "D:\\Downloads",
  "threads": 8,
  "headers": { "Referer": "https://example.com/" },
  "sha256": "…"
}
```

```json
{ "action": "add", "url": "https://github.com/owner/repo/releases/download/v1/file.exe", "github": true }
```

```json
{ "action": "add", "url": "https://example.com/small.bin", "forceDisplay": true }
```

```json
{ "action": "pause", "id": "a1b2c3d4" }
```

```json
{ "action": "list", "limit": 10 }
```

```json
{ "action": "list", "id": "a1b2c3d4", "waitSeconds": 120 }
```

`waitSeconds` 适合「要等下载完成再继续」的场景：调用会阻塞到任务结束或超时，返回时 `waitedSeconds` 告诉你实际等了多久。不要用连续 `list` 轮询代替它。

### 任务状态

`queued` / `probing` / `downloading` / `paused` / `completed` / `failed` / `canceled`

### 返回值

- 单个任务：`{ ok, action, task }`
- 批量：`{ ok, action, tasks }`
- `list` 会附加 `visibleInUi`、`total`、`waitedSeconds`
- 任务对象带 `remainingBytes`（剩余字节）与 `etaSeconds`（预估剩余秒数，仅在正在下载且速度有效时出现；用指数平滑后的速度计算，避免秒级抖动）

---

## 配套工具：doh_lookup 与 http_probe

这两个工具与 `downloader` 并列注册，共用插件内的网络模块，但**不创建下载任务、不占连接配额**，任何会话都能直接调用。

### doh_lookup

用 DNS over HTTPS 解析域名，不依赖本机 DNS。本机 DNS 被污染时，先拿到真实 IP，再用 `curl --resolve`、Host 头或 `http_probe` 的 `doh` 选项直连。

| 参数 | 类型 | 说明 |
|---|---|---|
| `name` | string | 单个域名；传 IP 时原样返回 |
| `names` | string[] | 批量域名，最多 20 个 |
| `type` | string | 默认 `A`；`both` = A + AAAA；也支持 CNAME / TXT / MX / NS / SOA / PTR / SRV / CAA / HTTPS |
| `provider` | string | `cloudflare` / `alidns` / `tencent`，默认用插件设置 |
| `fresh` | bool | 跳过 60 秒缓存 |

```json
{ "name": "github.com", "type": "both" }
```

返回 `{ ok, provider, results, addresses }`：

- `results[]`：每个查询的 `name` / `type` / `status` / `cached` / `ms` / `records[{ type, ttl, data }]`
- `addresses[]`：A/AAAA 记录整理成的 `{ name, address, family }`

### http_probe

只发 HEAD，必要时补一个 `bytes=0-0` 的 Range 请求，**不下载正文**。下载前确认能否分片、断点续传是否可信，或诊断 403/防盗链。

| 参数 | 类型 | 说明 |
|---|---|---|
| `url` | string | 要探测的 http/https 地址 |
| `headers` | object | Cookie / Referer / Authorization 等；Range 等下载器控制的头会被忽略 |
| `doh` | bool | 用 DoH 解析该地址 |
| `dohProvider` | string | `doh=true` 时的提供商 |

```json
{ "url": "https://example.com/big.iso", "headers": { "Referer": "https://example.com/" } }
```

返回 `{ ok, url, size, ranges, filename, etag, lastModified }`；401/403 时 `error` 会说明需要哪些请求头。

---

## 作为模块复用

`lib/` 下的模块不依赖 DSH 上下文，可以被其它插件或脚本直接导入：

```js
// 包内子路径
import { createDohResolver } from 'dsh-multithread-downloader/doh'
import { probe } from 'dsh-multithread-downloader/net'
import { SiteGovernor } from 'dsh-multithread-downloader/limits'
import { fileChecksum } from 'dsh-multithread-downloader/checksum'

// 或者统一入口（按命名空间）
import { doh, net, limits, files, checksum } from 'dsh-multithread-downloader/lib'

const { addresses } = await doh.createDohResolver({ provider: 'alidns' }).resolve('example.com')
const meta = await net.probe('https://example.com/file.zip', AbortSignal.timeout(30_000))
```

| 模块 | 内容 |
|---|---|
| `lib/doh.js` | `createDohResolver`（A/AAAA/CNAME/TXT…，TTL 缓存）、`createDohDispatcher`（undici dispatcher，失败回退系统 DNS）、`resolveAddresses` |
| `lib/net.js` | `parseHttpUrl`、`sanitizeHeaders`、`fetchWithRedirects`、`probe`、`fingerprintChange`、`ifRangeValue`、`retryDelay`、`resolveGithubAsset` |
| `lib/limits.js` | `ConnectionSlots`、`RateLimiter`、`LoadGovernor`、`ResourceSampler`、`SiteGovernor`、`siteKeyForUrl` |
| `lib/files.js` | `defaultDownloadDirectory`、`sanitizeFilename`（Windows/POSIX 两套规则）、`uniqueName`、`freeDiskBytes`、`autoThreadsForBytes`、`readSettingsFile` |
| `lib/checksum.js` | `fileChecksum`（md5/sha1/sha256/sha512/crc32）、`normalizeChecksum` |
| `lib/referer.js` | `REFERER_PRESETS`、`presetReferer`、`withPresetReferer`（主流平台预设 Referer） |
| `lib/cookies.js` | `parseCookieText`、`parseCookieFields`、`mergeCookieEntries`（按域+路径+名判重）、`cookiesForUrl`、`cookieHeaderValue`、`domainMatchesHost`、`cookiePathMatches`、`domainGroupOf`、`cookieStatus`、`describeCookieEntries`、`applyCookiePatch`、`summarizeCookieHosts`（站点 Cookie 解析、匹配与面板用的逐条视图） |
| `lib/firefox.js` | `firefoxProfileRoots`、`parseProfilesIni`、`listFirefoxProfiles`、`readFirefoxCookies`、`firefoxCookieToEntry`、`firefoxCookiesDbPath`（Firefox 配置枚举与 `cookies.sqlite` 只读读取） |
| `lib/cookie-bridge.js` | `createCookieBridge`（回环接收器：`/ping` `/hello` `/index` `/cmd`）、`extensionIdFromKey`、`indexFromCookies`、`getOrCreateBridgeToken`、`normalizeDomains`、`cookieDomainMatches`、`entryFromExtensionCookie`、`bridgePort`（扩展桥） |

自定义 DoH 端点（例如自建解析服务）可传 `createDohResolver({ provider, endpoint })`。

---

## 本地 HTTP API

前缀：`/api/mtd`

仅接受本机 loopback + 同源请求。

| 路由 | 方法 | 说明 |
|---|---|---|
| `/state` | POST | 面板任务、设置、统计 |
| `/add` | POST | 新建下载（`origin=user`） |
| `/control` | POST | `pause/resume/cancel/remove` |
| `/settings` | POST | 更新设置 |
| `/summary` | POST | 侧边栏/进度条汇总 |
| `/pick-directory` | POST | 询问 DSH 原生目录选择能力；`{probe:true}` 只查能力，不带 probe 才调用 `pick()` |
| `/cookies/list` | POST | 已保存站点（按一级域分组）与逐条明细：名字、路径、状态、到期；**不含值**（`{reveal:true}` 才带值，仅供排查） |
| `/cookies/get` | POST | 单条 Cookie 的完整信息（**含值**，面板点「编辑」时取一次）：`{host, key}` |
| `/cookies/update` | POST | 改一条：`{host, key, patch}`，改名/域/路径后会搬到新位置，返回新 `host` 与 `key` |
| `/cookies/parse` | POST | 解析粘贴文本成候选条目（不保存） |
| `/cookies/save` | POST | 保存条目或文本；同域+路径+名覆盖、其余保留 |
| `/cookies/remove` | POST | 删除一条（`name`）、整个站点（只给 `host`/`url`），或批量 `{items:[{host,key}]}` |
| `/cookies/bridge/status` | POST | 扩展桥状态：`port`、`running`、`connected`、`autoConnect`、`extensionIds`、`extensionPath`、`index{at,ageSec,hosts,total,domains,truncated}`（只有域名与条数，**不含值**）；**不回 token** |
| `/cookies/bridge/refresh` | POST | 让扩展重新推一次 Cookie 快照；扩展没回话时返回 `{ok:false, timedOut:true, index}` |
| `/cookies/bridge/import` | POST | `{domains, dryRun}` → 从已收到的快照里按域名导入（**不再向扩展要数据**，所以不等待、浏览器关掉也能导）；`dryRun` 只统计；成功时返回 `saved` / `total` / `hosts` / `checks`；还没收到快照时报错并提示先「读取」 |
| `/cookies/firefox/scan` | POST | 列本机 Firefox 配置：`profiles[{id,profile,default,cookies,session,readable,error}]`，只读，不启动任何东西；**不回路径** |
| `/cookies/firefox/import` | POST | 读一个配置并按域导入：`{id, domains}`；`domains` 空表示全部。返回 `saved` / `imported` / `total` / `skipped` / `checks`，**不回值** |
`/state` 在并发相关字段上区分三层语义：

- `maxConnections`：用户设定的连接上限；
- `effectiveConnections`：考虑设备负载后实际生效的预算（`activeConnections` 是当前已占用数）；
- `resources`：`{ cpuPct, memoryPct, pressure, level, baseConnections, effectiveConnections, sampledAt }`，`level` 为 `normal / elevated / high / critical`，采样关闭时 `enabled=false`；
- `sites`：当前被限速的站点，元素为 `{ key, level, connections, rateBytes, cooldownUntil, signals, lastStatus }`；
- `loadAdaptive` / `siteAdaptive`：两个自适应开关的当前值（`POST /settings` 同名字段可改）。

任务快照在站点受限时额外带 `siteThrottle`（`level / connections / rateBytes / cooldownUntil`）与 `siteKey`；因风控重试过时还带 `riskRetries` 与 `riskNote`。

示例：

```bash
curl -X POST http://127.0.0.1:60437/api/mtd/add \
  -H 'content-type: application/json' \
  -d '{"url":"https://example.com/a.zip","threads":8}'
```

---

## 文件与路径

### 默认下载目录

优先级：

1. 配置 `directory`
2. Windows Downloads Known Folder
3. Linux `XDG_DOWNLOAD_DIR`
4. macOS `~/Downloads`
5. 用户主目录下的 `Downloads` 回退

Windows 支持被重定向到 OneDrive/其他盘。

### Linux 适配

- 默认目录读取 `~/.config/user-dirs.dirs` 的 `XDG_DOWNLOAD_DIR`，缺失时回退 `~/Downloads`
- 文件名清理按 POSIX 规则：只替换 `/` 与 NUL，保留 `:` `*` `?` `<` `>` `|` 等合法字符；保留名（CON/AUX/…）规则只在 Windows 生效
- 超长文件名按 UTF-8 字节截断到 240 字节以内（EXT4/Btrfs 单段上限 255 字节）
- 目录选择走 DSH 的目录选择能力；无原生选择器时提示直接输入路径（不再依赖 zenity/kdialog）
- 截图导入不依赖任何本机识别组件：图交给 Agent，由模型读图后转成文本
- 设置文件带站点 Cookie 时权限收紧到 `0600`

### 目录选择器

插件不再自带任何原生选择器（1.7.0 起移除了 `bin/picker.exe`、`osascript`、`zenity`/`kdialog` 调用）：

- 有 DSH 原生目录选择能力时（桌面壳）：「选择…」调用 `ctx.directoryPicker` 的原生对话框
- 纯 Web 部署或缺失原生选择器的 Linux：面板直接提示「无可用目录选择器，请直接输入下载路径」
- 目录输入框始终可以直接填 Host 本机绝对路径

### 临时文件

下载中的文件为：

```text
<目标文件>.mtd-part
```

取消会删除；暂停/失败保留。

---

## 安全说明

- 本地 API 仅监听 loopback，并校验 Host/Origin
- 跨域重定向时剥离 Cookie / Authorization / Proxy-Authorization
- 请求头会明文保存在 profile，敏感 Cookie 请自行评估
- 插件可向用户指定目录写文件；不要对不可信 Agent 开放任意路径
- DoH 会把 DNS 查询交给第三方，失败会回退系统 DNS
- 插件**不做离线解密**（Chromium 的 DPAPI / App-Bound / 密钥环一概不碰）；能进到插件里的值只有四种来源：你手动填写/粘贴的文本、Agent 从你发的截图里读出的文本、**扩展桥**里浏览器自己交出来的明文、以及 **Firefox 的 `cookies.sqlite`**（Firefox 本就明文存放 Cookie，只读打开、不复制不留存、不改原文件）
- Cookie 只保存在 Host 本地设置文件（POSIX 权限 0600），面板可逐条或整站删除

---

## 限制与非目标

只支持 HTTP/HTTPS 直链。

明确不支持、也不会实现：

- FTP / SFTP
- BT / 磁力 / Metalink
- 浏览器扩展接管、自动登录态
- 系统代理 / 自定义代理
- HLS / DASH 流媒体

其他限制：

- GitHub API 未认证额度有限
- 非标准 5xx（如 567）不会重试
- DoH 提供商可能不可达
- 私有 GitHub 仓库不支持
- 无代码签名

---

## 故障排查

### 401 / 403 / 407

提供请求头：

```json
{ "headers": { "Cookie": "…", "Referer": "https://…" } }
```

### GitHub 直链 `fetch failed`

本机 `github.com` 可能被 DNS 污染：

- 开启 GitHub 模式
- 或启用 DoH
- 或使用 `api.github.com/.../releases/assets/<id>`

### 非标准 5xx（如 567）

通常是 CDN 限流：

- 降低线程数
- 降低全局限速
- 等待冷却后重试

### 曲线不显示

- 当前查看方式不是「完整」（基本/详细信息不画曲线）
- 任务大小低于静默阈值且未设置 `forceDisplay`
- 历史采样不足（刚创建/完成太快）
- 页面未刷新到新客户端

### 提示「无可用目录选择器」

DSH 没有暴露原生目录选择能力（纯 Web 部署、无桌面壳的 Linux 等）。直接在目录输入框里填 Host 本机绝对路径即可，例如 `/home/me/Downloads`。

### Cookie 管理里填了 Cookie 却不生效

- 域填得比实际站点宽或窄：`example.com` 需要「包含子域」才对 `www.example.com` 生效；「仅限相同站点」只匹配该主机名
- 路径设成了 `/dl`，而下载地址不在该路径下（路径按目录边界匹配）
- 到期时间已过：面板列表会把它们标成「已过期」，并且不会再发送
- 用错了端口/协议：Cookie 不区分端口，但域名必须一致
- 用户显式在「请求头」里写了 `Cookie:` —— 它以用户为准，会覆盖站点 Cookie

### 截图转写不准

- 插件不做 OCR：截图由 Agent 自己读成文字，`0/O`、`1/l/I`、`5/S` 与长串大小写都可能看错
- 值长的 Cookie（JWT、session id）建议直接粘贴文本，别用截图
- 转写结果拿不准就先让 Agent 念一遍给你核对，再让它保存
### 速度远低于限速

全局限速是上限，不是保底；实际速度受服务器/网络/连接数限制。

### 一直「下载中」，速度只有几 B/s

这是半死连接（CDN 边缘节点、中间设备限流、TLS 后卡住但 TCP 没断）。1.5.1 起默认开启停滞看门狗：窗口内吞吐过低会换一组新连接，最多两次；两次都还是涓流就标记「远端极慢」（任务不会失败，只是不再自动换连接）。如果确实是源站极慢，可以关掉看门狗，或者继续等。

### 中文路径显示成乱码

1.4.0 之前有两个已知来源，都已修复：Windows 默认下载目录是从 `reg.exe` 读的，它按系统 OEM 代码页（中文系统是 GBK）写管道，按 UTF-8 解码就成了乱码；服务器用 GBK 直接写 `Content-Disposition: filename="中文.zip"` 时，文件名会变成乱码。现在两处都会先按 UTF-8 尝试、失败再回退 GBK。若仍看到乱码：

- 升级到包含该修复的版本（Host 需重启，客户端需刷新页面）
- 确认不是浏览器/终端字体问题：面板里 `dir` 字段和磁盘上的实际目录名要一致

### 页面仍显示旧界面

刷新浏览器页面；客户端插件更新不一定自动热加载。

---

## 开发与测试

```bash
npm test
npm pack --dry-run
```

测试覆盖（83 项：`test/host.test.mjs` 73 项 + `test/plugin.test.mjs` 4 项 + `test/stall.test.mjs` 6 项）：

- 请求头清洗、非法 header 名拒绝、跨域重定向剥离敏感头、探测/401 提示
- 分片下载、4 MB 分段轮转、连接预算共享与排队、单任务不超预算
- 指纹校验：ETag/Last-Modified 变化重下、续传复核、探测失败拒绝续传、If-Range 重开
- 416 不再空转、正文空闲超时释放连接槽、暂停后立即恢复只有一轮在跑
- 重启恢复为 paused 并保留 origin / forceDisplay / DoH 等字段
- 站点风控降档与恢复、站点之间互不影响、设备负载收缩
- DoH 解析与缓存、`doh_lookup` 参数校验与 IP 短路、`http_probe` 不读正文
- 中文目录与中文文件名端到端下载、GBK 响应头解码、OEM 输出解码
- 多算法校验、ETA 计算、clean 释放文件名、队列中任务可暂停
- `apply()` 注册三个工具 + 九条路由，dispose 后全部撤销；`pick-directory` 只探测 DSH 的能力、不弹任何界面；工具参数与输出 schema 覆盖实现真实读取/返回的字段
- 预设 Referer（未知平台不加头、用户显式 Referer 优先）、站点 Cookie 在父域/精确主机命中、host-only 不外溢、过期 Cookie 不发送、手动导入保存后任务自动带上
- 三种查看方式的状态（`view`）由客户端渲染，「基本」不渲染大小/曲线

CI：GitHub Actions，Node 22 / 24，Linux / Windows / macOS。

---

## 版本与发布

- 当前版本：**2.0.0**（2026-12-05 发布）
- 上一个已发布版本：1.6.0
- 历史版本：
  - 2.0.0：补齐 1.7.0 / 1.8.0 / 1.9.0 三段未单独发布的内容——主页面 UI 统一与三种查看方式、移除插件自带原生目录选择器（目录交给 DSH）、并发上限 128、主流平台预设 Referer、Cookie 管理面板化与 `cookies` 工具、「从浏览器导入」只留扩展桥（免配对，按 manifest `key` 定扩展 ID）与 Firefox 直接读取、Linux 适配
  - 1.9.0 / 1.8.0 / 1.7.0：未单独发布，内容含在 2.0.0 中
  - 1.6.0：WAF 567 识别、整轮审计修复、进度曲线覆盖全程
  - 1.5.0：并发动态爬升到 8 条并在收尾保持满并发
  - 1.4.x 及更早：见 `CHANGELOG.md`
  - 1.3.1：修复审查发现的问题（416 空转、任务恢复、原生目录选择器、暂停后立即恢复的竞态、正文空闲超时）
  - 1.3.0：多算法校验、`forceDisplay`、`http_probe`
  - 1.2.x：站点风控自适应与设备负载自适应
  - 1.1.1：修正 Node 最低版本
  - 1.1.0：DoH 与 GitHub 模式
  - 1.0.4：默认限速 100 MB/s
  - 1.0.3：DSH 0.2.2 兼容性标记
  - 1.0.2：DSH 0.2.1-rc.5 兼容性
  - 1.0.1：CI 修复
  - 1.0.0：首个发布版本

---

## 相关文件

- `README.md`：快速开始
- `CHANGELOG.md`：版本记录
- `SECURITY.md`：安全说明
- `PUBLISHING.md`：发布清单
- `MARKETPLACE.md`：市场信息
- `docs/DEVELOPMENT.md` + `docs/dev/`：开发文档（本地文档，不入库），索引与 16 册模块文档
- `docs/screenshots/`：界面截图
- `bin/picker.cs` / `bin/picker.exe`：Windows 目录选择器
