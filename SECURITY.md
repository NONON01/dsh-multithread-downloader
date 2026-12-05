# Security Policy

## 报告方式

请通过仓库的私密安全报告渠道联系维护者，不要在公开 Issue 中贴出利用细节。

## 范围

- 本地 `/api/mtd/*` 路由：仅监听 loopback，并校验 Host/Origin（见下）
- 自定义请求头与导入的站点 Cookie 会写到 profile 目录（POSIX 权限 0600），敏感 Cookie 请自行评估
- 插件**不做离线解密**（不碰 DPAPI / App-Bound / 系统密钥环，不自己解 `v10`/`v20` 密文）。进到插件里的 Cookie 值只有四个来源：你手动填写/粘贴的文本、Agent 从你发的截图里读出的文本、**扩展桥**里浏览器自己交出来的明文，以及 **Firefox 的 `cookies.sqlite`**（Firefox 本就以明文存放 Cookie，插件只读打开、不复制不留存、不改原文件）
- **扩展桥的安全边界**：接收器只监听 `127.0.0.1:53821`（可用 `MTD_COOKIE_BRIDGE_PORT` 改），**只有打开 Cookie 面板或点导入时才启动**，插件卸载/重载即关闭。调用它需要 token——存在 `<profile>/multithread-downloader-bridge-token`（权限 0600），扩展凭**固定扩展 ID**（manifest 的 `key` 推出，本插件据此登记）在 `POST /hello` 上自动换取——校验的是浏览器自动带上的 `Origin: chrome-extension://<id>`，网页无法伪造；**没有配对码兑换这条路**，改了 manifest 的副本因为 ID 不同会被 403 拒绝；token 不出现在任何接口响应里，浏览器里的网页拿不到这个文件也就调不动它。扩展连上后先推一份**整份 Cookie 快照**（`POST /index`，值也在里面，由浏览器自己解密）；Host 只把它放在内存里，面板与状态接口只拿域名、条数、会话数做勾选列表。**导入不再向扩展要数据**：Host 从这份快照里挑出选中的域名写入站点 Cookie 存储，所以浏览器关掉也能导，也不存在第二次往返。Cookie 值不进日志、不进工具输出、不进对话，面板只显示域名与条数；快照是一次性读取、只活到下一次快照或进程退出，不做持续同步。扩展本身随插件发布在 `extension/` 目录，不需要商店安装，你也可以随时在扩展管理里移除它。
- **Firefox 直接读取的安全边界**：只在你点某个配置的「导入」时发生。Host 读 `profiles.ini` 找配置目录，用 `node:sqlite` **只读**打开 `cookies.sqlite`；活库在 WAL 上读不动时，只把 `cookies.sqlite` + `-wal` + `-shm` 三个文件复制到系统临时目录 `dsh-firefox-cookies-*`，读完立刻删掉副本（失败会重试删除）。原配置全程只读：不改文件、不写回、不启动 Firefox。读到的条目在导入后只按你填的域名过滤落盘，Cookie 值不进日志、不进工具输出、不进对话，面板只显示配置名、域名与条数
- **面板的取值边界**：`/cookies/list` 不下发 Cookie 值，只有用户点「编辑」时 `/cookies/get` 才单独取一次明文；这些接口和其他路由一样只接受本机 loopback + 同源请求
- 插件不做 OCR、不调用任何外部识别程序：用户发来的截图由 Agent 的模型读取，插件只接收转写后的文本/条目

## 本地 HTTP 路由的访问检查

`/api/mtd/*` 挂在 DSH 自己的 Web 服务上（默认只监听 `127.0.0.1`），**没有** DSH 层面的登录态，
所以插件在 `isTrustedRequest()` 里自己做了三道检查：

1. 连接必须来自 loopback：`remoteAddress` 是 `127.0.0.0/8` 或 `::1`
2. `Host` 必须是 loopback 主机名；带 `X-Forwarded-For` / `CF-Connecting-IP` 的一律拒绝
3. 浏览器请求：`Sec-Fetch-Site: cross-site` 直接拒绝，`same-origin` 放行，
   剩下的比对 `Origin` 与 `Host` 是否同源

v1.5.0 实测（curl 复现浏览器会发送的请求头）：

| 场景 | 关键请求头 | 结果 |
|---|---|---|
| 本机脚本 / 工具 | 无 `Origin` | 200 |
| 恶意网页的 cross-site fetch | `Origin: https://evil.example` + `Sec-Fetch-Site: cross-site` | 403 |
| 只给 Origin、不给 Sec-Fetch-Site | `Origin: https://evil.example` | 403 |
| DNS rebinding（域名解析到 127.0.0.1） | `Host: evil.example` | 403 |
| localhost 页面打 127.0.0.1 的端口 | `Origin: http://localhost:56973` | 403 |
| DSH 面板自身 | `Origin: http://127.0.0.1:56973` | 200 |

结论：**浏览器里打开的网页调用不到这些路由**。能调用的是本机进程和浏览器扩展 —— 它们可以任意
构造请求头，也本来就与插件同权限，所以不构成提权路径。真正要守的是端口本身：不要把 DSH 的 Web
端口绑到 `0.0.0.0`，也不要放在反向代理后面对外暴露（那样 `Host` 就不再是 loopback，路由会全部
拒绝，属于预期行为）。

## 已知边界

- 插件可向用户指定目录写入文件；不要对不可信 Agent 开放任意路径
- 跨域重定向时会**剥离** `cookie` / `authorization` / `proxy-authorization`（见 `lib/net.js`），同源跳转仍会带上；即便如此，敏感头也只应用于可信地址
- 未完成任务的 `headers` 会以明文保存在 profile 目录（`multithread-downloader-tasks.json`），存放位置与 DSH 配置文件同级，权限跟随当前用户
