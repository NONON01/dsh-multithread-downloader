# Changelog

## 2.0.0（2026-12-05）

> 一次发布补齐 1.7.0 / 1.8.0 / 1.9.0 三段未单独发布的内容（npm 上一个版本仍是 1.6.0），
> 下面三节保留原有的分节记录。**破坏性变更：**`bin/` 原生目录选择器整去掉（目录由 DSH 选）、
> 「从浏览器导入」只留扩展桥与 Firefox 两条通道（CDP 接管与磁盘快照整链移除）、扩展桥去掉配对码
> （扩展 ID 由 manifest `key` 推导，需在浏览器里重新加载一次扩展）、站点 Cookie 存储 schema 14 → 15
> （首次读出旧文件时就地拆成条目，不需要手工迁移）。

- 变更：**面板与扩展弹窗各去掉一个没用的按钮，复制目录挪进说明流程**。面板扩展桥工具栏只留「读取」（原「重新读取」），「复制扩展目录」不再占工具栏右侧——它挪到「加载已解压的扩展程序」那句说明后面变成「复制插件目录」按钮（未连上时出现在说明行，连上后在工具栏原位），拿路径的场景和读说明的场景贴在一起；扩展弹窗删掉「清除已保存的凭据」——连接凭 `Origin` 自动完成，清掉 token 只会让下一轮立刻重连，点了没有任何可见变化。文案统一把「重新读取」叫「读取」（含 Host 报错与文档）

- 变更：**「从浏览器导入」页只留两条真通道**——Chromium 系走扩展桥，Firefox 走直接读取；**CDP 接管与磁盘快照整条链路移除**：`lib/cdp.js`、`lib/browser-profile.js`、`/cookies/browser/{scan,preview,import,local/scan,local/read,local/kill}` 六条路由、`listCookieSources`/`previewBrowserCookies`/`importBrowserCookies`、`listLocalBrowsers`/`readLocalBrowser`/`killLocalBrowser`/`rememberBrowserRead`/`takeBrowserRead` 与 Host 内存里的读取缓存，连同面板的「本机浏览器（诊断）」「结束浏览器进程」「连调试端口」三个区块、对应文案与样式一起删除。原因：Chrome/Edge 127+ 的 App-Bound 加密让「复制配置再读」必然读 0 条，而 CDP 要求日常浏览器自己开调试端口——两条都不值得继续占着这个页面；需要 Chromium 登录态的人用扩展桥即可
- 新增：**Firefox 直接读取**（`lib/firefox.js`）。Firefox 的 Cookie 值在 `cookies.sqlite` 里就是明文（NSS 密钥库只用于登录密码），所以不需要扩展、也不用关浏览器：解析 `profiles.ini` 列出配置（Windows `%APPDATA%\Mozilla\Firefox`、Linux `~/.mozilla/firefox` 与 snap / flatpak、macOS `~/Library/Application Support/Firefox`；`[ProfileN]` 与 `[Install…]` 两种默认写法都认），用 `node:sqlite` **只读**打开 Cookie 库数条数与会话数；活库在 WAL 上读不动时才把 `cookies.sqlite` + `-wal` + `-shm` 复制到 `%TEMP%\dsh-firefox-cookies-*`，读完立刻删副本。`readFirefoxCookies()` 把行翻译成插件条目（PRTime 微秒 → 毫秒、前导点 = 包含子域、`expiry=0` = 会话 Cookie）。新增 `/cookies/firefox/scan`、`/cookies/firefox/import`（`{id, domains}`，域名留空 = 全部，按域过滤后走同一条 `saveSiteCookies()`）；面板该页签下半部分换成「Firefox（直接读取）」：配置名 / 条数 / 会话数 / 可读状态 + 域名过滤 + 每行「导入」，导入后同样做最多 5 个域名的 HEAD 有效性检查。便携版可用构造参数 `firefoxRoots` 指定配置根目录
- 变更：`lib/cookies.js` 新增 `summarizeCookieHosts`（按域汇总条数 / 已过期 / 会话，**不含值**），扩展桥与 Firefox 共用；`lib/index.js` 与 `package.json` 的 `exports` 去掉 `./cdp`、`./browser-profile`，加 `./firefox`
- 测试：删 `test/cdp.test.mjs`（7 项）与 `test/browser-profile.test.mjs`（13 项），新增 `test/firefox.test.mjs`（13 项：`profiles.ini` 两种默认写法与坏行、Windows/Linux 配置根目录、配置枚举与坏配置只记 `readable=false`、条目字段翻译、副本读取路径、空值与重复键计数、缺库报错）；host 侧把两条「接管导入」用例换成三条 Firefox 导入用例（按域筛选含子域、错误分支、空配置）。总数 181 → 175
- 新增：**扩展桥免配对**——`extension/manifest.json` 里写了固定 `key`（SPKI DER，base64），扩展 ID 由它推导且恒定（`knmlomlnfijggnfekmelaaalfokjllpk`）。`lib/cookie-bridge.js` 新增 `extensionIdFromKey()` 与 `POST /hello`：只接受 `Origin: chrome-extension://<登记过的扩展 ID>`，命中即发与配对相同的 token。浏览器在跨源请求上自动带真实 Origin、网页伪造不了，本机进程即使能伪造也本来就能读 0600 的 token 文件，安全级别不变。**效果：扩展加载完几秒内自动连上，不用点扩展图标、不用抄配对码。**

- 新增：**扩展桥改成「连上即推快照、勾选即导入」**：`lib/cookie-bridge.js` 新增 `POST /index`（扩展一次推来整份 Cookie 快照，值也在里面；Host 只放在内存里，日志与状态接口里只有域名和条数）与 `GET /cmd?wait=25` 长轮询（只剩 `refresh`：让扩展重推一份）；`status` 回 `connected` / `connectedAgoSec` / `index{at,ageSec,hosts,total,domains,truncated}`；`importCookies()` **不再向扩展要数据**，直接从快照里按域名挑条目交给 `onCookies`，所以导入是即时的、浏览器关掉也能导；`refreshIndex()` 取代 `rotateCode()`；新增 `indexFromCookies()` 从条目算站点清单（同域合并、按条数排序），`MAX_INDEX_ROWS` 限制回给面板的行数
- 变更：`extension/background.js` 连上后先推一次快照（`POST /index`）再挂长轮询；收到 `refresh` 重推快照，**`export` 命令整条删除**——Cookie 只读一次。没 token 时先调 `/hello` 自动连接（插件重置 token 后 403 会清掉本地凭据，下一轮自己重连）。弹窗只剩连接状态、上次推送结果、「重新读取并发送」与「清除凭据」；manifest 升到 1.2.0。
- 变更：面板「从浏览器导入」的扩展桥区块换成**站点清单**——扩展连上后清单自动出现（勾选框 + 筛选 + 全选/全不选 + 「导入所选」），状态显示「已连接 · N 个站点 / M 条（X 秒前读取，可直接导入）」，扩展已断开但快照还在时改成「仍可导入」；不再需要填域名，也不再有「探测」，未连上时每 4 秒自动刷一次状态（最多 90 秒），连上即长出列表。
- 变更：**配对码整条链路删除**——`/pair`、`newPairCode`、`PAIR_CODE_TTL_MS`、`rotateCode`、`status.code`/`codeUsed`/`importable`，连同扩展弹窗里的配对码与端口输入框一起移除；改了 manifest 的副本因为 ID 不同会被 403 拒绝。路由 `/cookies/bridge/code` 换成 `/cookies/bridge/refresh`（路由数 18 → 18）。
- 变更：`extension/background.js` 连上后先推一次清单（`POST /index`）再挂长轮询；收到 `refresh` 重推清单、收到 `export` 才用 `chrome.cookies` 读选中的域名并回传。弹窗只剩连接状态、上次推送/导入结果、「重新读取并发送」与「清除凭据」；manifest 升到 1.2.0。
- 测试：`test/cookie-bridge.test.mjs` 13 → 20 项——扩展 ID 推导钉死 manifest `key`；`/hello` 正确 Origin 通过、别的扩展 / 普通网页 / 不带 Origin 一律 403；`/pair` 已不存在（404）；快照推送要 token、从条目算出的站点清单按域合并排序、状态里读不到值；长轮询无命令回 204；导入直接从快照挑数据（不产生 export 命令、耗时 <1s）、扩展睡过去也能导、`onCookies` 抛错时报告 `ok:false`；`refreshIndex` 往返与超时。

- 修复：**扩展推来的不是 Cookie 快照时不再静默成功**。旧版扩展（只推站点清单、没有 `cookies` 数组）撞上新 Host 时，`POST /index` 以前把缺字段当成空快照、还回 `ok:true`，面板只剩「扩展已连接，正在接收 Cookie 快照…」，谁也看不出该点「重新加载」。现在 `handleIndex` 对非数组 body 回 **400** 并带上收到的键名（`shape`），扩展弹窗据此显示「上次推送失败：这个扩展推的还不是 Cookie 快照…」；`status.lastPush` 记 `{at, reason, ok, raw, entries, error}`，面板在「连上了但清单是空的」时直接说出原因（扩展读到 0 条 / 推来 N 条但一条都落不成站点 / 被拒），不再只显示「正在接收」。扩展 `manifest` 升到 1.3.0、弹窗多显示「Host 认下 N 个站点」；测试 +1（179 项）

## 1.8.0（含在 2.0.0 中，未单独发布）

- 新增：**浏览器扩展桥**（`lib/cookie-bridge.js` + `extension/`）——从日常浏览器导入登录态的正解。自带一个最小 MV3 扩展（`permissions: cookies, storage, alarms`），在浏览器进程里调 `chrome.cookies.getAll`，由浏览器自己解密后经 `127.0.0.1:53821` 回传给 Host。**不复制配置、不用退出浏览器、不碰 App-Bound 加密**，因此绕开了「副本解不开 v20、还会把条目丢掉」这个死路。配对：面板显示 6 位一次性配对码（10 分钟有效、用后作废），扩展 `POST /pair` 换 token（`<profile>/multithread-downloader-bridge-token`，0600），之后带 `x-mtd-token` 轮询 `GET /pending`（MV3 的 alarm 最短 30 秒）并 `POST /cookies`。域名过滤在 Host 侧再做一遍（`.example.com` 与 `example.com` 都算命中，空清单 = 全部）；Cookie 值不进日志/工具输出/对话，面板只有域名与条数
- 新增：面板「从浏览器导入」顶部换成扩展桥：连接状态、**配对码**与「换一个配对码」、**复制扩展目录**、域名输入框、「探测」（只统计）/「从浏览器导入」（落盘）；导入后 Host 对填了的域名各发一次 HEAD（最多 5 个）做**有效性检查**，`200` / `401/403` 直接列出来，省得拿死 Cookie 去下大文件。新路由 `/cookies/bridge/status`、`/cookies/bridge/code`、`/cookies/bridge/import`（等扩展回话最多 45 秒，超时是可重试的错误而不是卡死）。配对成功后码即作废，状态里回 `codeUsed: true`，面板显示「已配对，不需要配对码」而不是「已过期」
- 变更：**「磁盘快照」停用**（按钮、警告框、「确认快照」与 `/cookies/browser/local/read` 的面板入口全部移除，只留一段说明）。原因写在 SECURITY：Chrome/Edge 127+ 的 App-Bound 密钥绑在原始配置路径上，副本启动后解不开、还会把这些条目从副本里丢掉（实测 863 条 → 0 条）。同页保留「本机浏览器（诊断）」清单与**「结束浏览器进程」**（`/cookies/browser/local/kill`），因为旧版浏览器上仍可能需要放开被独占的 Cookie 库
- 测试：新增 `test/cookie-bridge.test.mjs`（13 项：域名清单/子域过滤/条目翻译/端口与配对码、token 复用、配对码错拒/一次性、无 token 调不动 `/pending`、token 不进状态、导入过滤后交给 `onCookies`、dryRun、403/409、未配对直接报错、超时返回、dispose 后端口关闭）；插件侧路由 19 → 22。总数 164 → 177（`npm test` 177 项全绿）
- 变更：**Cookie 导入改为手动填写**。浏览器把 Cookie 加密存在本地数据库里（Windows DPAPI / App-Bound、Linux 系统密钥环），插件读不到也不再去读；此前的「选浏览器 → 扫描整库 → 按域名勾选」整条链路移除（`lib/cookies.js` 里 Chromium/Firefox 的数据库读取与解密代码一并删除，不再依赖 `node:sqlite`）
- 变更：Cookie 面板**改名「Cookie 管理」并从高级选项里移出**——入口改到「新建下载」卡片右上角的按钮（旁边显示当前站点已保存的条数与「清除」，未保存任何 Cookie 时按钮也在），不必展开高级选项；高级选项只剩请求头、校验与批量 URL
- 新增：面板 Cookie 弹窗——**名称、内容、域必填**，**路径、发送（仅限相同站点 / 包含子域）、HttpOnly、已创建、到期**可选；支持把整段文本粘进来一次解析（Cookie 头、每行一条、DevTools 表格、`Set-Cookie:`、JSON、以及「名称 / 内容 / 域 …」这种单条表单），解析结果可继续逐条修改；已保存站点列出 Cookie 名，可逐条或整站删除
- 新增：`cookies` 工具（save / list / remove），供 Agent 直接接受用户发来的文本或截图：文本与逐项口述直接保存；截图**由 Agent 自己读图**后把文字交给 `save`——插件不做 OCR，也不引入任何识别依赖
- 新增：**Cookie 管理面板化**（四个页签：已保存 / 从浏览器导入 / 手动填写 / 批量粘贴）。「已保存」按一级域分组（`example.com` 下挂 `api.example.com`、`www.example.com`，子域行缩进并把父域压暗），每条一行显示名字、路径、到期与状态——**已过期标红（左侧红条）、未过期标绿（左侧绿条）、没有到期时间按会话 Cookie 处理不着色也不打状态**；支持全选 / 按组全选 / 按组删除 / 删除整站 / 删除所选 / **单条重编辑**（行内展开表单，改名或改域会把条目搬到正确分组，清空到期即变会话 Cookie）
- 新增：**磁盘快照**（`lib/browser-profile.js`，补上「CDP 接管拿不到日常浏览器登录态」这个洞；此前叫「一键接管本机浏览器配置 / CDP 接管」，现在统一叫磁盘快照）。面板「从浏览器导入」顶部：列出本机 Edge / Chrome / Brave / Chromium 的配置目录（`Default`、`Profile 1`…）与各自的 Cookie 条数、会话条数、是否正被占用（浏览器独占 Cookie 库时 `fs.open` 直接 `EBUSY`，那一行显示「正在使用」，快照按钮不可点）。点「磁盘快照」会**先弹一个警告框**（会复制哪些文件、起一个无窗口实例、读完删副本、副本期间可被本机进程访问、必须先退出浏览器），点「确认快照」才真的执行；确认后 Host 只把**最小一份配置**（`Local State` + `<profile>/Network/Cookies`，通常几十 KB 到几 MB）复制到系统临时目录 `dsh-cookie-takeover-*`，把副本里**会话 Cookie** 的 `is_persistent/has_expires/expires_utc` 三个标记位改掉（密文原样不动；不改的话重启后的浏览器会把这些登录态丢掉），再用 `--headless=new --remote-debugging-port=0` 起一个**无窗口**实例（端口从 `DevToolsActivePort` 读，不占 9222），`Storage.getCookies` 读完**立刻关进程、删副本**。原配置全程只读：不启动、不修改、不写回。新增 `/cookies/browser/local/scan`、`/cookies/browser/local/read`；`/cookies/browser/import` 认 `sourceId`（快照读到的条目在 Host 内存里缓存 10 分钟、最多 3 份，用于「勾选 → 导入」，不落盘）。打开页签时自动静默扫一次
- 新增：**结束浏览器进程**按钮（`browserImageName` / `browserProcesses` / `closeBrowserProcesses` / `waitCookieDatabaseFree`，`/cookies/browser/local/kill`）。磁盘快照要求那个浏览器先退出（Windows 上它独占 Cookie 库，`fs.open` 直接 `EBUSY`），以前只能让用户自己去托盘里关；现在「正在使用」那一行旁边就有按钮，**先弹警告框**（没保存的页面会丢、浏览器不会自己回来），确认后先 `taskkill /PID` 正常关闭、等一会儿仍被占用才 `taskkill /T /F` 强杀整棵进程树，再轮询等 Cookie 库真的空下来；结束完自动重扫，那一行随即变成「可快照」。只结束**这一份安装**的进程：按可执行文件所在目录过滤，Chrome 与 Chromium（都叫 `chrome.exe`）不会被一起带走；拿不到路径时退回按进程名，宁可多杀一个同类进程也不让按钮按了没反应。返回 `{matched, graceful, forced, remaining, freed}`
- 变更：面板文案统一——「从浏览器导入」页签里原来的「CDP 接管」全部改叫「磁盘快照」，原来那段「复制日常配置读不出来」的说明删掉（那说的是离线解密，磁盘快照走的是让浏览器自己解密）；连调试端口的区块降为**备选路径**并说明日常浏览器没有端口
- 修复：`lib/cdp.js` 的 `probeHttp` 之前没导出，接管模块没法复用同一套 HTTP 探测
- 新增：**从浏览器导入（CDP 接管）**——`lib/cdp.js`。不再尝试离线解密浏览器数据库（Chrome 127+ 的 App-Bound 加密让这条路线在 Windows 上必然读 0 条，复制 profile 也一样），改为连上一个**自己开着调试端口**的 Chromium，发一条 `Storage.getCookies`，拿回浏览器已经解密好的明文。发现顺序：已知工具的状态文件（本机 ego-browser 的 `browser.json`）→ 标准端口（9222 等）→ 可选「深扫全部端口」；也支持手填 `127.0.0.1:9222` 或 `ws://…`。实现只用 Node 自带的全局 `WebSocket`，不引第三方 CDP 库；只**连**不**开**、不写浏览器、不导航、不注入脚本，端口与 ws 地址不落盘
- 变更：**Cookie 判重从「名字」改成「域 + 路径 + 名称」**——`/` 下的 `sid` 与 `/api` 下的 `sid` 是两条不同的 Cookie（浏览器也是这么存的），旧规则会把其中一条吃掉；`cookies` 工具的 `list` 输出保持精简（域名/名字/条数/过期名单，不含值、不含逐条明细）
- 变更：Cookie 列表不再下发明文：`/cookies/list` 只给属性与状态，用户点「编辑」时 `/cookies/get` 才单独取一次值；新增 `/cookies/update`（单条改）、`/cookies/remove` 的批量形态 `{items:[{host,key}]}`，以及 `/cookies/browser/scan`、`/cookies/browser/preview`（只回域名与条数）、`/cookies/browser/import`
- 变更：站点 Cookie 存储从「拼好的 Cookie 头」改为**条目数组**（`name/value/domain/path/hostOnly/httpOnly/createdAt/expiresAt`）——发送时按精确主机 → 逐级父域、路径、到期逐条筛选，host-only 不会外溢到子域，过期的不再发送；schema 14 → 15，旧文件读取时就地拆成条目，无需迁移步骤
- 变更：移除 `downloader` 工具的 `browserCookies` 参数；下载任务仍自动带上同域已保存的 Cookie（`headers.Cookie` 显式给出时以用户为准）
- 变更：HTTP API 改为 `/cookies/list`（清单，不含值）、`/cookies/parse`（只解析）、`/cookies/save`（同名覆盖、其余保留）、`/cookies/remove`（单条或整站）；旧的 `/cookies`、`/cookies/import`、`/cookies/browsers`、`/cookies/scan`、`/cookies/clear` 全部移除
- 测试：`test/cookies.test.mjs` 重写为解析/合并/匹配并补一级域分组/状态/逐条视图/单条改（21 项）；新增 `test/cdp.test.mjs`（7 项，自建假 CDP 端点验握手、`Storage.getCookies` 往返、字段翻译、地址解析与扫描）与 `test/browser-profile.test.mjs`（10 项：配置根目录/配置目录识别、`Network/Cookies` 与老路径、条数与会话数、缺库不抛错、改标记只动会话行且密文不变、`DevToolsActivePort` 解析、只复制该复制的、扫描结果、清理）；宿主侧补 Cookie 面板的明细/取改/跨域搬移/批量删除、CDP 导入落盘与**接管 sourceId 的一次性缓存/过期/空勾选**（2 项）；插件侧 4 工具 / 19 路由与 `cookies` 工具闭环。总数 126 → 164

## 1.7.0（含在 2.0.0 中，未单独发布）

- 界面：主页面重做视觉与信息层级——同一套圆角/间距/字号，「新建下载」收进一张卡片（高级选项内嵌其中），设置卡片、工具栏、任务列表统一风格；统计栏与查看方式合并成一条工具栏，窄屏自动换行
- 界面：**高级选项整段重做**——标题带折叠箭头与「请求头 · 校验 · 批量」摘要；三组字段各成一块（标题行 + 控件 + 说明），输入框与多行文本**占满整行**（此前被 `width: auto` 压成 200px 宽，`Referer:` 值会折到下一行）；校验算法下拉收窄到 104px 与输入框同高；批量 URL 带 `n/20` 计数，超过 20 行计数变红；Cookie 行改为「从浏览器导入 / 导入当前站点 / 清除」按钮组并常驻说明文字
- 修复：**「导入」按钮此前永远灰着**——它要求先点「从浏览器读取」拿到预览、且预览里至少有一条 Cookie 才能点击，而灰按钮上的提示用户看不到。现在按钮除了「正在读取」以外**任何时候都可点**；地址为空时点下去不是静默失败，而是把焦点送回地址框、就地红字说明「先填写上方下载地址」，输入即消失；地址解析也放宽（没写协议的裸域名按 `https` 补全）
- 新增：**浏览器 Cookie 选择器**——「从浏览器导入」不再是「按当前 URL 猜站点」，而是：列出本机**检测到的浏览器**（标注各自 profile 数，没装的不显示条数）→ 选中后扫描该浏览器本机存储的**全部** Cookie → **按域名分组**列出（域名 / 条数 / Cookie 名，支持全选与按关键字筛选，地址框有地址时相关域名默认勾上）→ 勾选后一次保存为站点 Cookie 头。Cookie 值全程不离 Host：面板只拿到域名与条数，保存时 Host 用内存里的同一份扫描结果拼头（缓存 10 分钟，重复导入不重新解密）。地址框已填好时仍可点「导入当前站点」跳过选择器
- 修复：英文界面下「批量超过 20 个」的报错仍是中文（`form.batchTooMany` 未翻译）
- 新增：任务列表**三种查看方式**——基本（名称/状态/进度条/操作）、详细信息（默认，加大小/速度/ETA/线程/保存路径）、完整（再加进度曲线与停滞/指纹/风控提示）。切换记在浏览器 `localStorage` 里，刷新后保持
- 变更：**移除插件自带的原生目录选择器**（`bin/picker.exe`、`bin/picker.cs`、`bin/build.ps1`、`osascript`、`zenity`/`kdialog` 调用与插件内目录浏览弹窗全部删除）。目录选择改用 DSH 的 `ctx.directoryPicker`：有原生能力时「选择…」调用系统对话框；纯 Web 部署或缺失原生选择器的 Linux 直接提示「无可用目录选择器，请直接输入下载路径」。目录输入框始终可用
- 变更：并发限制数上限从 64 调到 **128**（面板候选值加 96/128，Host 校验、工具说明、文档同步）
- 新增：**主流平台预设 Referer**（`lib/referer.js`）。GitHub / SourceForge / Google Drive / OneDrive / 百度网盘 / 腾讯云 COS / 阿里云 OSS / 七牛 / 123 云盘 / 蓝奏云 / pixeldrain / MediaFire / MEGA / B 站 / Hugging Face / ModelScope / Steam / Discord / Twitter/X / Patreon 命中且用户没给 Referer 时自动补；设置里可关
- 新增：**从本机真实浏览器导入站点 Cookie**（`lib/cookies.js` + 面板「从浏览器导入 / 导入当前站点 / 清除」+ 工具参数 `browserCookies`）。支持 Chromium 家族与 Firefox：Windows 走 DPAPI + AES-256-GCM，Linux 走 PBKDF2 peanuts（CBC/GCM）；Chrome/Edge 127+ 的 App-Bound 加密与 Linux `v11`（系统密钥环）读不到时按浏览器给出原因。数据库先复制到临时目录只读打开，不回传 Cookie 值；导入的站点 Cookie 按主机名存于 Host 设置文件，POSIX 权限 0600，新任务自动带上（用户显式设置的 Cookie/Referer 优先）
- 新增：HTTP API `/cookies`（预览）、`/cookies/import`、`/cookies/browsers`（本机浏览器清单）、`/cookies/scan`（整库扫描按域名分组，不含值）、`/cookies/save`（保存勾选域名）、`/cookies/clear`；`/pick-directory` 改为只探测 DSH 的目录选择能力（`{probe:true}` 不弹界面）
- Linux（Ubuntu 等）适配：文件名清理按 POSIX 规则（不再把 `:` `*` `?` 等合法字符替换掉，只处理 `/` 与 NUL），超长名字按 UTF-8 字节截断到 240 字节；XDG 下载目录解析沿用并补测试；设置文件权限收紧；Cookie 导入对 Firefox/Chromium 均有实现
- 测试：新增 `test/cookies.test.mjs`（15 项，含整库扫描/域名分组/浏览器清单）、`test/referer.test.mjs`（6 项），宿主侧新增 7 项（预设 Referer 注入、站点 Cookie 父域/精确命中与用户优先、导入落盘与清除、128 上限、POSIX 文件名、schema v14 落盘）；插件的路由/探测断言同步更新。总数 97 → 126

## 1.6.0（已发布）

- 新增：**进度曲线覆盖全程**。原来只保留最近 240 个采样点（约 4 分钟），下了一小时的任务曲线只剩最后一小段。现在采样分两档：最近两分钟仍是 1 秒一个点，更早的历史进「粗档」（120 个桶），粗档一满就整体合并、每格时长翻倍——点数上限仍是 240、`/api/mtd/state` 的响应体（240 点约 7.8 KB/任务）不变，但曲线从第 0 秒画到当前，长任务看到的是完整趋势
- 说明：折叠是**取均值**而不是丢点。早先试过「点数满了丢掉最老的点」与「相邻点二选一」，两种做法都会让开头只剩一个孤点再接一大段空白；取均值不会丢时间段，只是那段的分辨率变粗
- 修复：DoH 请求失败时只说一句 `fetch failed`，用户不知道是哪个提供商不通、该怎么办。现在报错带上提供商与底层原因，并直接建议换 `alidns` / `tencent`（本机网络恰好挡住 Cloudflare DoH 时最常见）
- 修复：**WAF 拦截码 567 之前完全不被识别**。AMD 官网（`drivers.amd.com`）在本网络走腾讯云 EdgeOne，16 并发下被判为攻击流量并返回非标准 `HTTP 567`（页面原文「本次访问已被限制」）。旧代码只把 403/429/503 当风控，于是站点档位一直是 0、降并发与冷却都不触发，任务卡在 16 KB/s 涓流、`etaSeconds` 报到三万秒，失败时也只有一句 `HTTP 567`。现在 567 计入站点风控并给出可操作文案（降线程 / 换网络 / 传 Cookie），设置页提示与两处工具说明同步
- 测试：新增 4 项——4 小时任务曲线仍从 0 秒起、点数不超过 240、最近半分钟保持 1 秒分辨率且粗档速度是真实均值；短任务仍是每秒一个点；站点风控**全弧线**回升用例（4→3→2→1→0，每档需连续 24×档位 段成功，共 96/72/48/24）；DoH 不可达时的报错文案；另加 3 项 567 用例（567 计入风控档位、拦截一次后仍能下完、持续拦截快速失败且文案可操作），总数 86
- 实测：真实站点补了 5 个任务（nodejs.org 4 个共 226 MB、cdimage.debian.org 的 758 MB netinst ISO），全部按官方 sha256 校验通过；两个长任务中途速度在 53 KB/s 到 4 MB/s 之间波动，`stallResets` 全程为 0（看门狗没有一次误判），同一站点连续下载时站点风控档位也一直是 0。详细记录见开发文档的看门狗与限速两册（本地文档）

### 1.6.0 第二轮：两轮全量代码审计后的修复（2026-11-29）

- 修复（严重）：**软拦截页会被当成文件交付**。WAF 和登录页常用 `200`/`206` 回一份 HTML，长度还稳定，旧代码只看状态码和大小，于是 7 KB 的拦截页被改名成 `.exe`、标成「已完成 + 指纹已校验」。现在首包会看正文特征（目标不是网页却以 HTML 标记开头）并按站点风控处理——降档、冷却、重试几次仍被拦就失败，并说明该补 Cookie / Referer
- 修复（严重）：**206 不校验 `Content-Range`**。以前不解析返回区间也不夹紧写入：代理声称给的是请求区间、正文却永远从 0 开始时，错位字节能写进文件中间而收尾的大小校验照样通过；服务端每次都只回几十字节时还会打几千个请求。现在缺 `Content-Range` / 起点错位 / 正文超长一律退回单连接（从 0 读到 EOF，内容可验证），写入严格夹紧在请求区间内，连续短包超过 8 次直接判该路径不可用
- 修复（严重）：**无 Range 的流式下载失败重试会静默交出错误文件**。旧代码失败后从游标重试，但服务端每次都从 0 重发整份正文，第二遍的开头被写到第一遍的中间；`totalBytes=0`（无 `Content-Length`）时连大小校验都跳过。现在这条路径的任何重试都先截断文件、游标归零，从头重来
- 修复：**HEAD 成功但 1 字节 Range 探测被拒会让整个任务失败**。HEAD 200 且给了大小、Range 探测回 405/403/501（拒绝 Range、防盗链只看 Range 请求）时现在降级为单连接下载；`bytes */0` 的 416 按合法的空文件处理
- 修复：**风控与可重试状态集合有缺口**。Cloudflare 的 520/521/522/524/530 现在会退避重试（实测偶发 522 重试一次即成功），509（带宽额度用尽）计入站点风控，文案说明都是「不是本机问题」
- 修复：**站点降档不衰减，且去重窗口放错了对象**。2 秒窗口原本挂在任务上，同一站点的 4 个任务同波撞 403 会各降一档、直接压到最低档（1 连接 / 128 KB/s），而且此后整个进程生命周期都不回升。现在去重按站点算（一波只降一档），并在 10 分钟没有新信号后逐档回升
- 修复：429 的 `Retry-After` 不再被风控分支丢弃，冷却取「站点档位冷却」与「服务端要求」的较大值；弱 ETag（`W/"x"` 与 `"x"`）不再被当成版本变化触发一次强制重下
- 修复：**首个致命失败会拖住整个任务**。以前一个分片 404 之后，其它连接照样把剩下的文件跑完才变成 `failed`；现在首个不可恢复的失败立即中止其它分片（需要重启整轮的失败码除外：换版本、区间不可信、短包）
- 修复：**收尾阶段暂停会被「已完成」覆盖**。`finalize()` 要等 stat、收尾指纹探测、checksum、rename，期间用户 pause/cancel 之后仍会被写成 completed。现在每一步 await 之后都复查令牌与状态，作废就放弃收尾（临时文件保留，可继续续传）
- 修复：限速等待不可中断——限速到 1 KB/s 时，一个已取消的任务会把全局连接槽攥在 `sleep` 里不放，其它任务只能排在后面；现在 `RateLimiter.take` 接受 `AbortSignal`。错误响应（非 2xx、软拦截、区间不符）在抛错前主动 `cancel()` 正文，不再等 GC 回收连接
- 修复：`failed` 之后 resume 不再从头重下。已下载的游标与 `.mtd-part` 里的字节都是按位置写入的，仍然有效；只有无 Range 单流那条路径需要归零。同时清掉失败遗留的「极慢 / 已换过连接」标记，否则看门狗在重试里永久失效
- 修复：`applySettings` 先全部校验再改内存状态。以前「阈值已生效、并发数报错」会留下半生效的设置：面板显示新值、磁盘还是旧值，刷新后又跳回去
- 改进：`http_probe` 输出 `contentType`，并在「目标不是网页却回 `text/html`」时给出软拦截警告（下载前就能判断该不该补 Cookie）；探测失败报错也会带上提供商与建议
- 测试：新增 11 项——200 + HTML 拦截页不得交付（带与不带 `content-type` 两种）、206 `Content-Range` 错位不污染文件、错位后退回单连接仍交付正确字节、522 重试后完成、HEAD 200 + Range 405 单连接完成、`bytes */0` 空文件成功、无 Range 流中途断连后从头重写、致命失败快速中止、同波风控只降一档且空闲后衰减、弱 ETag 不算版本变化。总数 86 → 97

## 文档与维护（随 1.6.0 发布）

- 文档：开发文档改为**模块化结构**（本地文档，不入库）。`docs/DEVELOPMENT.md` 变成索引（阅读路径 + 模块地图 + 全局约定 + 三个「唯一实现」），正文拆到 `docs/dev/` 16 册：架构、任务与全局状态、下载流程、分片规划与爬升、续传与指纹、限速与自适应、停滞看门狗、网络与 DoH、存储与 schema、HTTP 路由、客户端、工具与提示词、测试、发布、已知限制、联动表。每册开头写明代码位置与「上游/下游/联动」，内容按代码校正（补状态机、错误码表、看门狗实测时间线、配置键名差异）
- 文档：新增联动表 `docs/dev/change-map.md`，把「加设置项要改六处」「加任务字段要同步 schema」这类反复踩的坑固化成复查清单
- 文档：修正 `GUIDE.md` 过时内容——版本号从 1.4.2 更新到 1.5.1、测试计数 67 → 79、相关文件补上 `docs/dev/`
- 文档：新增**交接速查** `docs/dev/handover.md`——当前状态与版本核对命令、十分钟上手、待办缺口、不要推翻的决定及理由、踩过的坑、按改动类型的验证清单，以及「给下一次会话的开场提示」；开发文档从此同时充当交接文档
- 开发：新增 `npm run doc:check`（`scripts/doccheck.mjs`，不进 npm 包）——检查文档链接、编码、索引，并把交接页 §1 的版本与测试数和 `package.json`、`test/*.mjs` 对账；加 `-- --online` 再核对 npm 与 GitHub Release 是否已是当前版本。文档维护从「靠自觉」变成可执行检查

## 1.5.1（2026-11-27）

- 新增：**停滞看门狗**（默认开启）。正文空闲超时只管「一个字节都不来」，连接半死却还在涓流时它永远不会触发——实测一条 4 B/s 的连接能让任务以「速度 10 B/s、ETA 两天、状态下载中」的样子挂 65 秒以上，爬升还会给它再加连接。现在按窗口吞吐判定（默认 60 秒窗口、64 KB 下限），命中就换一组新连接从当前游标续上：不消耗那 4 次重试预算、不退避，多地址时顺便换镜像。换两次仍涓流就标记「远端极慢」并继续下载，不判失败
- 说明：判停滞的下限会跟随**你自己设的限速**与站点风控后的聚合限速（按预期吞吐的一半），所以限速一开不会每个任务都被误判；没有在途连接（排队等连接槽 / 站点冷却）时不计入，剩余量不足一个下限也不干预；暂停恢复时窗口重新起算，不把暂停的那几分钟算成停滞。设置项里可关掉，关掉就回到旧行为
- 修复：速度低于 1 KB/s 时不再报 ETA。按 10 B/s 算出来的「约剩 190583 秒」比不显示更糟，现在改成任务带 `slow: true`、面板显示判定原因
- 设置：新增「停滞看门狗」开关与 `stallWindowSec`（10..600 秒，默认 60），配置文件 schema 升到 13；旧配置读取后自动重写
- 测试：新增 `test/stall.test.mjs` 6 项（换连接后文件哈希仍一致、持续涓流只标记不失败、关掉后不判定、限速下限、排队不算停滞、暂停恢复不误判），总数 79
- 文档：`SECURITY.md` 补上本地路由的访问检查说明与实测矩阵。第三方目录收录我们的条目时加了一句提醒，说这些 HTTP 路由没有 DSH 层面的访问检查、网页可以调用 —— 前缀属实（确实没有登录态），后半句实测不成立：路由校验 loopback + `Host` + `Origin` / `Sec-Fetch-Site`，网页发起的 cross-site 请求一律 403，能调用的只有本机进程与浏览器扩展（与插件同权限，不构成提权）

## 1.5.0（2026-11-27）

- 新增：**分片数运行中爬升**（自动提速）。很多站点限制的是单条连接（每条 300 KB/s），4 条只能跑 1.2 MB/s，而全局连接预算里还空着十几条；以前分片数在探测后就固定，低并发起步的任务再也追不回来，只能取消重建。现在起步阶段每 1.2 秒、之后每 3 秒复核（每次最多加 2 条），满足「平均每条连接 < 640 KB/s、站点未被风控降档、全局预算有空闲、未到上限、尾巴还够切」就把一个分片的剩余区间对半切开、多起一条连接。自动模式最多 8 条连接；调用方显式给了 `threads` 时不爬升
- 说明：切分按字节偏移进行，已下载的字节与游标原样保留——**不需要「重置任务」**，重置只会把已下的字节重下一遍。面板里的「n 线程」是当前还在跑的连接数，爬升后跟着变大，收尾后显示真正用过的并发（不是分片条数）
- 优化：**先跑完的分片把连接交还回来就立刻补活**，不等下一次定时复核。早先「进度过半就不再爬升」的硬门槛会让收尾阶段露馅：4 条连接先把各自的尾巴跑完，剩下 2 条连接慢慢啃最后几 MB。现在只要还有空闲连接、尾巴还够分成两个 256 KB 以上的分片，就继续把最长的剩余区间对半切开——并发上限管的是同时在用的连接数，分片条数可以超过它
- 优化：仍有爬升空间时，分段长度改为 `min(4 MB, 本分片剩余量的一半)`，下限 512 KB。原来一个 4 MB 请求会把小分片整段一次吃完，爬升永远找不到安全切分点（实测 12 MB 文件 4 条连接下一个切分点都没有）。已经到上限（含显式线程数）或尾巴已不够切后恢复 4 MB，不会为了用不上的切分点给每个下载都多加请求
- 优化：没有速度采样时不扩容。既没有「单连接被限速」的证据，也避免 416 / 连不通这类一直失败的任务被切出一串无谓请求
- 修复：`runChunk()` 拿到连接槽后重新读游标再算分段终点。排队期间分片可能已被爬升切走了尾巴，用旧的 position 会请求到不属于本分片的区间
- 实测（本地单连接限速 320 KB/s 的 24 MB 文件，4 条起步）：4 条 → 6 条 → 8 条，连接数在 t=3 秒到顶，全程 sha256 与源文件一致；收尾不再塌成 2 条。同一测试 19.5 秒 → 13.6 秒；不限速的本地服务仍是 0.1 秒、4 个分片、零爬升
- 测试补齐到 73 项：切分不丢字节且区间首尾相接无重叠、显式线程不越界、慢连接下连接数确实上涨且文件哈希不变、收尾后展示的线程数不超过上限、不能爬升时每个分片只发一个请求，以及带宽已满 / 站点降档 / 预算被占 / 尾巴太小 / 没有速度采样五种不爬升情形

## 1.4.2（2026-11-26）

- 修复：低配机器上「并发上限 5、实际只有 1 条连接」。`os.freemem()` 在 Windows 上把系统缓存算成已用，空闲机器也常年 85–95%，负载自适应把内存占用直接当压力，于是预算被永久压在 `round(5 × 0.2) = 1`。现在内存只在接近耗尽时才算压力：空闲物理内存还有 1.5 GiB 一律忽略，否则使用率要到 88% 才开始计入（88→100 线性放大）
- 优化：负载收缩不再被**一次**采样尖峰触发。下载刚起第一波连接时 TLS 握手会让 CPU 冲一下，以前这一次尖峰就足以把预算打到最低，再靠每 4 秒 +1 慢慢爬回来——于是长时间停在低并发。现在收缩要求连续两个采样都高于阈值，单次尖峰只记账
- 优化：没有连接在跑时预算直接回到用户设定值。之前空闲期采样照旧收缩，下一个任务会带着被压低的预算起步，这正是「一开下载就只有 1 条连接」的观感来源
- 优化：恢复步长从基础值的 1/8 提到 1/4，压力回落后约 4 个采样回到满速，而不是 30 秒
- 修复：**服务器不支持 Range 时任务永远下不完**。单连接整段下载的 `while` 循环缺少退出条件，读完整个文件后会立刻再下一遍，表现为连接数 1、请求量暴涨、文件永远不完成。现在读到 EOF 即结束本轮；正文短了明确报「连接提前结束」而不是拼出重复内容
- 修复：服务器对 Range 请求回 200 时，之前一律按「远端文件已变化」整段重下，重开一次仍 200 就判失败。现在先比对响应里的 ETag / Last-Modified：指纹一致或拿不到指纹时按「不支持 Range」回退单连接，指纹确实变了才重下
- 优化：跟随重定向后复用最终地址。GitHub Release 资产走 `api.github.com` 时**每次请求都要吃一次 60 次/小时的未认证配额**（实测 HEAD 5 次剩余从 52 掉到 47），分片一多就必然 403、进而被站点风控降到单连接——这才是 GitHub 下载「并发只有 1」的真因，而不是 api.github.com 不支持 Range（它 302 到的签名 CDN 完整支持 Range）。现在探测时记下最终地址与其过期时间（GitHub 签名链接约 1 小时），分片直接打它；签名失效则丢掉缓存重解析一次，不算风控
- 修复：跨源跳转后复用最终地址时不会再把 `Cookie` / `Authorization` 发到 CDN（`headersForRedirect` 与跟随重定向共用同一套剥离规则）
- 新增：对话输入框上方进度条**显示预估剩余时间**（展开态与收起态都有）。之前 `/summary` 已返回 `etaSeconds`，但前端汇总对象没接收这个字段，进度条因此永远不显示 ETA
- 优化：ETA 改用平滑速度（指数平滑，瞬时速度仍用于显示与曲线）。秒级瞬时速度抖动大，直接算「约剩」会每秒乱跳
- 测试补齐到 67 项：内存缓存不再压并发、单次尖峰不收缩、空闲恢复预算、不支持 Range 单连接下完、忽略 Range 回退、重定向只走一次 302、跨源头剥离与签名过期解析、ETA 取平滑速度

## 1.4.1（2026-11-26）

- 修复：暂停落在探测阶段、随后立刻恢复时，`run()`（探测 → 建临时文件 → 建分片）与分片循环**没有共用运行令牌**，会并发跑起两轮：各自打开 `.mtd-part`、各自覆盖分片游标，先结束的那轮 `finalize()` 把临时文件 `rename` 走，另一轮再 `open` 就报 `ENOENT: no such file or directory … .mtd-part`（macOS / Node 22 的 CI 上稳定复现）。现在 `run()` 在探测、预留文件名、算磁盘、写元信息的每个 await 之后都会复核令牌，被取代就安静退出
- 修复：`run()` 复用上一轮已被 `pause()` abort 掉的 `AbortController`，恢复后的探测会立刻以 `This operation was aborted` 结束并把任务记成失败；现在每轮 `run()` 都换新控制器，旧轮抛出的 AbortError 也不会记到新一轮头上
- 修复：恢复失败任务时若临时文件已被 `cancel` / `clean` / 上一轮收尾清掉，不再把 `ENOENT` 记成任务失败，而是丢掉游标重新探测、从头下载；续传时的打开路径同样兜底
- 测试补齐到 59 项：新增「探测阶段暂停再恢复只保留一轮」「临时文件消失后恢复能重下」两条回归用例

## 1.4.0（2026-11-25）

- 修复：下载目录含中文时可能乱码 —— Windows 的 `reg.exe` 按系统 OEM 代码页（中文系统 GBK）写管道，之前按 UTF-8 解码；现在先严格 UTF-8、失败回退 GBK，并改为收集 `Buffer` 后整体解码，避免多字节字符被分块截断
- 修复：服务器用 GBK 直接写 `Content-Disposition: filename="中文.zip"` 时文件名乱码；现在同样先 UTF-8 再回退 GBK，`filename*` 仍优先
- 修复：`lib` 拆分后 `Downloader.add()` 漏 import `parseHttpUrl`，导致新建下载直接报 `parseHttpUrl is not defined`；补上并新增端到端用例（中文目录 + 中文文件名真实下载）
- 新增预估剩余时间：任务对象返回 `remainingBytes` 与 `etaSeconds`，面板任务行、统计栏、对话进度条都显示 ETA；仅在正在下载且速度有效时给出，避免误导性的 0/∞
- `downloader({ action: 'list' })` 新增 `waitSeconds`（0..300）：一次调用等到任务结束或超时，返回 `waitedSeconds`；新增 `id` 过滤只查单个任务；工具描述、系统提示与 skill 均改为「不要反复轮询 list」
- 补齐工具输出 schema：`remainingBytes`、`etaSeconds`、`siteKey`、`siteThrottle`、`riskRetries`、`riskNote` 之前缺失，站点被限速时会触发 invalid output
- `package.json` 补 `main: ./lib/index.js`，`./lib` 额外导出 `apply` / `inject` 与文件/DoH 工具函数；`exports["./client"]` 已在 1.4.0 提供
- README 重写为产品向首页（一句话定位、30 秒场景、浏览器/aria2 对比表、安装与 Agent 用法、Star 引导）；PUBLISHING 补 GitHub About 文案与 Topics 清单
- 新增 `doh_lookup` 工具：任何会话都能走 DoH 解析，支持 A/AAAA/CNAME/TXT/MX/NS/SOA/PTR/SRV/CAA/HTTPS、批量域名、自定义提供商与跳过缓存；传 IP 时原样返回。本机 DNS 被污染时可先取真实 IP 再直连
- 新增 `http_probe` 工具：只发 HEAD 或 1 字节 Range，返回大小、Range 支持、文件名、ETag/Last-Modified，401/403 时说明所需请求头；可选 `doh: true` 走 DoH 解析
- 内部能力拆成可复用模块 `lib/doh.js` / `lib/net.js` / `lib/limits.js` / `lib/files.js` / `lib/checksum.js`，不依赖 DSH 上下文；包内开放 `./lib`、`./doh`、`./net`、`./limits`、`./files`、`./checksum` 子路径导入
- `createDohResolver()` 支持自定义 DoH 端点（`endpoint`）与可配置超时/缓存 TTL，并额外返回 CNAME/TXT 等记录
- 面板所有设置收进一张「设置」折叠卡片（默认收起），标题栏显示并发 / 限速 / 静默阈值 / DoH 状态的摘要；展开后按「连接与带宽」「下载与续传」「Agent 与阈值」「网络与站点」四组排列，每项说明独占一行
- 测试补齐到 57 项：lib 模块独立导入、DoH 解析与缓存、`doh_lookup` 参数校验与 IP 短路、`http_probe` 不读正文、旧 `maxConcurrent` 键不会被当成连接上限、OEM/GBK 输出与响应头文件名解码、中文目录端到端下载、ETA 计算；另加回归项——416 不再空转、正文空闲超时、暂停后立刻恢复只有一轮、重启恢复、`clean` 释放文件名、队列中任务可暂停、多租户站点不被误并
- 修复（全量审查）：Range 请求收到 **416** 时不再当作「本段已完成」——之前游标不前进、退避计数归零，会以每秒数十次的速率持续打远端且永不结束；现在抛 `RANGE_UNSATISFIABLE`，整轮只重建一次分片，再失败就带原因失败
- 修复：`lib` 拆分后 `restoreTasks()` 漏 import `existsSync`，导致请求被逐条静默吞掉、**重启后一个任务都恢复不出来**（磁盘上会留下孤立的 `.mtd-part`）
- 修复：`/pick-directory` 里 `electronDialog()` / `NATIVE_PICKER` 未定义，Windows 点「选择…」必然抛错并伪装成「用户取消」；现在原生选择器真正可用，失败也会如实返回 `ok: false`
- 修复：下载中 `pause` 后立刻 `resume` 会留下两轮并发的分片循环——旧轮收尾可能对新轮 `finalize()`/`fail()`，成功后还残留 `file closed` 错误；现在每轮持有 `runToken`，旧轮发现令牌变化就退出
- 修复：分片正文没有空闲超时，服务端回了 206 头和几个字节就停住时任务会永远卡在 `downloading`、速度 0、并一直占着全局连接槽；现在 30 秒无新字节即中断重试（`ioIdleTimeoutMs` 可覆盖）
- 修复：`Retry-After` 之前是死代码（`retryDelay` 的调用点从不传响应）；现在 HTTP 错误会带上 `retryAfterMs`，分片重试与探测重试都会遵循服务端节奏
- 修复：恢复任务时补回 `origin` / `forceDisplay` / `doh` / `dohProvider` / `github`，并写入任务记录；否则用户任务恢复后会被当成静默任务从面板消失
- 修复：`clean()` 未释放文件名占位，失败任务清掉后同名下载会莫名变成 `xxx (1).bin`
- 修复：`dispose()` 未关闭 DoH 的 undici Agent，插件重载会留下 keep-alive 连接
- 修复：排队中（`queued`）的任务 `pause` 之前是静默无效但返回成功；现在会真正停下，`resume` 对 `canceled` / `completed` 返回明确错误
- 工具：`forceDisplay` / `doh` / `dohProvider` / `github` 之前不在参数 schema 里（Agent 无法发现），现在补齐；`list` 新增 `timedOut`，`waitSeconds` 会响应工具取消信号，查不存在的 id 返回明确错误，并删掉描述里实际从不返回的 `history` 承诺
- 修复：URL 里含非法百分号编码（如 `%zz`）时 `filenameFromUrl` 抛 `URIError` 导致整个任务失败，现在回退到未解码的文件名
- 修复：面板原生目录选择器的按钮类名与头部目录行同名，样式互相污染；线程默认值现在跟随 Host 配置而不是硬编码 4
- 站点归并：`github.io` / `s3.amazonaws.com` / `aliyuncs.com` 等多租户后缀不再按最后两段合并，避免一个租户被风控降档时误伤同后缀的其它站点
- 文档：GUIDE 版本号与测试覆盖、DEVELOPMENT 的分片字段/状态机/路由/slot 映射、SECURITY 的跨域 Cookie 描述、MARKETPLACE 的能力描述全部与代码对齐（负载恢复实测约 28 秒，文案不再写「十几秒」）
- 启动时若设置文件仍是旧 schema（如 v10 带 `maxConcurrent: 3`），读取后立即重写为当前 schema，并发上限回到默认 16，面板不再显示旧的 3
- 设备负载自适应（默认开）：每 2 秒采样系统 CPU/内存，压力 ≥55/70/85/95% 时把连接预算压到 80/60/35/20%，**立即收缩**、回落后每两周期抬一档逐步恢复；面板显示 CPU、内存、档位与实际生效连接数
- 站点风控自适应（默认开）：同一网站（按注册域归并，含子域与不同页面，GitHub 各域统一算 github.com）命中 403/429/503 后按站点降档——并发 4→2→1、站点聚合限速 2M→768K→256K→128K、冷却 3→8→20→60 秒；同一波并发失败只降一档，冷却在槽位外等待，进度不丢，连续成功逐档恢复
- 站点之间策略独立：被风控站点的冷却不占全局连接，不影响其它站点；单任务降档重试上限 3 次，超出后失败并说明
- 面板新增「站点限速」列表（站点、档位、并发、限速、剩余冷却）与任务级 `siteThrottle` / `riskRetries` / `riskNote`；`/state` 新增 `resources`、`sites`、`effectiveConnections`
- 设置文件升到 version 12（`loadAdaptive`、`siteAdaptive`）
- 面板设置「同时下载任务数」改为「并发限制数」：限制的是连接数（并发上限 = 并发任务数 × 单任务线程数），默认 16，范围 1..64
- 新增全局连接预算 `ConnectionSlots`：所有任务（含 Agent 自主模式、显式 `threads`）共享同一上限，超出排队；Agent 无法绕过
- 任务活跃数上限随连接预算推导，单个任务的分片数也不会超过预算
- 每个连接按 4 MB 分段轮转：多任务共享预算时轮流占用，不会让先来的任务独占全部连接
- 面板统计新增「连接 x/y」，取 0 时也可从 `state.activeConnections` 读取
- 设置文件升到 version 11（`maxConnections`），旧 `maxConcurrent` 字段忽略并回落默认 16

## 1.3.0

- 续传指纹校验：`.mtd-meta` 旁证（地址/大小/ETag/Last-Modified）+ 续传前复核 + 完成前复核；不一致从头重下或拒绝交付
- 分片请求带 `If-Range`（强 ETag 优先，否则 Last-Modified）；下载途中远端换版本自动整段重下，不会拼出混合文件
- 探测失败时不再静默续传：有校验值且开启指纹校验则明确失败
- 新增「续传指纹校验」开关（默认开）；任务详情返回 `fingerprint.state/note`
- 自动分片数：未显式指定 `threads` 时按大小选 4/6/8 条连接，新增「自动分片数」开关（默认开）
- 多算法校验：SHA-256 / SHA-512 / SHA-1 / MD5 / CRC32；`checksum: { algorithm, value }`，保留 `sha256` 旧参数
- 面板高级选项增加校验算法选择
- 测试补齐到 20 项：指纹变化、If-Range 重开、续传复核、探测失败拒绝续传、阶梯线程

## 1.2.0

- 新增多算法校验：SHA-256 / SHA-512 / SHA-1 / MD5 / CRC32
- 新增 `checksum: { algorithm, value }` 参数；保留 `sha256` 旧参数
- 面板高级选项增加校验算法选择
- 与 1.3.0 一起发布

## 1.1.2

- 大文件曲线改为速度曲线：等距速度刻度、按整数 MB/KB 步长取整、移除时间轴、增强网格可见性
- 修复曲线末端圆点按进度而非速度定位的问题
- 新增 `forceDisplay`：Agent 可按任务覆盖静默阈值；强制显示的任务也会显示速度曲线

## 1.1.1

- 修正 `engines.node` 为 `>=22`：undici 8 在 Node 20 上无法加载
- CI 矩阵改为 Node 22 / 24，全部通过

## 1.1.0

- 新增 DoH 解析模式：Cloudflare / AliDNS / Tencent 三选一，开启前弹风险确认；Agent 可用 `doh` / `dohProvider` 按任务启用，失败回退系统 DNS
- 新增 GitHub 模式：面板开关 + Agent 按任务 `github: true`，把 Release 直链换成 API 资产链接，绕过 github.com DNS 污染
- 依赖 `undici` 以支持自定义 DNS dispatcher；最低 Node 提升到 22（undici 8 在 Node 20 上不兼容）
- 实测：GitHub 直链在 DoH（AliDNS/Tencent）下可下载；GitHub 模式无需 DoH 也可下载

## 1.0.4

- 默认全局限速改为 100 MB/s（`rateLimitKb: 102400`），仍可在面板调整或设为 0 关闭
- 实测：AMD 623 MB 驱动在 4 线程 + 100 MB/s 上限下完成，平均约 43 MB/s，说明上限高于 CDN 实际带宽
- 本地 128 MB 文件约 62 MB/s（受宿主/磁盘限制，未触顶）

## 1.0.3

- 在 DSH `0.2.2-rc.1` 上完成兼容性验证：Agent 自主模式下带请求头 + SHA-256 的 2 MB 分片下载正常
- 无功能变更，仅标记 0.2.2 兼容

## 1.0.2

- 标记 DSH `0.2.1-rc.5` 兼容性：官方 rc.3 → rc.5 未改动插件使用的 slots / tools / webServer / locale 接口
- 无功能变更，升级可选

## 兼容性

- 已核对 DSH `0.2.1-rc.5`：官方 rc.3 → rc.5 仅调整思考内容展示与版本号，插件使用的 slots / tools / webServer / locale 接口未变，1.0.1 可直接运行。

## 1.0.1

- 修复 Windows + Node 20 下 `npm test` 的 shell 通配符问题，CI 全绿
- 明确 npm 发布目标为 registry.npmjs.org

## 1.0.0

首个发布版本。

- HTTP/HTTPS Range 分片并发下载，最多 16 连接/任务，服务器不支持 Range 时回退单连接
- 断点续传：暂停/恢复、ETag/Last-Modified 校验、未完成任务跨重启恢复
- 自定义请求头（Cookie / Referer / Authorization），401/403 提示
- 分片重试（指数退避）、请求超时、镜像回退
- 批量 URL、SHA-256 校验、下载前磁盘空间检查
- 全局限速、并发限制数、单线程阈值、静默下载阈值
- Agent 工具与技能，用户手动下载始终显示并多线程
- 侧边栏面板、对话进度条、Windows 原生目录选择器（macOS/Linux 回退）
