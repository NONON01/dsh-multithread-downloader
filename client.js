/**
 * 多线程下载器 —— Client 半边。
 *
 * 在侧边栏注册图标，在 main 面板注册下载器页面；通过 /api/mtd/* 调用 Host
 * 半边，轮询任务进度。样式只使用 --dsw-alias-* 主题 token。
 */
window.__ModuleLoader__.load({
  id: 'dsh-multithread-downloader',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    const NS = 'multithread-downloader'
    const API = 'api/mtd'
    const POLL_MS = 900

    const zh = {
      title: '多线程下载器',
      subtitle: 'HTTP Range 分片并发下载，保存到 dsh 所在机器',
      'form.url': '下载地址',
      'form.urlPlaceholder': 'https://example.com/file.zip',
      'form.directory': '保存目录（可选）',
      'form.directoryPlaceholder': '默认：{directory}',
      'form.threads': '线程',
      'form.browse': '选择…',
      'form.browseTitle': '选择下载目录',
      'form.newTitle': '新建下载',
      'form.browseUnavailable': '无可用目录选择器，请直接输入下载路径',
      'error.pick': '选择目录失败：{message}',
      'error.list': '读取目录失败：{message}',
      'view.label': '查看',
      'view.basic': '基本',
      'view.detailed': '详细信息',
      'view.full': '完整',
      'form.advanced': '高级选项',
      'form.advancedState': '请求头 · 校验 · 批量',
      'form.headers': '请求头',
      'form.headersHint': '每行一条，例如 Cookie: a=b 或 Referer: https://example.com/',
      'form.headersPlaceholder': 'Cookie: a=b\nReferer: https://example.com/',
      'form.checksum': '校验值',
      'form.checksumOptional': '填了才校验',
      'form.checksumHint': '粘贴与算法位数一致的十六进制值；下载结束后比对，不一致会标记失败',
      'form.checksumAlgorithm': '校验算法',
      'form.checksumValue': '校验值',
      'form.checksumPlaceholder': '{bits} 位十六进制',
      'form.batch': '批量 URL',
      'form.batchCount': '{count}/20',
      'form.batchHint': '每行一个地址，最多 20 个；填写后忽略上方单个地址',
      'form.batchPlaceholder': 'https://example.com/a.zip\nhttps://example.com/b.zip',
      'form.batchTooMany': '一次最多批量添加 20 个地址',
      'form.submit': '开始下载',
      'form.submitting': '正在创建…',
      'stats.active': '进行中',
      'stats.finished': '已完成',
      'stats.speed': '总速度',
      'stats.eta': '预计剩余',
      'stats.tasks': '任务',
      'stats.connections': '连接',
      'empty.title': '还没有下载任务',
      'empty.hint': '在上方填入下载地址，选择线程数后开始下载。',
      'status.queued': '排队中',
      'status.probing': '解析中',
      'status.downloading': '下载中',
      'status.paused': '已暂停',
      'status.completed': '已完成',
      'status.failed': '失败',
      'status.canceled': '已取消',
      'action.pause': '暂停',
      'action.resume': '继续',
      'action.cancel': '取消',
      'action.remove': '移除',
      'action.retry': '重试',
      'action.confirmCancel': '确认取消',
      'task.threads': '{count} 线程',
      'task.eta': '约剩 {eta}',
      'task.unknownSize': '大小未知',
      'chart.title': '大文件速度曲线',
      'chart.window': '近 {seconds} 秒',
      'chart.eta': '预计剩余 {eta}',
      'chart.average': '平均 {speed}',
      'chart.waiting': '采样中…',
      'settings.threshold': '静默下载阈值',
      'settings.thresholdUnit': 'MB',
      'settings.thresholdHint': '仅约束 Agent 任务：小于该值时静默完成，不在面板和对话中显示',
      'settings.thresholdOffHint': '已关闭：显示所有任务',
      'settings.minThreadOffHint': '已关闭：所有任务按线程数分片',
      'settings.rate': '全局限速（KB/s，0 = 不限）',
      'settings.rateHint': '所有下载共享此带宽上限',
      'settings.concurrency': '并发限制数',
      'settings.concurrencyHint': '并发上限 = 并发任务数 × 单任务线程数，默认 16（1–128）；Agent 指定的线程数同样受此约束，不可绕过',
      'settings.loadAdaptive': '设备负载自适应',
      'settings.loadAdaptiveHint': '每 2 秒采样 CPU 与内存：压力高时立即收缩连接预算，资源充裕后逐步恢复到设定值',
      'settings.loadAdaptiveOffHint': '已关闭：始终按设定值分配连接，不看设备负载',
      'settings.siteAdaptive': '站点风控自适应',
      'settings.siteAdaptiveHint': '同一网站（含子域）返回 403/429/503/567 时降低该站并发并叠加站点限速，冷却后逐步恢复；不同网站各自独立',
      'settings.siteAdaptiveOffHint': '已关闭：被拒站点按普通失败重试，不做降档',
      'stats.load': '负载',
      'stats.memory': '内存 {percent}%',
      'stats.effective': '有效并发',
      'site.title': '站点限速',
      'site.connections': '{count} 连接',
      'site.cooldown': '冷却 {seconds}s',
      'site.note': 'HTTP {status} 触发风控 · 第 {signals} 次',
      'task.risk': '站点限速 L{level} · {connections} 连接 · {rate}/s',
      'load.level.normal': '正常',
      'load.level.elevated': '偏高',
      'load.level.high': '高',
      'load.level.critical': '紧张',
      'settings.agentOnHint': '已开启：阈值设置已屏蔽（仍约束 Agent 任务）；手动下载始终多线程并显示',
      'settings.doh': 'DoH 解析',
      'settings.dohHint': '通过 HTTPS 查询 DNS，绕过被污染的本地 DNS；失败时回退系统 DNS',
      'settings.dohProvider': 'DoH 提供商',
      'settings.dohRiskTitle': '启用 DoH 解析？',
      'settings.dohRiskText': 'DoH 会把域名查询发送给你选择的第三方解析服务，并可能改变下载连接的实际目标。解析失败时会回退系统 DNS。请确认你信任该提供商后再启用。',
      'settings.dohRiskConfirm': '确认启用',
      'settings.github': 'GitHub 模式',
      'settings.githubHint': '把 GitHub Release 直链换成 API 资产链接，绕过 github.com DNS 污染',
      'settings.refererPresets': '预设 Referer',
      'settings.refererPresetsHint': 'GitHub / SourceForge / Google Drive / OneDrive / 百度网盘 / 腾讯云 COS / 阿里云 OSS / 123 云盘 / 蓝奏云 / MediaFire / MEGA / B 站 / Hugging Face 等平台自动补 Referer；已手动填写的不覆盖',
      'settings.cancel': '取消',
      'cookies.title': 'Cookie 管理',
      'cookies.manageTitle': 'Cookie 管理',
      'cookies.close': '关闭',
      'cookies.clear': '清除',
      'cookies.manageHint': '名称、内容、域必填；路径、发送、HttpOnly、已创建、到期可选。同名同路径同域覆盖旧的，其余保留。',
      'cookies.hint': '需要登录才能下载时，在这里手动填写 Cookie、用「从浏览器导入」把日常浏览器的登录态搬进来，或把 Cookie 的截图/文本发给 Agent 导入。Cookie 只保存在 Host 本地设置文件里，可随时删除。',
      'cookies.stored': '已保存 {host} 的 Cookie（{count} 条）',
      'cookies.storedExpired': '已保存 {host} 的 Cookie（{count} 条，其中 {expired} 条已过期）',
      'cookies.listEmpty': '还没有保存任何 Cookie',
      'cookies.deleteSite': '删除整站',
      'cookies.deleteGroup': '删除这一组（{count} 个站点）',
      'cookies.deleteOne': '删除 {name}',
      'cookies.expiredTag': '已过期',
      'cookies.validTag': '有效',
      'cookies.sessionTag': '会话',
      'cookies.expiresAt': '到期 {time}',
      'cookies.tabSaved': '已保存 {count}',
      'cookies.tabBrowser': '从浏览器导入',
      'cookies.tabForm': '手动填写 {count}',
      'cookies.tabPaste': '批量粘贴',
      'cookies.bridgeTitle': 'Edge / Chrome / Brave（扩展桥）',
      'cookies.bridgeHint': '装一次扩展，它一连上就把这个浏览器的 Cookie 快照整份推过来（值只经 127.0.0.1、只存在内存里）；勾选站点点导入即可——导入直接在本地完成，不会再回去问扩展。',
      'cookies.bridgeSteps': '扩展管理 → 打开「开发者模式」→「加载已解压的扩展程序」，目录路径点右边按钮复制。扩展里写了固定 ID，加载完几秒内会自己连上，不需要配对码。',
      'cookies.bridgeStateOff': '接收器没起来（端口可能被占用）',
      'cookies.bridgeAutoWaiting': '等待扩展连接：加载扩展目录后几秒内就会连上，不用操作扩展',
      'cookies.bridgeConnected': '已连接 · {hosts} 个站点 / {count} 条（{ago} 秒前读取，可直接导入）',
      'cookies.bridgeConnectedNoIndex': '扩展已连接，正在接收 Cookie 快照…',
      'cookies.bridgePushFailed': '快照被拒：{error}',
      'cookies.bridgePushEmpty': '扩展连上了，但这次读到 0 条 Cookie——在浏览器扩展页点「重新加载」再点「读取」',
      'cookies.bridgePushFiltered': '扩展推来 {raw} 条，却没有一条能落成站点：扩展可能没重载，点「读取」再试',
      'cookies.bridgeOfflineSnapshot': '扩展已断开，快照为 {ago} 秒前读取（仍可导入）',
      'cookies.bridgeRefresh': '读取',
      'cookies.bridgeRefreshing': '正在读取…',
      'cookies.bridgeRefreshed': 'Cookie 快照已更新',
      'cookies.bridgeRefreshTimeout': '扩展没有回话：确认浏览器开着、扩展已加载，再试一次',
      'cookies.bridgeCopyPath': '复制插件目录',
      'cookies.bridgeCopied': '插件目录已复制',
      'cookies.bridgeFilterLabel': '筛选站点',
      'cookies.bridgeFilterPlaceholder': '按站点名筛选',
      'cookies.bridgeFilterEmpty': '没有匹配的站点',
      'cookies.bridgePickAll': '全选',
      'cookies.bridgePickNone': '全不选',
      'cookies.bridgePicked': '已选 {hosts} 个站点（{count} 条）',
      'cookies.bridgePickEmpty': '先勾选要导入的站点',
      'cookies.bridgeImport': '导入所选',
      'cookies.bridgeRunning': '正在写入并验证…',
      'cookies.bridgeImported': '已导入 {count} 条（{hosts} 个站点）',
      'cookies.bridgeTruncated': '站点太多，只显示前 {count} 个（按条数排序）',
      'cookies.bridgeCheckOk': '{host} 正常',
      'cookies.bridgeCheckBad': '{host} 失败：{detail}',
      'cookies.bridgeCheckTitle': '有效性检查',
      'cookies.fxTitle': 'Firefox（直接读取）',
      'cookies.fxHint': 'Firefox 把 Cookie 以明文存在 cookies.sqlite 里（密钥库只用于登录密码），所以不需要扩展：只读打开就能读，值不进日志，也不改动原文件。要不要先退出 Firefox？不需要。',
      'cookies.fxScan': '扫描 Firefox 配置',
      'cookies.fxScanning': '扫描中…',
      'cookies.fxNone': '没找到 Firefox 配置：本机可能没装 Firefox，或装的是便携版（配置不在标准目录）',
      'cookies.fxReady': '可读',
      'cookies.fxDefault': '默认',
      'cookies.fxUnreadable': '读不到：{detail}',
      'cookies.fxImport': '导入',
      'cookies.fxImporting': '读取中…',
      'cookies.fxImported': '已导入 {count} 条（{hosts} 个站点）',
      'cookies.fxEmpty': '这个配置里没有可导入的 Cookie',
      'cookies.fxDomainsLabel': '域名（逗号分隔，留空 = 全部）',
      'cookies.fxDomainsPlaceholder': 'bilibili.com, zhihu.com',
      'cookies.sessionCount': '{count} 条会话',
      'cookies.selectAll': '全选',
      'cookies.selectNone': '全不选',
      'cookies.selectedCount': '已选 {count} 条',
      'cookies.totalCount': '共 {count} 条',
      'cookies.refresh': '刷新',
      'cookies.deleteSelected': '删除所选 {count} 条',
      'cookies.removedCount': '已删除 {count} 条',
      'cookies.groupSummary': '{sites} 个站点 · {count} 条',
      'cookies.sourceManual': '手动',
      'cookies.sourceBrowser': '浏览器',
      'cookies.edit': '编辑',
      'cookies.editHint': '改完点保存；到期时间清空后按会话 Cookie 处理',
      'cookies.saveEdit': '保存修改',
      'cookies.cancelEdit': '取消',
      'cookies.updated': '已保存修改',
      'cookies.clearRows': '清空',
      'cookies.parsed': '解析出 {count} 条 Cookie',
      'cookies.addRow': '添加一条',
      'cookies.removeRow': '删除这条',
      'cookies.rowName': '名称',
      'cookies.rowValue': '内容',
      'cookies.rowDomain': '域',
      'cookies.rowPath': '路径',
      'cookies.rowSend': '发送',
      'cookies.sendHostOnly': '仅限相同站点',
      'cookies.sendSubdomains': '包含子域',
      'cookies.rowHttpOnly': 'HttpOnly（脚本不可读）',
      'cookies.rowCreated': '已创建',
      'cookies.rowExpires': '到期',
      'cookies.more': '更多',
      'cookies.less': '收起',
      'cookies.paste': '批量粘贴',
      'cookies.pastePlaceholder': 'name=value; name2=value2\n或每行一条，或 DevTools 表格（Tab 分隔），或「名称/内容/域」表单，或 JSON',
      'cookies.pasteHint': '点「解析」拆成条目并切到「手动填写」；同名同路径以最后一条为准。',
      'cookies.parse': '解析',
      'cookies.parsing': '解析中…',
      'cookies.save': '保存',
      'cookies.saving': '保存中…',
      'cookies.emptyRows': '还没有填写任何 Cookie，点「添加一条」或到「批量粘贴」解析。',
      'cookies.incomplete': '有 {count} 条缺少名称或内容，已跳过',
      'cookies.needDomain': '请填写域名（Cookie 要发给哪个站点）',
      'cookies.saved': '已保存 {count} 条 Cookie（{hosts} 个站点）',
      'cookies.removed': '已删除',
      'cookies.busy': '处理中…',
      'cookies.count': '{count} 条',
      'cookies.warn': '解析提示：{message}',
      'cookies.needUrl': '先填写上方下载地址，或在弹窗里直接填域名',
      'error.cookies': 'Cookie 操作失败：{message}',
      'error.cookies': 'Cookie 操作失败：{message}',

      'settings.agentOffHint': '已关闭：面板参数可调',
      'settings.invalid': '请输入 1 KB – 10 GB 之间的数值',
      'settings.minThread': '单线程阈值',
      'settings.minThreadHint': '仅约束 Agent 任务：小于该值时不分片、单连接下载',
      'settings.minThreadInvalid': '请输入 0 – 10 GB 之间的数值',
      'settings.unit': '单位',
      'settings.minThreadEnabled': '启用单线程阈值',
      'settings.autoThreads': '自动分片数',
      'settings.autoThreadsHint': '按大小自动选 4/6/8 条连接，每条连接被限速时运行中自动加连接（最多 8 条）；显式指定线程数时以指定值为准',
      'settings.autoThreadsOffHint': '已关闭：统一使用面板上的线程数',
      'settings.fingerprintResume': '续传指纹校验',
      'settings.fingerprintResumeHint': '续传前与收尾核对 ETag/Last-Modified，分片请求带 If-Range；远端换版本会自动从头重下',
      'settings.fingerprintResumeOffHint': '已关闭：只按文件大小判断，远端换版本可能拼出混合文件',
      'settings.stallWatchdog': '停滞看门狗',
      'settings.stallWatchdogHint': '连接半死却还在涓流（几 B/s）时，按窗口吞吐判定停滞并换一组连接；两次仍极慢就标记「远端极慢」，继续下而不判失败',
      'settings.stallWatchdogOffHint': '已关闭：只靠 30 秒正文空闲超时，涓流连接会一直挂着',
      'settings.agentAutonomy': 'Agent 自主模式',
      'settings.agentAutonomyHint': '开启后阈值设置屏蔽但继续约束 Agent 任务；面板手动下载不受限制',
      'settings.title': '设置',
      'settings.summary': '并发 {connections} · {rate} · 静默 {threshold} · {doh}',
      'settings.rateValue': '{kb} KB/s',
      'settings.unlimited': '不限速',
      'settings.silentOff': '静默关',
      'settings.dohOn': 'DoH 开',
      'settings.dohOff': 'DoH 关',
      'settings.group.connection': '连接与带宽',
      'settings.group.download': '下载与续传',
      'settings.group.agent': 'Agent 与阈值',
      'settings.group.network': '网络与站点',
      'badge.unfinished': '{count} 个未完成任务',
      'dock.open': '打开面板',
      'dock.tasks': '{count} 个下载任务',
      'dock.rest': '还有 {count} 个下载任务',
      'dock.hide': '隐藏进度',
      'dock.show': '重新显示进度',
      'error.request': '无法连接 Host 下载服务：{message}',
      'error.add': '创建下载失败：{message}',
      'error.control': '操作失败：{message}',
      'directory': '保存到 {directory}',
    }

    const en = {
      title: 'Multithread Downloader',
      subtitle: 'Parallel HTTP Range downloads saved on the dsh host',
      'form.url': 'URL',
      'form.urlPlaceholder': 'https://example.com/file.zip',
      'form.directory': 'Directory (optional)',
      'form.directoryPlaceholder': 'Default: {directory}',
      'form.threads': 'Threads',
      'form.browse': 'Browse…',
      'form.browseTitle': 'Choose download directory',
      'form.newTitle': 'New download',
      'form.browseUnavailable': 'No directory picker available — type the download path directly',
      'error.pick': 'Could not pick a directory: {message}',
      'error.list': 'Could not read the folder: {message}',
      'view.label': 'View',
      'view.basic': 'Basic',
      'view.detailed': 'Detailed',
      'view.full': 'Full',
      'form.advanced': 'Advanced',
      'form.advancedState': 'headers · checksum · batch',
      'form.headers': 'Request headers',
      'form.headersHint': 'One per line, e.g. Cookie: a=b or Referer: https://example.com/',
      'form.headersPlaceholder': 'Cookie: a=b\nReferer: https://example.com/',
      'form.checksum': 'Checksum',
      'form.checksumOptional': 'optional',
      'form.checksumHint': 'Paste the hex digest matching the algorithm; the file is verified after download and marked failed on a mismatch',
      'form.checksumAlgorithm': 'Checksum algorithm',
      'form.checksumValue': 'Checksum value',
      'form.checksumPlaceholder': '{bits}-digit hex',
      'form.batch': 'Batch URLs',
      'form.batchCount': '{count}/20',
      'form.batchHint': 'One URL per line, up to 20; when filled the single URL above is ignored',
      'form.batchPlaceholder': 'https://example.com/a.zip\nhttps://example.com/b.zip',
      'form.batchTooMany': 'At most 20 URLs per batch',
      'form.submit': 'Start download',
      'form.submitting': 'Creating…',
      'stats.active': 'Active',
      'stats.finished': 'Completed',
      'stats.speed': 'Total speed',
      'stats.eta': 'ETA',
      'stats.tasks': 'Tasks',
      'stats.connections': 'Connections',
      'empty.title': 'No downloads yet',
      'empty.hint': 'Paste a URL above, choose the thread count, and start.',
      'status.queued': 'Queued',
      'status.probing': 'Probing',
      'status.downloading': 'Downloading',
      'status.paused': 'Paused',
      'status.completed': 'Completed',
      'status.failed': 'Failed',
      'status.canceled': 'Canceled',
      'action.pause': 'Pause',
      'action.resume': 'Resume',
      'action.cancel': 'Cancel',
      'action.remove': 'Remove',
      'action.retry': 'Retry',
      'action.confirmCancel': 'Confirm cancel',
      'task.threads': '{count} threads',
      'task.eta': 'ETA {eta}',
      'task.unknownSize': 'Unknown size',
      'chart.title': 'Large-file speed',
      'chart.window': 'Last {seconds}s',
      'chart.eta': 'ETA {eta}',
      'chart.average': 'Avg {speed}',
      'chart.waiting': 'Sampling…',
      'settings.threshold': 'Silent download threshold',
      'settings.thresholdUnit': 'MB',
      'settings.thresholdHint': 'Applies to agent tasks only: below this size they stay out of the panel and conversation strip',
      'settings.thresholdOffHint': 'Off: every task is shown',
      'settings.minThreadOffHint': 'Off: every task splits across threads',
      'settings.rate': 'Global rate limit (KB/s, 0 = unlimited)',
      'settings.rateHint': 'Shared by all downloads',
      'settings.concurrency': 'Connection limit',
      'settings.concurrencyHint': 'Cap = concurrent tasks × threads per task; default 16 (1–128). Threads an agent specifies are bound by the same cap',
      'settings.loadAdaptive': 'Device load adaptation',
      'settings.loadAdaptiveHint': 'Samples CPU and memory every 2s: shrinks the connection budget at once under pressure and recovers it gradually',
      'settings.loadAdaptiveOffHint': 'Off: the configured limit is always used, regardless of device load',
      'settings.siteAdaptive': 'Site risk-control adaptation',
      'settings.siteAdaptiveHint': 'On 403/429/503/567 from one site (subdomains included) it lowers that site\'s connections and adds a site-wide rate limit, then recovers gradually; other sites are unaffected',
      'settings.siteAdaptiveOffHint': 'Off: rejected sites are retried like ordinary failures, with no throttle step-down',
      'stats.load': 'Load',
      'stats.memory': 'Mem {percent}%',
      'stats.effective': 'Effective conns',
      'site.title': 'Throttled sites',
      'site.connections': '{count} conns',
      'site.cooldown': 'cooling {seconds}s',
      'site.note': 'risk control on HTTP {status} · signal {signals}',
      'task.risk': 'Site throttled L{level} · {connections} conns · {rate}/s',
      'load.level.normal': 'normal',
      'load.level.elevated': 'elevated',
      'load.level.high': 'high',
      'load.level.critical': 'critical',
      'settings.agentOnHint': 'On: thresholds are masked but still govern agent tasks; manual downloads stay multi-threaded and visible',
      'settings.doh': 'DoH resolution',
      'settings.dohHint': 'Resolve DNS over HTTPS to bypass local poisoning; falls back to system DNS on failure',
      'settings.dohProvider': 'DoH provider',
      'settings.dohRiskTitle': 'Enable DoH resolution?',
      'settings.dohRiskText': 'DoH sends DNS queries to the selected third-party resolver and may change the actual download target. It falls back to system DNS when resolution fails. Enable only if you trust this provider.',
      'settings.dohRiskConfirm': 'Enable',
      'settings.github': 'GitHub mode',
      'settings.githubHint': 'Rewrite GitHub Release links to API asset URLs to bypass github.com DNS poisoning',
      'settings.refererPresets': 'Preset Referer',
      'settings.refererPresetsHint': 'Sends the platform Referer for GitHub / SourceForge / Google Drive / OneDrive / Baidu Pan / Tencent COS / Aliyun OSS / 123pan / Lanzou / MediaFire / MEGA / Bilibili / Hugging Face; a Referer you set yourself always wins',
      'settings.cancel': 'Cancel',
      'cookies.title': 'Cookie management',
      'cookies.manageTitle': 'Cookie management',
      'cookies.close': 'Close',
      'cookies.clear': 'Clear',
      'cookies.manageHint': 'Name, value and domain are required; path, send scope, HttpOnly, created and expires are optional. The same name + path + domain replaces the old cookie, everything else is kept.',
      'cookies.hint': 'For links that need a login, fill in the cookies here, import them from your daily browser, or send the cookie screenshot/text to the agent. Cookies stay in the Host settings file and can be deleted at any time.',
      'cookies.stored': 'Saved cookies for {host} ({count})',
      'cookies.storedExpired': 'Saved cookies for {host} ({count}, {expired} expired)',
      'cookies.listEmpty': 'No cookies saved yet',
      'cookies.deleteSite': 'Delete site',
      'cookies.deleteGroup': 'Delete this group ({count} sites)',
      'cookies.deleteOne': 'Delete {name}',
      'cookies.expiredTag': 'expired',
      'cookies.validTag': 'valid',
      'cookies.sessionTag': 'session',
      'cookies.expiresAt': 'expires {time}',
      'cookies.tabSaved': 'Saved {count}',
      'cookies.tabBrowser': 'Import from browser',
      'cookies.tabForm': 'Fill in {count}',
      'cookies.tabPaste': 'Paste in bulk',
      'cookies.bridgeTitle': 'Edge / Chrome / Brave (extension bridge)',
      'cookies.bridgeHint': 'Install the companion extension once. As soon as it connects it pushes this browser\'s whole cookie snapshot here (values only over 127.0.0.1, memory only); tick the sites and import — the import happens locally and never asks the extension again.',
      'cookies.bridgeSteps': 'Extensions → enable Developer mode → Load unpacked, then copy the folder path with the button on the right. The manifest carries a fixed key, so the extension connects on its own within seconds — no pairing code.',
      'cookies.bridgeStateOff': 'Receiver is not running (the port may be taken)',
      'cookies.bridgeAutoWaiting': 'Waiting for the extension to connect: it does so by itself a few seconds after you load the folder',
      'cookies.bridgeConnected': 'Connected · {hosts} site(s) / {count} cookie(s) (snapshot from {ago}s ago, ready to import)',
      'cookies.bridgeConnectedNoIndex': 'Extension connected — receiving the cookie snapshot…',
      'cookies.bridgePushFailed': 'Snapshot rejected: {error}',
      'cookies.bridgePushEmpty': 'The extension is connected but read 0 cookies this time — click Reload in the browser extension page, then Read here',
      'cookies.bridgePushFiltered': 'The extension sent {raw} cookies and none mapped to a site: it is probably still the old build, click Read to retry',
      'cookies.bridgeOfflineSnapshot': 'Extension offline — snapshot is {ago}s old (import still works)',
      'cookies.bridgeRefresh': 'Read',
      'cookies.bridgeRefreshing': 'Reading…',
      'cookies.bridgeRefreshed': 'Cookie snapshot updated',
      'cookies.bridgeRefreshTimeout': 'The extension did not answer: check that the browser is open and the extension is loaded, then try again',
      'cookies.bridgeCopyPath': 'Copy extension folder',
      'cookies.bridgeCopied': 'Extension folder copied',
      'cookies.bridgeFilterLabel': 'Filter sites',
      'cookies.bridgeFilterPlaceholder': 'Filter by site name',
      'cookies.bridgeFilterEmpty': 'No matching site',
      'cookies.bridgePickAll': 'Select all',
      'cookies.bridgePickNone': 'Deselect all',
      'cookies.bridgePicked': '{hosts} site(s) selected ({count} cookie(s))',
      'cookies.bridgePickEmpty': 'Select at least one site first',
      'cookies.bridgeImport': 'Import selected',
      'cookies.bridgeRunning': 'Writing and verifying…',
      'cookies.bridgeImported': 'Imported {count} cookie(s) ({hosts} site(s))',
      'cookies.bridgeTruncated': 'Too many sites: only the first {count} are shown (sorted by count)',
      'cookies.bridgeCheckOk': '{host} OK',
      'cookies.bridgeCheckBad': '{host} failed: {detail}',
      'cookies.bridgeCheckTitle': 'Validity check',
      'cookies.fxTitle': 'Firefox (read directly)',
      'cookies.fxHint': 'Firefox keeps cookie values in plain text in cookies.sqlite (the key store is only for saved logins), so no extension is needed: the database is opened read-only, values never reach the log, and nothing is modified.',
      'cookies.fxScan': 'Scan Firefox profiles',
      'cookies.fxScanning': 'Scanning…',
      'cookies.fxNone': 'No Firefox profile found: Firefox may not be installed here, or it is a portable copy outside the standard folders',
      'cookies.fxReady': 'readable',
      'cookies.fxDefault': 'default',
      'cookies.fxUnreadable': 'unreadable: {detail}',
      'cookies.fxImport': 'Import',
      'cookies.fxImporting': 'Reading…',
      'cookies.fxImported': 'Imported {count} cookie(s) ({hosts} site(s))',
      'cookies.fxEmpty': 'No importable cookie in this profile',
      'cookies.fxDomainsLabel': 'Domains (comma-separated; empty = all)',
      'cookies.fxDomainsPlaceholder': 'bilibili.com, zhihu.com',
      'cookies.sessionCount': '{count} session',
      'cookies.selectAll': 'Select all',
      'cookies.selectNone': 'Clear selection',
      'cookies.selectedCount': '{count} selected',
      'cookies.totalCount': '{count} total',
      'cookies.refresh': 'Refresh',
      'cookies.deleteSelected': 'Delete {count} selected',
      'cookies.removedCount': 'Deleted {count}',
      'cookies.groupSummary': '{sites} site(s) · {count}',
      'cookies.sourceManual': 'manual',
      'cookies.sourceBrowser': 'browser',
      'cookies.edit': 'Edit',
      'cookies.editHint': 'Save when done; clearing the expiry makes it a session cookie',
      'cookies.saveEdit': 'Save changes',
      'cookies.cancelEdit': 'Cancel',
      'cookies.updated': 'Changes saved',
      'cookies.clearRows': 'Clear',
      'cookies.parsed': 'Parsed {count} cookie(s)',
      'cookies.addRow': 'Add a cookie',
      'cookies.removeRow': 'Remove this cookie',
      'cookies.rowName': 'Name',
      'cookies.rowValue': 'Value',
      'cookies.rowDomain': 'Domain',
      'cookies.rowPath': 'Path',
      'cookies.rowSend': 'Send',
      'cookies.sendHostOnly': 'This host only',
      'cookies.sendSubdomains': 'Include subdomains',
      'cookies.rowHttpOnly': 'HttpOnly (hidden from scripts)',
      'cookies.rowCreated': 'Created',
      'cookies.rowExpires': 'Expires',
      'cookies.more': 'More',
      'cookies.less': 'Less',
      'cookies.paste': 'Paste in bulk',
      'cookies.pastePlaceholder': 'name=value; name2=value2\nor one per line, or a DevTools table (tab separated), or a name/value/domain form, or JSON',
      'cookies.pasteHint': 'Click Parse to split it into rows and switch to "Fill in"; the last one wins for the same name and path.',
      'cookies.parse': 'Parse',
      'cookies.parsing': 'Parsing…',
      'cookies.save': 'Save',
      'cookies.saving': 'Saving…',
      'cookies.emptyRows': 'Nothing filled in yet — add a cookie, or parse a paste in the "Paste in bulk" tab.',
      'cookies.incomplete': '{count} row(s) without a name or value were skipped',
      'cookies.needDomain': 'Fill in the domain (which site the cookie belongs to)',
      'cookies.saved': 'Saved {count} cookie(s) for {hosts} site(s)',
      'cookies.removed': 'Deleted',
      'cookies.busy': 'Working…',
      'cookies.count': '{count}',
      'cookies.warn': 'Parser note: {message}',
      'cookies.needUrl': 'Fill in the URL above, or type the domain in the dialog',
      'error.cookies': 'Cookie operation failed: {message}',

      'settings.agentOffHint': 'Off: panel controls apply',
      'settings.invalid': 'Enter a value between 1 KB and 10 GB',
      'settings.minThread': 'Single-connection threshold',
      'settings.minThreadHint': 'Applies to agent tasks only: below this size they use one connection',
      'settings.minThreadInvalid': 'Enter a value between 0 and 10 GB',
      'settings.unit': 'Unit',
      'settings.minThreadEnabled': 'Enable single-connection threshold',
      'settings.autoThreads': 'Automatic thread count',
      'settings.autoThreadsHint': 'Picks 4/6/8 connections by size and climbs while every connection stays rate-limited (up to 8); an explicit threads value still wins',
      'settings.autoThreadsOffHint': 'Off: always use the panel thread count',
      'settings.fingerprintResume': 'Resume fingerprint check',
      'settings.fingerprintResumeHint': 'Checks ETag/Last-Modified before resuming and at the end; chunk requests carry If-Range, and a changed remote file restarts the download',
      'settings.fingerprintResumeOffHint': 'Off: only the file size is compared, so a changed remote file can mix versions',
      'settings.stallWatchdog': 'Stall watchdog',
      'settings.stallWatchdogHint': 'When a connection is half-dead but still trickling a few bytes per second, the watchdog judges the window throughput, swaps in a fresh connection, and after two failed attempts marks the task "remote too slow" instead of failing it',
      'settings.stallWatchdogOffHint': 'Off: only the 30s body idle timeout remains, so a trickling connection stays stuck',
      'settings.agentAutonomy': 'Agent autonomy',
      'settings.agentAutonomyHint': 'Threshold settings are masked but still govern agent tasks; manual panel downloads are unrestricted',
      'settings.title': 'Settings',
      'settings.summary': '{connections} connections · {rate} · silent {threshold} · {doh}',
      'settings.rateValue': '{kb} KB/s',
      'settings.unlimited': 'unlimited',
      'settings.silentOff': 'silent off',
      'settings.dohOn': 'DoH on',
      'settings.dohOff': 'DoH off',
      'settings.group.connection': 'Connections & bandwidth',
      'settings.group.download': 'Download & resume',
      'settings.group.agent': 'Agent & thresholds',
      'settings.group.network': 'Network & sites',
      'badge.unfinished': '{count} unfinished downloads',
      'dock.open': 'Open panel',
      'dock.tasks': '{count} downloads',
      'dock.rest': '{count} more downloads',
      'dock.hide': 'Hide progress',
      'dock.show': 'Show progress',
      'error.request': 'Host download service unreachable: {message}',
      'error.add': 'Could not create the download: {message}',
      'error.control': 'Action failed: {message}',
      'directory': 'Saving to {directory}',
    }

    const CSS = `
.mtd-page { height: 100%; min-height: 0; display: flex; flex-direction: column; background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); font-size: 13px; overflow: hidden; }
.mtd-scroll { flex: 1 1 auto; min-height: 0; overflow-y: auto; scrollbar-gutter: stable; }
.mtd-content { box-sizing: border-box; width: 100%; max-width: 980px; margin: 0 auto; padding: 0 clamp(24px, 4vw, 48px) 48px; }
.mtd-head { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 12px; padding: 28px 0 18px; }
.mtd-title { margin: 0; font-size: 20px; font-weight: 500; line-height: 28px; }
.mtd-sub { color: var(--dsw-alias-label-secondary); font-size: 12px; min-width: 0; }
.mtd-dir { margin-left: auto; color: var(--dsw-alias-label-secondary); font-size: 11.5px; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mtd-card { box-sizing: border-box; background: var(--dsw-alias-bg-layer-1); border: 1px solid var(--dsw-alias-border-l2); border-radius: 10px; padding: 14px 16px; }
.mtd-form { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.mtd-input { box-sizing: border-box; min-width: 0; font: inherit; color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-layer-2); border: 1px solid var(--dsw-alias-border-l2); border-radius: 6px; padding: 7px 10px; outline: none; transition: border-color .15s ease; }
.mtd-input:focus { border-color: var(--dsw-alias-brand-primary); }
.mtd-input:disabled { opacity: .6; cursor: not-allowed; }
.mtd-switch-row { display: inline-flex; align-items: center; gap: 6px; }
.mtd-toggle { position: relative; flex: none; width: 28px; height: 16px; padding: 0; border: 1px solid var(--dsw-alias-border-l2); border-radius: 999px; background: var(--dsw-alias-bg-layer-2); cursor: pointer; transition: background-color .15s ease, border-color .15s ease, opacity .15s ease; }
.mtd-toggle::after { content: ''; position: absolute; top: 1px; left: 1px; width: 12px; height: 12px; border-radius: 50%; background: var(--dsw-alias-label-secondary); transition: transform .15s ease, background-color .15s ease; }
.mtd-toggle.on { background: var(--dsw-alias-brand-primary); border-color: var(--dsw-alias-brand-primary); }
.mtd-toggle.on::after { transform: translateX(12px); background: var(--dsw-alias-label-primary-foreground, #fff); }
.mtd-toggle:disabled { cursor: not-allowed; opacity: .45; }
.mtd-toggle:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }
.mtd-input::placeholder { color: var(--dsw-alias-label-secondary); opacity: .8; }
.mtd-grow { flex: 1 1 280px; }
.mtd-dirinput { flex: 1 1 170px; }
.mtd-select { flex: 0 0 auto; cursor: pointer; }
.mtd-btn { box-sizing: border-box; font: inherit; font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-layer-2); border: 1px solid var(--dsw-alias-border-l2); border-radius: 6px; padding: 5px 14px; cursor: pointer; white-space: nowrap; transition: border-color .15s ease, background-color .15s ease, color .15s ease; }
.mtd-btn:hover:enabled { border-color: var(--dsw-alias-label-secondary); }
.mtd-btn:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
.mtd-btn:disabled { opacity: .5; cursor: default; }
.mtd-primary { background: var(--dsw-alias-button-primary-fill, var(--dsw-alias-brand-primary)); color: var(--dsw-alias-label-primary-foreground, #fff); border-color: transparent; padding: 6px 18px; }
.mtd-danger:hover:enabled { color: var(--dsw-alias-state-error-primary); border-color: var(--dsw-alias-state-error-primary); }
.mtd-settings { padding: 0; margin: 0 0 14px; color: var(--dsw-alias-label-secondary); font-size: 12px; overflow: hidden; }
.mtd-settings-head { display: flex; align-items: center; gap: 8px; padding: 11px 16px; cursor: pointer; list-style: none; }
.mtd-settings-head::-webkit-details-marker { display: none; }
.mtd-settings[open] > .mtd-settings-head { border-bottom: 1px solid var(--dsw-alias-border-l1); }
.mtd-settings-head:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: -2px; }
.mtd-settings-chevron { display: inline-flex; flex: none; color: var(--dsw-alias-label-secondary); transition: transform .15s ease; }
.mtd-settings[open] .mtd-settings-chevron { transform: rotate(90deg); }
.mtd-settings-title { flex: none; font-size: 13px; font-weight: 600; color: var(--dsw-alias-label-primary); }
.mtd-settings-summary { margin-left: auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 11px; font-variant-numeric: tabular-nums; }
.mtd-settings-body { display: flex; flex-direction: column; gap: 16px; padding: 14px 16px 16px; }
.mtd-setting-group { display: flex; flex-direction: column; gap: 7px; }
.mtd-setting-group + .mtd-setting-group { border-top: 1px solid var(--dsw-alias-border-l1); padding-top: 14px; }
.mtd-setting-group-title { margin: 0 0 2px; font-size: 11.5px; font-weight: 600; letter-spacing: .02em; color: var(--dsw-alias-label-secondary); }
.mtd-setting-row { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 8px; }
.mtd-setting-hint { flex: 1 1 100%; min-width: 0; opacity: .8; font-size: 11px; }
.mtd-unit { flex: none; padding: 4px 6px; }
.mtd-threshold { width: 76px; flex: none; padding: 4px 8px; }
.mtd-setting-unit { flex: none; }
.mtd-stats { display: flex; flex-wrap: wrap; gap: 8px 22px; color: var(--dsw-alias-label-secondary); font-size: 12px; margin: 14px 2px 12px; }
.mtd-stats b { color: var(--dsw-alias-label-primary); font-weight: 600; font-variant-numeric: tabular-nums; }
.mtd-banner { margin-bottom: 12px; border: 1px solid var(--dsw-alias-state-error-primary); color: var(--dsw-alias-state-error-primary); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 8%, transparent); border-radius: 8px; padding: 8px 12px; font-size: 12px; overflow-wrap: anywhere; }
.mtd-list { display: flex; flex-direction: column; gap: 10px; }
.mtd-task { margin-bottom: 0; }
.mtd-task-head { display: flex; align-items: center; gap: 10px; min-width: 0; }
.mtd-task-name { flex: 1 1 auto; min-width: 0; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mtd-chip { flex: none; border: 1px solid var(--dsw-alias-border-l2); border-radius: 999px; padding: 0 9px; font-size: 11px; line-height: 18px; color: var(--dsw-alias-label-secondary); }
.mtd-chip.downloading, .mtd-chip.probing { color: var(--dsw-alias-brand-primary); border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 45%, transparent); }
.mtd-chip.completed { color: var(--dsw-alias-state-success-primary); border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 45%, transparent); }
.mtd-chip.failed { color: var(--dsw-alias-state-error-primary); border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 45%, transparent); }
.mtd-chip.paused { color: var(--dsw-alias-state-warn-primary); border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 45%, transparent); }
.mtd-pct { flex: none; color: var(--dsw-alias-label-secondary); font-size: 11.5px; font-variant-numeric: tabular-nums; }
.mtd-bar { height: 6px; margin: 10px 0 8px; border-radius: 999px; background: color-mix(in srgb, var(--dsw-alias-label-secondary) 18%, transparent); overflow: hidden; }
.mtd-fill { height: 100%; border-radius: inherit; background: var(--dsw-alias-brand-primary); transition: width .3s ease; }
.mtd-fill.completed { background: var(--dsw-alias-state-success-primary); }
.mtd-fill.failed { background: var(--dsw-alias-state-error-primary); }
.mtd-fill.paused { background: var(--dsw-alias-state-warn-primary); }
.mtd-meta { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 14px; color: var(--dsw-alias-label-secondary); font-size: 11.5px; font-variant-numeric: tabular-nums; }
.mtd-url { flex: 1 1 100%; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--dsw-alias-label-secondary); font-size: 11px; font-family: var(--ds-font-family-code, ui-monospace, SFMono-Regular, Menlo, monospace); }
.mtd-actions { display: flex; gap: 6px; margin-left: auto; flex-wrap: wrap; }
.mtd-task-error { margin-top: 8px; color: var(--dsw-alias-state-error-primary); font-size: 11.5px; overflow-wrap: anywhere; }
.mtd-task-note { margin-top: 8px; opacity: .75; font-size: 11.5px; overflow-wrap: anywhere; }
.mtd-sites { margin: 0 0 12px; padding: 10px 12px; display: flex; flex-direction: column; gap: 6px; }
.mtd-sites-title { font-size: 12px; color: var(--dsw-alias-label-secondary); }
.mtd-site-row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; font-size: 12px; font-variant-numeric: tabular-nums; }
.mtd-site-key { font-weight: 600; overflow-wrap: anywhere; }
.mtd-site-note { opacity: .7; font-size: 11.5px; }
.mtd-modal { position: fixed; inset: 0; z-index: 60; display: flex; align-items: center; justify-content: center; padding: 24px; background: color-mix(in srgb, #000 35%, transparent); }
.mtd-modal-card { display: flex; flex-direction: column; width: min(560px, 100%); max-height: min(70vh, 600px); overflow: hidden; background: var(--dsw-alias-bg-overlay); border: 1px solid var(--dsw-alias-border-l2); border-radius: 12px; box-shadow: 0 18px 50px rgba(0, 0, 0, .25); }
.mtd-modal-head { display: flex; align-items: center; gap: 10px; padding: 12px 14px; border-bottom: 1px solid var(--dsw-alias-border-l1); }
.mtd-modal-title { flex: 1 1 auto; min-width: 0; font-size: 13px; font-weight: 600; }
.mtd-crumbs { display: flex; gap: 2px; padding: 8px 10px; overflow-x: auto; border-bottom: 1px solid var(--dsw-alias-border-l1); }
.mtd-crumb { flex: none; max-width: 160px; padding: 2px 6px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; border: 0; border-radius: 4px; background: none; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 11px; cursor: pointer; }
.mtd-crumb:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }
.mtd-modal-body { flex: 1 1 auto; min-height: 180px; max-height: 360px; padding: 6px; overflow-y: auto; }
.mtd-dirbtn { display: block; width: 100%; padding: 7px 10px; border: 0; border-radius: 6px; background: none; color: var(--dsw-alias-label-primary); font: inherit; font-size: 12px; text-align: left; cursor: pointer; }
.mtd-dirbtn:hover { background: var(--dsw-alias-interactive-bg-hover); }
.mtd-dirbtn.hidden { opacity: .6; }
.mtd-modal-note { padding: 16px; color: var(--dsw-alias-label-secondary); font-size: 12px; text-align: center; }
.mtd-modal-error { padding: 12px; color: var(--dsw-alias-state-error-primary); font-size: 12px; }
.mtd-modal-foot { display: flex; align-items: center; gap: 8px; padding: 10px 12px; border-top: 1px solid var(--dsw-alias-border-l1); }
.mtd-modal-path { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--dsw-alias-label-secondary); font-family: var(--ds-font-family-code, ui-monospace, SFMono-Regular, Menlo, monospace); font-size: 11px; }
.mtd-advanced { padding: 0; }
.mtd-advanced-head { display: flex; align-items: center; gap: 8px; padding: 11px 17px; color: var(--dsw-alias-label-secondary); font-size: 12px; cursor: pointer; list-style: none; }
.mtd-advanced-head::-webkit-details-marker { display: none; }
.mtd-advanced-head:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: -2px; }
.mtd-advanced[open] > .mtd-advanced-head { border-bottom: 1px solid var(--dsw-alias-border-l1); }
.mtd-advanced-chevron { display: inline-flex; flex: none; transition: transform .15s ease; }
.mtd-advanced[open] .mtd-advanced-chevron { transform: rotate(90deg); }
.mtd-advanced-title { flex: none; color: var(--dsw-alias-label-primary); font-weight: 600; }
.mtd-advanced-state { margin-left: auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 11px; }
.mtd-advanced-body { display: flex; flex-direction: column; gap: 16px; padding: 14px 17px 16px; }
.mtd-field { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.mtd-field-head { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 8px; min-height: 20px; }
.mtd-field-label { flex: none; font-size: 11.5px; font-weight: 600; color: var(--dsw-alias-label-primary); }
.mtd-field-meta { flex: none; font-size: 11px; color: var(--dsw-alias-label-secondary); font-variant-numeric: tabular-nums; }
.mtd-field-meta.mtd-warn, .mtd-field-hint.mtd-warn { color: var(--dsw-alias-state-error-primary); }
.mtd-hint.mtd-warn { color: var(--dsw-alias-state-error-primary); }
.mtd-field-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-left: auto; }
.mtd-field-hint { margin: 0; font-size: 11px; line-height: 16px; color: var(--dsw-alias-label-secondary); }
.mtd-advanced-text { box-sizing: border-box; width: 100%; min-height: 68px; padding: 8px 10px; resize: vertical; font-family: var(--ds-font-family-code, ui-monospace, monospace); font-size: 11.5px; line-height: 18px; }
.mtd-setting-label { flex: none; min-width: 96px; font-size: 12px; color: var(--dsw-alias-label-primary); }
.mtd-empty { text-align: center; padding: 40px 0 48px; }
.mtd-empty-title { font-size: 13px; font-weight: 600; margin-bottom: 6px; }
.mtd-empty-hint { color: var(--dsw-alias-label-secondary); font-size: 12px; }
.mtd-icon { display: inline-flex; align-items: center; justify-content: center; }
/* 让侧边栏的面板行成为定位容器，徽标才能贴到这一行的最右侧。 */
button:has(> span > .mtd-icon) { position: relative; }
.mtd-badge { position: absolute; z-index: 2; top: 50%; right: 10px; transform: translateY(-50%); box-sizing: border-box; min-width: 16px; height: 16px; padding: 0 4px; border-radius: 999px; background: var(--dsw-alias-brand-primary); color: var(--dsw-alias-label-primary-foreground, #fff); font-size: 10px; font-weight: 600; line-height: 16px; text-align: center; font-variant-numeric: tabular-nums; pointer-events: none; box-shadow: 0 0 0 1.5px var(--dsw-alias-bg-layer-1); }
.mtd-icon-corner { position: relative; }
.mtd-badge-corner { top: -5px; right: -7px; transform: none; }
.mtd-dock { display: flex; align-items: center; gap: 8px; box-sizing: border-box; width: calc(100% - var(--dsh-composer-side-clearance, 16px) - var(--dsh-composer-side-clearance, 16px)); max-width: var(--dsh-composer-card-max-width, 952px); margin: 0 auto; padding: 7px 10px; font: inherit; color: inherit; text-align: left; cursor: pointer; background: var(--dsw-alias-bg-layer-2); border: 1px solid var(--dsw-alias-border-l2); border-radius: 8px; }
.mtd-dock:hover { border-color: var(--dsw-alias-label-secondary); }
.mtd-dock-main { display: flex; flex-direction: column; gap: 5px; flex: 1 1 auto; width: auto; min-width: 0; margin: 0; padding: 0; border: 0; background: none; color: inherit; font: inherit; text-align: left; cursor: pointer; }
.mtd-dock-main:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; border-radius: 6px; }
.mtd-dock-hide { flex: none; display: flex; align-items: center; justify-content: center; width: 28px; height: 28px; padding: 0; border: 1px solid var(--dsw-alias-border-l2); border-radius: 6px; background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-secondary); cursor: pointer; transition: border-color .15s ease, background-color .15s ease, color .15s ease; }
.mtd-chevron { display: block; }
.mtd-dock-restore { display: flex; align-items: center; justify-content: center; gap: 7px; box-sizing: border-box; width: max-content; max-width: 100%; height: 22px; margin: 0 auto; padding: 0 12px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 999px; background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-secondary); font: inherit; font-size: 11px; line-height: 1; cursor: pointer; }
.mtd-dock-restore:hover { border-color: var(--dsw-alias-label-secondary); color: var(--dsw-alias-label-primary); }
.mtd-dock-restore:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
.mtd-dock-hide:hover { border-color: var(--dsw-alias-label-secondary); background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }
.mtd-dock-hide:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
.mtd-dock-row { display: flex; align-items: center; gap: 8px; min-width: 0; }
.mtd-dock-name { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12px; }
.mtd-dock-meta { flex: none; color: var(--dsw-alias-label-secondary); font-size: 11px; font-variant-numeric: tabular-nums; white-space: nowrap; }
.mtd-dock-bar { display: flex; align-items: stretch; gap: 3px; height: 5px; }
.mtd-dock-seg { display: block; min-width: 3px; height: 100%; border-radius: 2px; background: color-mix(in srgb, var(--dsw-alias-label-secondary) 22%, transparent); box-shadow: inset 0 0 0 .5px color-mix(in srgb, var(--dsw-alias-label-secondary) 35%, transparent); overflow: hidden; }
.mtd-dock-seg-fill { display: block; height: 100%; border-radius: inherit; background: var(--dsw-alias-brand-primary); transition: width .3s ease; }
@media (prefers-reduced-motion: reduce) { .mtd-dock-seg-fill { transition: none; } }
.mtd-checksum-row { display: flex; gap: 8px; align-items: center; }
.mtd-checksum-select { flex: 0 0 104px; width: 104px; cursor: pointer; }
.mtd-checksum-value { flex: 1 1 auto; min-width: 0; }
.mtd-chart-waiting { color: var(--dsw-alias-label-secondary); font-size: 11px; }
.mtd-chart { margin-top: 10px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-2); border-radius: 8px; padding: 8px 10px 6px; }
.mtd-chart-head { display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 12px; margin-bottom: 4px; }
.mtd-chart-title { font-size: 11.5px; font-weight: 600; }
.mtd-chart-meta, .mtd-chart-eta { color: var(--dsw-alias-label-secondary); font-size: 11px; font-variant-numeric: tabular-nums; }
.mtd-chart-eta { margin-left: auto; }
.mtd-chart-plot { position: relative; height: 88px; padding-left: 64px; }
.mtd-chart-speed-label { position: absolute; left: 0; width: 58px; text-align: right; transform: translateY(-50%); color: var(--dsw-alias-label-secondary); font-size: 9px; line-height: 12px; font-variant-numeric: tabular-nums; pointer-events: none; }

.mtd-chart-svg { display: block; width: 100%; height: 100%; }
.mtd-chart-grid { stroke: var(--dsw-alias-label-secondary); stroke-width: 1; stroke-dasharray: 4 4; opacity: .55; vector-effect: non-scaling-stroke; }
.mtd-chart-area { fill: color-mix(in srgb, var(--dsw-alias-brand-primary) 16%, transparent); stroke: none; }
.mtd-chart-line { fill: none; stroke: var(--dsw-alias-brand-primary); stroke-width: 2; stroke-linejoin: round; stroke-linecap: round; vector-effect: non-scaling-stroke; transition: stroke .2s ease; }
.mtd-chart-line.paused { stroke: var(--dsw-alias-state-warn-primary); }
.mtd-chart-line.completed { stroke: var(--dsw-alias-state-success-primary); }
.mtd-chart-area.paused { fill: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 14%, transparent); }
.mtd-chart-area.completed { fill: color-mix(in srgb, var(--dsw-alias-state-success-primary) 14%, transparent); }
.mtd-chart-dot { position: absolute; width: 7px; height: 7px; margin: -3.5px 0 0 -3.5px; border-radius: 50%; background: var(--dsw-alias-brand-primary); box-shadow: 0 0 0 0 color-mix(in srgb, var(--dsw-alias-brand-primary) 45%, transparent); animation: mtd-pulse 1.8s ease-out infinite; }
@keyframes mtd-pulse { 0% { box-shadow: 0 0 0 0 color-mix(in srgb, var(--dsw-alias-brand-primary) 40%, transparent); } 70% { box-shadow: 0 0 0 6px transparent; } 100% { box-shadow: 0 0 0 0 transparent; } }
@media (prefers-reduced-motion: reduce) { .mtd-chart-dot { animation: none; } .mtd-fill { transition: none; } }
@media (max-width: 560px) { .mtd-dir { margin-left: 0; } .mtd-actions { margin-left: 0; } }

/* v1.7 统一风格：同一套间距/圆角/字号，主页面按「标题 → 新建下载 → 设置 → 工具栏 → 任务」分层。 */
.mtd-content { padding: 0 clamp(20px, 3.6vw, 40px) 40px; }
.mtd-head { padding: 22px 0 14px; gap: 2px 10px; align-items: center; }
.mtd-title { font-size: 19px; line-height: 26px; }
.mtd-sub { font-size: 11.5px; }
.mtd-dir { font-size: 11px; }
.mtd-card { border-radius: 12px; padding: 15px 17px; }
.mtd-card-head { display: flex; align-items: center; gap: 8px; margin-bottom: 10px; }
.mtd-card-actions { display: flex; align-items: center; gap: 8px; margin-left: auto; min-width: 0; }
.mtd-card-actions .mtd-cookie-state { max-width: min(360px, 42vw); }
.mtd-card-title { margin: 0; font-size: 12.5px; font-weight: 600; letter-spacing: .01em; }
.mtd-new { display: flex; flex-direction: column; gap: 10px; margin-bottom: 12px; }
.mtd-hint { margin: 0; color: var(--dsw-alias-label-secondary); font-size: 11.5px; line-height: 17px; }
.mtd-new .mtd-advanced { margin: 0 -17px -15px; border-top: 1px solid var(--dsw-alias-border-l1); }
.mtd-cookie-state { font-size: 11px; color: var(--dsw-alias-label-secondary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 100%; }
.mtd-btn-accent { border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 45%, transparent); color: var(--dsw-alias-brand-primary); }
.mtd-btn-accent:hover:enabled { border-color: var(--dsw-alias-brand-primary); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 8%, transparent); }
.mtd-cookie-source { font-size: 11px; color: var(--dsw-alias-label-secondary); border: 1px solid var(--dsw-alias-border-l1); border-radius: 999px; padding: 0 8px; line-height: 18px; }
.mtd-cookie-source.ok { color: var(--dsw-alias-state-success-primary); border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 40%, transparent); }
.mtd-cookie-state.mtd-ok { color: var(--dsw-alias-state-success-primary); }
/* Cookie 管理面板：页签（已保存 / 从浏览器导入 / 手动填写 / 批量粘贴）+ 按域分组的清单 + 单条编辑。 */
.mtd-cookie-card { width: min(940px, 100%); max-height: min(86vh, 780px); display: flex; flex-direction: column; }
.mtd-cookie-card .mtd-modal-body { max-height: min(62vh, 560px); overflow: auto; }
.mtd-cookie-card .mtd-modal-note { text-align: left; padding: 4px 2px 10px; }
.mtd-cookie-tabs { display: flex; gap: 2px; padding: 0 14px; border-bottom: 1px solid var(--dsw-alias-border-l1); flex-shrink: 0; }
.mtd-cookie-tab { border: 0; background: none; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 30px; padding: 0 10px; border-bottom: 2px solid transparent; cursor: pointer; white-space: nowrap; }
.mtd-cookie-tab:hover { color: var(--dsw-alias-label-primary); }
.mtd-cookie-tab.on { color: var(--dsw-alias-brand-primary); border-bottom-color: var(--dsw-alias-brand-primary); font-weight: 600; }
.mtd-cookie-ok { font-size: 11.5px; color: var(--dsw-alias-state-success-primary); }
.mtd-cookie-manage, .mtd-cookie-form, .mtd-cookie-paste, .mtd-cookie-browser { display: flex; flex-direction: column; gap: 8px; }
.mtd-cookie-toolbar { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; padding: 2px 0 4px; }
.mtd-cookie-steps { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; padding: 0; }
.mtd-cookie-steps .mtd-modal-note { flex: 1 1 220px; padding: 0; margin: 0; text-align: left; }
.mtd-cookie-toolbar-gap { flex: 1 1 auto; }
.mtd-cookie-group { border: 1px solid var(--dsw-alias-border-l1); border-radius: 10px; overflow: hidden; }
.mtd-cookie-group-head { display: flex; align-items: center; gap: 8px; padding: 6px 10px; background: var(--dsw-alias-bg-layer-2); border-bottom: 1px solid var(--dsw-alias-border-l1); }
.mtd-cookie-group-toggle { display: inline-flex; align-items: center; gap: 6px; border: 0; background: none; color: var(--dsw-alias-label-primary); font-size: 12px; cursor: pointer; padding: 2px 0; text-align: left; }
.mtd-cookie-caret { color: var(--dsw-alias-label-secondary); font-size: 10px; line-height: 1; }
.mtd-cookie-group-host { font-family: var(--ds-font-family-code, ui-monospace, monospace); font-weight: 600; font-size: 12px; }
.mtd-cookie-site { display: flex; flex-direction: column; gap: 6px; padding: 8px 10px; border-top: 1px solid var(--dsw-alias-border-l1); }
.mtd-cookie-site.sub { padding-left: 22px; box-shadow: inset 2px 0 0 var(--dsw-alias-border-l2); }
.mtd-cookie-site-head { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.mtd-cookie-host-sub { color: var(--dsw-alias-label-primary); font-weight: 600; }
.mtd-cookie-host-parent { color: var(--dsw-alias-label-secondary); }
.mtd-cookie-divider { margin: 4px 0 0; padding-top: 8px; border-top: 1px dashed var(--dsw-alias-border-l1); }
.mtd-cookie-address { flex: 0 1 240px; height: 26px; padding: 0 8px; font-size: 12px; }
.mtd-cookie-rows-head { display: flex; align-items: center; flex-wrap: wrap; justify-content: space-between; gap: 8px; }
.mtd-cookie-bridge { display: flex; flex-direction: column; gap: 8px; padding: 10px 12px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 10px; background: var(--dsw-alias-bg-layer-2); }
.mtd-cookie-bridge-state { font-size: 11px; color: var(--dsw-alias-text-secondary, #888); }
.mtd-cookie-bridge-state.ok { color: var(--dsw-alias-state-success-primary, #1a7f37); }
.mtd-cookie-index { display: flex; flex-direction: column; max-height: 240px; overflow: auto; border: 1px solid var(--dsw-alias-border-l1); border-radius: 8px; }
.mtd-cookie-checks { display: flex; flex-direction: column; gap: 4px; }
.mtd-cookie-check-row { font-size: 12px; color: var(--dsw-alias-state-error-primary, #c0392b); }
.mtd-cookie-check-row.ok { color: var(--dsw-alias-state-success-primary, #1a7f37); }
.mtd-cookie-locked { color: var(--dsw-alias-state-warn-primary, #d08a00); font-size: 11px; white-space: nowrap; }
.mtd-cookie-local { display: flex; flex-direction: column; gap: 6px; }
.mtd-cookie-local-row { display: flex; align-items: center; gap: 8px; padding: 6px 9px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 8px; background: var(--dsw-alias-bg-layer-2); flex-wrap: wrap; }
.mtd-cookie-local-row.locked { border-color: var(--dsw-alias-state-warn-primary, #d08a00); }
.mtd-cookie-rows { display: flex; flex-direction: column; gap: 6px; }
.mtd-cookie-line { display: flex; align-items: center; gap: 8px; padding: 3px 6px 3px 3px; border-left: 3px solid transparent; border-radius: 6px; font-size: 11.5px; min-width: 0; }
.mtd-cookie-line.expired { border-left-color: var(--dsw-alias-state-danger-primary, #d33); }
.mtd-cookie-line.valid { border-left-color: var(--dsw-alias-state-success-primary); }
.mtd-cookie-line:hover { background: var(--dsw-alias-interactive-bg-hover); }
.mtd-cookie-line.expired .mtd-cookie-name { color: var(--dsw-alias-state-danger-primary, #d33); }
.mtd-cookie-name { font-family: var(--ds-font-family-code, ui-monospace, monospace); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 32%; }
.mtd-cookie-path { color: var(--dsw-alias-label-secondary); font-family: var(--ds-font-family-code, ui-monospace, monospace); font-size: 11px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 18%; }
.mtd-cookie-expiry { color: var(--dsw-alias-label-secondary); font-variant-numeric: tabular-nums; white-space: nowrap; }
.mtd-cookie-status { font-size: 11px; color: var(--dsw-alias-label-secondary); white-space: nowrap; }
.mtd-cookie-status.expired { color: var(--dsw-alias-state-danger-primary, #d33); }
.mtd-cookie-status.valid { color: var(--dsw-alias-state-success-primary); }
.mtd-cookie-flag { font-size: 9.5px; line-height: 14px; padding: 0 4px; border-radius: 4px; border: 1px solid var(--dsw-alias-border-l2); color: var(--dsw-alias-label-secondary); }
.mtd-cookie-row { display: flex; flex-direction: column; gap: 6px; padding: 9px 10px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 8px; background: var(--dsw-alias-bg-layer-2); }
.mtd-cookie-row.editing { border-color: var(--dsw-alias-brand-primary); }
.mtd-cookie-row-main { display: grid; grid-template-columns: minmax(90px, 1fr) minmax(140px, 2fr) minmax(110px, 1fr); gap: 8px; }
.mtd-cookie-row-extra { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 8px; align-items: end; }
.mtd-cookie-cell { display: flex; flex-direction: column; gap: 3px; min-width: 0; font-size: 11px; color: var(--dsw-alias-label-secondary); }
.mtd-cookie-cell .mtd-input { height: 26px; padding: 0 8px; font-size: 12px; }
.mtd-cookie-row-tools { display: flex; align-items: center; gap: 6px; justify-content: flex-end; }
.mtd-cookie-row-foot { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.mtd-cookie-check { display: inline-flex; align-items: center; gap: 6px; font-size: 11.5px; color: var(--dsw-alias-label-secondary); }
.mtd-cookie-paste-tools { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-top: 6px; }
@media (max-width: 640px) { .mtd-cookie-row-main { grid-template-columns: 1fr; } .mtd-cookie-name { max-width: 40%; } }
.mtd-btn-sm { font-size: 11.5px; line-height: 16px; padding: 3px 10px; }
.mtd-toolbar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 16px; margin: 16px 2px 12px; }
.mtd-toolbar .mtd-stats { margin: 0; gap: 6px 16px; }
.mtd-seg { display: inline-flex; align-items: center; gap: 2px; margin-left: auto; padding: 2px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 8px; background: var(--dsw-alias-bg-layer-2); }
.mtd-seg-label { padding: 0 8px; font-size: 11px; color: var(--dsw-alias-label-secondary); }
.mtd-seg-btn { border: 0; border-radius: 6px; padding: 3px 10px; background: none; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 11.5px; line-height: 18px; cursor: pointer; white-space: nowrap; transition: background-color .15s ease, color .15s ease; }
.mtd-seg-btn:hover { color: var(--dsw-alias-label-primary); }
.mtd-seg-btn.on { background: var(--dsw-alias-brand-primary); color: var(--dsw-alias-label-primary-foreground, #fff); }
.mtd-seg-btn:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
.mtd-list { gap: 8px; }
.mtd-task { padding: 13px 15px; }
.mtd-task-basic .mtd-bar { margin: 8px 0 0; }
.mtd-actions-inline { margin-left: auto; gap: 4px; }
.mtd-task .mtd-url { margin-top: 8px; }
.mtd-sites { margin-bottom: 10px; }
.mtd-empty { padding: 36px 16px 40px; }
@media (max-width: 640px) {
  .mtd-seg { margin-left: 0; }
  .mtd-toolbar .mtd-stats { width: 100%; }
}
`

    function formatBytes(value) {
      const bytes = Number(value)
      if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
      const units = ['B', 'KB', 'MB', 'GB', 'TB']
      let index = 0
      let size = bytes
      while (size >= 1024 && index < units.length - 1) {
        size /= 1024
        index += 1
      }
      return `${size >= 100 || index === 0 ? Math.round(size) : size.toFixed(1)} ${units[index]}`
    }

    function formatSpeed(value) {
      return `${formatBytes(value)}/s`
    }

    /** 以指定单位格式化，规则与 formatBytes 一致。 */
    function formatBytesIn(bytes, unitIndex) {
      const units = ['B', 'KB', 'MB', 'GB', 'TB']
      const size = Number(bytes) / 1024 ** unitIndex
      if (!Number.isFinite(size) || size < 0) return `0 ${units[unitIndex]}`
      return `${size >= 100 || unitIndex === 0 ? Math.round(size) : size.toFixed(1)} ${units[unitIndex]}`
    }

    function unitIndexFor(bytes) {
      let index = 0
      let size = Number(bytes)
      while (size >= 1024 && index < 4) {
        size /= 1024
        index += 1
      }
      return index
    }

    /** 已下载 / 总大小：按总大小选定单位，两边统一。 */
    function formatBytePair(received, total) {
      if (!(total > 0)) return formatBytes(received)
      const index = unitIndexFor(total)
      return `${formatBytesIn(received, index)} / ${formatBytesIn(total, index)}`
    }

    /** 秒数 → 紧凑的 m:ss / h:mm:ss。 */
    function formatEta(seconds) {
      const total = Math.max(0, Math.round(seconds))
      if (total < 60) return `${total}s`
      const hours = Math.floor(total / 3600)
      const minutes = Math.floor((total % 3600) / 60)
      const rest = total % 60
      if (hours > 0) return `${hours}:${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`
      return `${minutes}:${String(rest).padStart(2, '0')}`
    }

    function ProgressChart({ task, t }) {
      const history = task.history
      const points = Array.isArray(history) && history.length > 0 ? history : [{ t: 0, p: 0, s: 0 }]
      const last = points[points.length - 1]
      const span = Math.max(1, last.t)
      const width = 600
      const height = 120
      const inset = 4
      const peak = Math.max(1, ...points.map((point) => Math.max(0, Number(point.s) || 0)))
      const unit = peak >= 1024 * 1024 ? 1024 * 1024 : 1024
      const value = peak / unit
      const steps = unit === 1024 * 1024
        ? [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000]
        : [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000]
      const stepValue = steps.find((candidate) => value / candidate <= 5) ?? 1000
      const step = stepValue * unit
      const maxTick = Math.ceil(peak / step) * step
      const y = (speed) => height - inset - Math.max(0, Math.min(1, speed / maxTick)) * (height - inset * 2)
      const x = (seconds) => (Math.max(0, Math.min(span, seconds)) / span) * width
      const ticks = []
      for (let value = 0; value <= maxTick + step / 2; value += step) ticks.push(value)
      const line = points.map((point, index) => `${index === 0 ? 'M' : 'L'}${x(point.t).toFixed(1)} ${y(Math.max(0, Number(point.s) || 0)).toFixed(1)}`).join(' ')
      const area = `${line} L${width} ${height} L0 ${height} Z`

      const remaining = task.totalBytes - task.receivedBytes
      const eta = task.status === 'downloading' && task.speed > 0 && remaining > 0 ? remaining / task.speed : 0
      const average = task.status === 'completed' && task.startedAt > 0 && task.finishedAt > task.startedAt
        ? task.totalBytes / ((task.finishedAt - task.startedAt) / 1000)
        : last.t > 0 ? task.receivedBytes / last.t : 0

      return h(
        'div',
        { className: 'mtd-chart' },
        h(
          'div',
          { className: 'mtd-chart-head' },
          h('span', { className: 'mtd-chart-title' }, t('chart.title')),
          h('span', { className: 'mtd-chart-meta' }, fill(t('chart.window'), { seconds: span })),
          average > 0 ? h('span', { className: 'mtd-chart-meta' }, fill(t('chart.average'), { speed: formatSpeed(average) })) : null,
          eta > 0 ? h('span', { className: 'mtd-chart-eta' }, fill(t('chart.eta'), { eta: formatEta(eta) })) : null,
        ),
        h(
          'div',
          { className: 'mtd-chart-plot' },
          h(
            'svg',
            {
              className: 'mtd-chart-svg',
              viewBox: `0 0 ${width} ${height}`,
              preserveAspectRatio: 'none',
              role: 'img',
              'aria-label': `${t('chart.title')} ${formatSpeed(last.s || 0)}`,
            },
            h('path', { className: `mtd-chart-area ${task.status}`, d: area }),
            ticks.map((value) =>
              h('line', {
                key: `h-${value}`,
                className: 'mtd-chart-grid',
                x1: 0,
                x2: width,
                y1: y(value),
                y2: y(value),
              }),
            ),
            h('path', { className: `mtd-chart-line ${task.status}`, d: line }),
          ),
          ticks.map((value) =>
            h('span', { key: `tick-${value}`, className: 'mtd-chart-speed-label', style: { top: `${(y(value) / height) * 100}%` } }, formatSpeed(value)),
          ),
          task.status === 'downloading'
            ? h('span', {
                className: 'mtd-chart-dot',
                style: { left: `${(x(last.t) / width) * 100}%`, top: `${(y(last.p) / height) * 100}%` },
              })
            : null,
        ),
      )
    }

    function fill(template, values) {
      let text = template
      for (const [key, value] of Object.entries(values)) text = text.split(`{${key}}`).join(String(value))
      return text
    }

    async function call(path, body) {
      let response
      try {
        response = await fetch(path, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(body ?? {}),
        })
      } catch (error) {
        throw new Error(error instanceof Error ? error.message : String(error))
      }
      const text = await response.text()
      let data
      try {
        data = text === '' ? {} : JSON.parse(text)
      } catch {
        throw new Error(`HTTP ${response.status}`)
      }
      if (!response.ok || data.ok === false) throw new Error(data.error ?? `HTTP ${response.status}`)
      return data
    }

    /**
     * 侧边栏徽标与对话进度条共用的汇总状态：只在有订阅者时轮询 /summary，
     * 1 秒一次；字段没变化就不通知 React，空闲时几乎没有开销。
     */
    const EMPTY_SUMMARY = { unfinished: 0, active: 0, totalBytes: 0, receivedBytes: 0, speed: 0, etaSeconds: 0, top: null, tasks: [] }
    const summaryState = { data: EMPTY_SUMMARY, listeners: new Set(), timer: null, inFlight: false }

    function refreshSummary() {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return
      if (summaryState.inFlight) return
      summaryState.inFlight = true
      call(`${API}/summary`, {})
        .then((data) => {
          const next = {
            unfinished: Number(data.unfinished) || 0,
            active: Number(data.active) || 0,
            totalBytes: Number(data.totalBytes) || 0,
            receivedBytes: Number(data.receivedBytes) || 0,
            speed: Number(data.speed) || 0,
            etaSeconds: Number(data.etaSeconds) || 0,
            top: data.top ?? null,
            tasks: Array.isArray(data.tasks) ? data.tasks : [],
          }
          if (JSON.stringify(next) === JSON.stringify(summaryState.data)) return
          summaryState.data = next
          for (const listener of summaryState.listeners) listener()
        })
        .catch(() => {})
        .finally(() => {
          summaryState.inFlight = false
        })
    }

    function subscribeSummary(listener) {
      summaryState.listeners.add(listener)
      if (summaryState.listeners.size === 1) {
        refreshSummary()
        summaryState.timer = setInterval(refreshSummary, 1000)
      }
      return () => {
        summaryState.listeners.delete(listener)
        if (summaryState.listeners.size === 0 && summaryState.timer !== null) {
          clearInterval(summaryState.timer)
          summaryState.timer = null
        }
      }
    }

    function useSummary() {
      const [data, setData] = React.useState(summaryState.data)
      React.useEffect(() => subscribeSummary(() => setData(summaryState.data)), [])
      return data
    }

    function useDownloads(onError) {
      const [state, setState] = React.useState({ loading: true, tasks: [], meta: null, error: '' })
      const [nonce, setNonce] = React.useState(0)
      const errorRef = React.useRef(onError)
      errorRef.current = onError

      React.useEffect(() => {
        let live = true
        let timer
        const tick = async () => {
          if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
            timer = setTimeout(tick, POLL_MS)
            return
          }
          try {
            const data = await call(`${API}/state`, {})
            if (!live) return
            setState({ loading: false, tasks: data.tasks ?? [], meta: data, error: '' })
          } catch (error) {
            if (!live) return
            const message = error instanceof Error ? error.message : String(error)
            setState((previous) => ({ ...previous, loading: false, error: message }))
            if (typeof errorRef.current === 'function') errorRef.current(message)
          } finally {
            if (live) timer = setTimeout(tick, POLL_MS)
          }
        }
        tick()
        return () => {
          live = false
          clearTimeout(timer)
        }
      }, [nonce])

      const refresh = React.useCallback(() => setNonce((value) => value + 1), [])
      return { ...state, refresh }
    }

    function StatusChip({ status, t }) {
      return h('span', { className: `mtd-chip ${status}` }, t(`status.${status}`))
    }

    function TaskRow({ task, t, onControl, busy, thresholdBytes, view }) {
      const [confirming, setConfirming] = React.useState(false)
      React.useEffect(() => {
        if (!confirming) return undefined
        const timer = setTimeout(() => setConfirming(false), 4000)
        return () => clearTimeout(timer)
      }, [confirming])
      React.useEffect(() => {
        setConfirming(false)
      }, [task.status])
      const percent = task.totalBytes > 0 ? Math.min(100, Math.round(task.progress * 100)) : 0
      const total = task.totalBytes > 0 ? formatBytePair(task.receivedBytes, task.totalBytes) : `${formatBytes(task.receivedBytes)} / ${t('task.unknownSize')}`
      const running = task.status === 'downloading' || task.status === 'probing' || task.status === 'queued'
      const actions = []
      if (running) actions.push(['pause', t('action.pause'), task.status !== 'queued'])
      if (task.status === 'paused' || task.status === 'failed') actions.push(['resume', task.status === 'failed' ? t('action.retry') : t('action.resume'), true])
      if (running || task.status === 'paused') actions.push(['cancel', t('action.cancel'), true])
      if (!running && task.status !== 'paused') actions.push(['remove', t('action.remove'), true])
      const basic = view === 'basic'
      const full = view === 'full'
      const showChart = full && (task.totalBytes >= thresholdBytes || task.forceDisplay === true)
      const actionButtons = actions.map(([action, label, enabled]) =>
        h(
          'button',
          {
            key: action,
            type: 'button',
            className: `mtd-btn mtd-btn-sm ${action === 'cancel' || action === 'remove' ? 'mtd-danger' : ''}`,
            disabled: busy || !enabled,
            onClick: () => {
              if (action === 'cancel' && !confirming) {
                setConfirming(true)
                return
              }
              setConfirming(false)
              onControl(task.id, action)
            },
          },
          action === 'cancel' && confirming ? t('action.confirmCancel') : label,
        ),
      )

      return h(
        'div',
        { className: `mtd-card mtd-task mtd-task-${view}` },
        h(
          'div',
          { className: 'mtd-task-head' },
          h('span', { className: 'mtd-task-name', title: task.filename || task.url }, task.filename || task.url),
          h(StatusChip, { status: task.status, t }),
          task.totalBytes > 0 ? h('span', { className: 'mtd-pct' }, `${percent}%`) : null,
          basic ? h('span', { className: 'mtd-actions mtd-actions-inline' }, ...actionButtons) : null,
        ),
        h(
          'div',
          { className: 'mtd-bar', role: 'progressbar', 'aria-valuenow': percent, 'aria-valuemin': 0, 'aria-valuemax': 100 },
          h('div', { className: `mtd-fill ${task.status}`, style: { width: `${task.status === 'completed' ? 100 : percent}%` } }),
        ),
        basic
          ? null
          : h(
              'div',
              { className: 'mtd-meta' },
              h('span', null, total),
              task.status === 'downloading' ? h('span', null, formatSpeed(task.speed)) : null,
              task.status === 'downloading' && task.etaSeconds !== undefined
                ? h('span', null, fill(t('task.eta'), { eta: formatEta(task.etaSeconds) }))
                : null,
              h('span', null, fill(t('task.threads'), { count: task.threads })),
              h('span', { className: 'mtd-actions' }, ...actionButtons),
            ),
        showChart
          ? Array.isArray(task.history) && task.history.length > 1
            ? h(ProgressChart, { task, t })
            : task.status === 'downloading'
              ? h('div', { className: 'mtd-chart mtd-chart-waiting' }, t('chart.waiting'))
              : null
          : null,
        basic ? null : h('div', { className: 'mtd-url', title: task.path || task.url }, task.path || task.url),
        task.status === 'failed' && task.error !== '' ? h('div', { className: 'mtd-task-error' }, task.error) : null,
        typeof task.stallNote === 'string' && task.stallNote !== ''
          ? h('div', { className: 'mtd-task-note' }, task.stallNote)
          : null,
        task.fingerprint !== undefined && typeof task.fingerprint.note === 'string' && task.fingerprint.note !== ''
          ? h('div', { className: 'mtd-task-note' }, task.fingerprint.note)
          : null,
        typeof task.riskNote === 'string' && task.riskNote !== ''
          ? h('div', { className: 'mtd-task-note' }, task.riskNote)
          : task.siteThrottle !== undefined
            ? h(
                'div',
                { className: 'mtd-task-note' },
                fill(t('task.risk'), {
                  level: task.siteThrottle.level,
                  connections: task.siteThrottle.connections,
                  rate: formatSpeed(task.siteThrottle.rateBytes),
                }),
              )
            : null,
      )
    }

    /** 站点清单按一级域分组：`example.com` 下面挂 `www.example.com` / `api.example.com`。 */
    function groupCookieSites(sites) {
      const groups = new Map()
      for (const site of Array.isArray(sites) ? sites : []) {
        const key = site.group ?? site.host
        if (!groups.has(key)) groups.set(key, { group: key, sites: [] })
        groups.get(key).sites.push(site)
      }
      return [...groups.values()]
    }

    /** 状态 → 样式类：已过期红、未过期绿、会话 Cookie（没有到期时间）不着色。 */
    function cookieStatusClass(status) {
      if (status === 'expired') return ' expired'
      if (status === 'valid') return ' valid'
      return ''
    }

    /** 毫秒时间戳 → `2026-12-05 23:03`（本地时区）；0 表示没有。 */
    function cookieTimeText(ms) {
      const value = Number(ms)
      if (!Number.isFinite(value) || value <= 0) return ''
      const date = new Date(value)
      const pad = (input) => String(input).padStart(2, '0')
      return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
    }

    /**
     * Cookie 管理面板。
     *
     * 四个页签：已保存 / 从浏览器导入 / 手动填写 / 批量粘贴。
     *
     * - 「已保存」按一级域分组（`example.com` 下挂 `api.example.com`，子域那行把
     *   父域部分压暗），每条 Cookie 一行：勾选、名字、路径、到期、状态——已过期标红、
     *   未过期标绿、没有到期时间按会话 Cookie 处理不着色。支持全选、按组全选、
     *   批量删除、单条重编辑。
     * - 「从浏览器导入」走 CDP：扫描本机开着调试端口的 Chromium，`Storage.getCookies`
     *   读回它的 Cookie（浏览器自己解密好的明文），按域勾选后导入。页面只拿到
     *   域名与条数，值不进浏览器。
     * - 「手动填写」「批量粘贴」是原来的逐条表单与文本解析。
     *
     * Cookie 值只在用户点「编辑」时单独取一次（`/cookies/get`），列表接口不带值。
     */
    function CookieDialog({ t, defaultDomain, onClose, onSaved }) {
      const [tab, setTab] = React.useState('saved')
      const [error, setError] = React.useState('')
      const [notice, setNotice] = React.useState('')
      const [busy, setBusy] = React.useState('')

      /** 已保存：站点清单（含逐条明细）、折叠状态、勾选、正在编辑的那一条。 */
      const [sites, setSites] = React.useState(null)
      const [collapsed, setCollapsed] = React.useState({})
      const [selected, setSelected] = React.useState({})
      const [editing, setEditing] = React.useState(null)

      /** 手动填写 / 批量粘贴：行编辑器。 */
      const [rows, setRows] = React.useState([])
      const [paste, setPaste] = React.useState('')

      /** Firefox 直接读取：扫到的配置（null = 还没扫）、要导的域名、导入后的检查结果。 */
      const [fxProfiles, setFxProfiles] = React.useState(null)
      const [fxDomains, setFxDomains] = React.useState('')
      const [fxChecks, setFxChecks] = React.useState([])

      /** 扩展桥：接收器状态、勾选要导入的站点、清单筛选、导入后的有效性检查结果。 */
      const [bridge, setBridge] = React.useState(null)
      const [bridgePick, setBridgePick] = React.useState({})
      const [bridgeFilter, setBridgeFilter] = React.useState('')
      const [checks, setChecks] = React.useState([])

      const flash = (kind, message) => {
        setError(kind === 'error' ? message : '')
        setNotice(kind === 'error' ? '' : message)
      }

      const loadSites = React.useCallback(() => {
        call(`${API}/cookies/list`, {})
          .then((data) => {
            setSites(Array.isArray(data.sites) ? data.sites : [])
          })
          .catch((failure) => setError(failure instanceof Error ? failure.message : String(failure)))
      }, [])

      React.useEffect(() => {
        loadSites()
      }, [loadSites])

      /** 文本里的毫秒时间戳 → `datetime-local` 需要的本地时间字符串。 */
      const toLocalInput = (ms) => {
        if (typeof ms !== 'number' || !Number.isFinite(ms) || ms <= 0) return ''
        const date = new Date(ms)
        const pad = (value) => String(value).padStart(2, '0')
        return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
      }

      /** `datetime-local` 的值 → 毫秒时间戳；空串返回 undefined。 */
      const fromLocalInput = (text) => {
        if (typeof text !== 'string' || text.trim() === '') return undefined
        const ms = Date.parse(text)
        return Number.isFinite(ms) ? ms : undefined
      }

      // ---- 勾选与批量 ----

      const cookieId = (host, key) => `${host}\u0000${key}`
      const groupCookieList = () => {
        const list = []
        for (const site of sites ?? []) {
          for (const entry of site.cookies ?? []) list.push({ host: site.host, entry, id: cookieId(site.host, entry.key) })
        }
        return list
      }
      const selectedIds = Object.keys(selected).filter((id) => selected[id] === true)
      const allIds = groupCookieList().map((item) => item.id)
      const allChecked = allIds.length > 0 && selectedIds.length === allIds.length

      const toggleOne = (id) => setSelected((previous) => ({ ...previous, [id]: previous[id] !== true }))
      const selectAll = (value) => {
        if (!value) { setSelected({}); return }
        const next = {}
        for (const id of allIds) next[id] = true
        setSelected(next)
      }
      const selectGroup = (group, value) => {
        setSelected((previous) => {
          const next = { ...previous }
          for (const site of group.sites) {
            for (const entry of site.cookies ?? []) next[cookieId(site.host, entry.key)] = value
          }
          return next
        })
      }

      const deleteSelected = async () => {
        if (busy !== '' || selectedIds.length === 0) return
        setBusy('remove')
        setError('')
        setNotice('')
        try {
          const items = []
          for (const site of sites ?? []) {
            for (const entry of site.cookies ?? []) {
              if (selected[cookieId(site.host, entry.key)] === true) items.push({ host: site.host, key: entry.key })
            }
          }
          const data = await call(`${API}/cookies/remove`, { items })
          setSelected({})
          flash('ok', fill(t('cookies.removedCount'), { count: Number(data.removed) || items.length }))
          loadSites()
          onSaved?.({})
        } catch (failure) {
          flash('error', failure instanceof Error ? failure.message : String(failure))
        } finally {
          setBusy('')
        }
      }

      const remove = async (site, name) => {
        if (busy !== '') return
        setBusy('remove')
        setError('')
        setNotice('')
        try {
          await call(`${API}/cookies/remove`, name === undefined ? { host: site } : { host: site, name })
          flash('ok', t('cookies.removed'))
          setEditing(null)
          loadSites()
          onSaved?.({})
        } catch (failure) {
          flash('error', failure instanceof Error ? failure.message : String(failure))
        } finally {
          setBusy('')
        }
      }

      // ---- 单条重编辑 ----

      const startEdit = async (host, entry) => {
        if (busy !== '') return
        setBusy('edit')
        setError('')
        setNotice('')
        try {
          // 列表里没有值：编辑时才单独取一次明文。
          const data = await call(`${API}/cookies/get`, { host, key: entry.key })
          const item = data.entry ?? entry
          setEditing({
            host,
            key: entry.key,
            name: item.name ?? '',
            value: item.value ?? '',
            domain: item.domain ?? host,
            path: item.path ?? '/',
            hostOnly: item.hostOnly !== false,
            httpOnly: item.httpOnly === true,
            createdAt: toLocalInput(item.createdAt),
            expiresAt: toLocalInput(item.expiresAt),
          })
        } catch (failure) {
          flash('error', failure instanceof Error ? failure.message : String(failure))
        } finally {
          setBusy('')
        }
      }

      const patchEditing = (patch) => setEditing((previous) => (previous === null ? null : { ...previous, ...patch }))

      const saveEditing = async () => {
        if (busy !== '' || editing === null) return
        setBusy('saveEdit')
        setError('')
        setNotice('')
        try {
          const data = await call(`${API}/cookies/update`, {
            host: editing.host,
            key: editing.key,
            patch: {
              name: editing.name.trim(),
              value: editing.value,
              domain: editing.domain.trim(),
              path: editing.path.trim() === '' ? '/' : editing.path.trim(),
              hostOnly: editing.hostOnly !== false,
              httpOnly: editing.httpOnly === true,
              createdAt: fromLocalInput(editing.createdAt) ?? null,
              expiresAt: fromLocalInput(editing.expiresAt) ?? null,
            },
          })
          setEditing(null)
          flash('ok', t('cookies.updated'))
          loadSites()
          onSaved?.(data ?? {})
        } catch (failure) {
          flash('error', failure instanceof Error ? failure.message : String(failure))
        } finally {
          setBusy('')
        }
      }

      // ---- 手动填写 / 批量粘贴 ----

      const blankRow = () => ({
        key: `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`,
        name: '',
        value: '',
        domain: defaultDomain,
        path: '/',
        hostOnly: true,
        httpOnly: false,
        createdAt: '',
        expiresAt: '',
        more: false,
      })

      const addRow = () => setRows((previous) => [...previous, blankRow()])
      const updateRow = (key, patch) => setRows((previous) => previous.map((row) => (row.key === key ? { ...row, ...patch } : row)))
      const removeRow = (key) => setRows((previous) => previous.filter((row) => row.key !== key))
      const clearRows = () => setRows([])
      const rowsFromEntries = (entries, fallbackHost) => entries.map((entry) => ({
        key: `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`,
        name: entry.name ?? '',
        value: entry.value ?? '',
        domain: entry.domain ?? fallbackHost ?? defaultDomain,
        path: entry.path ?? '/',
        hostOnly: entry.hostOnly !== false,
        httpOnly: entry.httpOnly === true,
        createdAt: toLocalInput(entry.createdAt),
        expiresAt: toLocalInput(entry.expiresAt),
        more: false,
      }))

      const parsePaste = async () => {
        if (paste.trim() === '' || busy !== '') return
        setBusy('parse')
        setError('')
        setNotice('')
        try {
          const data = await call(`${API}/cookies/parse`, { text: paste, host: defaultDomain })
          const entries = Array.isArray(data.entries) ? data.entries : []
          if (entries.length === 0) {
            flash('error', t('cookies.emptyRows'))
            return
          }
          setRows(rowsFromEntries(entries, data.host))
          setTab('form')
          flash('ok', Array.isArray(data.warnings) && data.warnings.length > 0
            ? fill(t('cookies.warn'), { message: data.warnings.slice(0, 2).join('；') })
            : fill(t('cookies.parsed'), { count: entries.length }))
        } catch (failure) {
          flash('error', failure instanceof Error ? failure.message : String(failure))
        } finally {
          setBusy('')
        }
      }

      const save = async () => {
        if (busy !== '') return
        const entries = []
        let missingField = 0
        let missingDomain = 0
        for (const row of rows) {
          const name = row.name.trim()
          const value = row.value.trim()
          const domain = row.domain.trim()
          if (name === '' || value === '') {
            missingField += 1
            continue
          }
          if (domain === '') {
            missingDomain += 1
            continue
          }
          entries.push({
            name,
            value,
            domain,
            path: row.path.trim() === '' ? '/' : row.path.trim(),
            hostOnly: row.hostOnly !== false,
            httpOnly: row.httpOnly === true,
            createdAt: fromLocalInput(row.createdAt),
            expiresAt: fromLocalInput(row.expiresAt),
          })
        }
        if (entries.length === 0) {
          // 缺域名与缺名称/内容分开说：两种错法用户要改的地方不一样。
          flash('error', missingDomain > 0 ? t('cookies.needDomain') : fill(t('cookies.incomplete'), { count: missingField }))
          return
        }
        setBusy('save')
        setError('')
        setNotice('')
        try {
          const data = await call(`${API}/cookies/save`, { entries })
          onSaved?.(data)
          setRows([])
          setPaste('')
          flash('ok', fill(t('cookies.saved'), { count: Number(data.total) || entries.length, hosts: Number(data.hosts) || 1 }))
          loadSites()
          setTab('saved')
        } catch (failure) {
          flash('error', failure instanceof Error ? failure.message : String(failure))
        } finally {
          setBusy('')
        }
      }

      // ---- 浏览器扩展桥：装一次扩展，之后一键搬登录态 ----

      /** 读接收器状态：端口、是否连上、站点清单、扩展目录。 */
      const loadBridge = React.useCallback(async () => {
        try {
          const data = await call(`${API}/cookies/bridge/status`, {})
          setBridge(data)
        } catch (failure) {
          setBridge({ running: false, error: failure instanceof Error ? failure.message : String(failure) })
        }
      }, [])

      React.useEffect(() => {
        loadBridge()
      }, [loadBridge])

      // 扩展连上后自己会把站点清单推过来：还没收到就每 4 秒刷一次状态，面板
      // 不用人点就会长出列表。最多刷 90 秒，免得常态轮询。
      const bridgeIndex = bridge?.index ?? null
      const bridgeRows = Array.isArray(bridgeIndex?.domains) ? bridgeIndex.domains : []
      const bridgeRunning = bridge?.running === true
      const bridgeReady = bridge?.connected === true && bridgeRows.length > 0
      const bridgeIndexAt = Number(bridgeIndex?.at) || 0
      React.useEffect(() => {
        if (bridgeReady || bridgeRunning !== true) return undefined
        let ticks = 0
        const timer = setInterval(() => {
          ticks += 1
          if (ticks > 22) {
            clearInterval(timer)
            return
          }
          void loadBridge()
        }, 4000)
        return () => clearInterval(timer)
      }, [bridgeReady, bridgeRunning, loadBridge])

      // 清单会整体刷新：把已经不存在的站点从勾选里剔掉，免得「已选」含幽灵站点。
      React.useEffect(() => {
        if (bridgeRows.length === 0) return
        const alive = new Set(bridgeRows.map((row) => row.host))
        setBridgePick((previous) => {
          let changed = false
          const next = {}
          for (const host of Object.keys(previous)) {
            if (previous[host] !== true) continue
            if (alive.has(host)) next[host] = true
            else changed = true
          }
          return changed ? next : previous
        })
        // 只跟清单的「读取时刻」走：同一份清单反复 setBridge 不该触发。
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [bridgeIndexAt])

      const toggleBridgePick = (host) => {
        setBridgePick((previous) => {
          const next = { ...previous }
          if (next[host] === true) delete next[host]
          else next[host] = true
          return next
        })
      }

      /** 全选 / 全不选：只作用于当前筛选出来的那些站点。 */
      const toggleBridgeVisible = () => {
        const text = bridgeFilter.trim().toLowerCase()
        const visible = text === '' ? bridgeRows : bridgeRows.filter((row) => String(row.host).includes(text))
        const allPicked = visible.length > 0 && visible.every((row) => bridgePick[row.host] === true)
        setBridgePick((previous) => {
          const next = { ...previous }
          for (const row of visible) {
            if (allPicked) delete next[row.host]
            else next[row.host] = true
          }
          return next
        })
      }

      /** 让扩展重新推一次清单（它挂着长轮询，通常一秒内就有回音）。 */
      const refreshBridge = async () => {
        if (busy !== '') return
        setBusy('bridgeRefresh')
        try {
          const data = await call(`${API}/cookies/bridge/refresh`, {})
          await loadBridge()
          if (data?.ok !== true) flash('error', t('cookies.bridgeRefreshTimeout'))
          else flash('ok', t('cookies.bridgeRefreshed'))
        } catch (failure) {
          flash('error', failure instanceof Error ? failure.message : String(failure))
        } finally {
          setBusy('')
        }
      }

      /** 复制插件目录。剪贴板被拒时把路径本身显示出来，让用户自己抄。 */
      const copyExtensionPath = async () => {
        const path = bridge?.extensionPath ?? ''
        if (path === '') return
        try {
          await navigator.clipboard.writeText(path)
          flash('ok', t('cookies.bridgeCopied'))
        } catch {
          flash('error', path)
        }
      }

      /**
       * 导入勾选的站点。
       *
       * 命令走长轮询交给扩展，它读出来就回传；Host 落盘后再对选中的域名各探一次
       * （最多 5 个），结果放在 `checks` 里（200 = Cookie 没被踢，401/403 = 失效或防盗链）。
       */
      const importBridge = async () => {
        if (busy !== '') return
        const domains = bridgeRows.filter((row) => bridgePick[row.host] === true).map((row) => row.host)
        if (domains.length === 0) {
          flash('error', t('cookies.bridgePickEmpty'))
          return
        }
        setBusy('bridgeImport')
        setError('')
        setNotice('')
        setChecks([])
        try {
          const data = await call(`${API}/cookies/bridge/import`, { domains })
          const saved = Array.isArray(data.saved) ? data.saved : []
          const total = saved.reduce((sum, item) => sum + (Number(item.count) || 0), 0)
          flash('ok', fill(t('cookies.bridgeImported'), { count: total, hosts: saved.length }))
          loadSites()
          onSaved?.({})
          setChecks(Array.isArray(data.checks) ? data.checks : [])
          await loadBridge()
        } catch (failure) {
          flash('error', failure instanceof Error ? failure.message : String(failure))
        } finally {
          setBusy('')
        }
      }

      // ---- 渲染：已保存 ----

      const groups = groupCookieSites(sites)
      const savedTab = () => {
        if (sites === null) return h('div', { className: 'mtd-modal-note' }, t('cookies.busy'))
        if (sites.length === 0) return h('div', { className: 'mtd-modal-note' }, t('cookies.listEmpty'))
        return h(
          'div',
          { className: 'mtd-cookie-manage' },
          h(
            'div',
            { className: 'mtd-cookie-toolbar' },
            h(
              'label',
              { className: 'mtd-cookie-check' },
              h('input', {
                type: 'checkbox',
                checked: allChecked,
                onChange: (event) => selectAll(event.target.checked),
              }),
              h('span', null, allChecked ? t('cookies.selectNone') : t('cookies.selectAll')),
            ),
            h('span', { className: 'mtd-field-meta' }, fill(t('cookies.selectedCount'), { count: selectedIds.length })),
            h('span', { className: 'mtd-cookie-toolbar-gap' }),
            h('button', { type: 'button', className: 'mtd-btn mtd-btn-sm', onClick: loadSites, disabled: busy !== '' }, t('cookies.refresh')),
            h(
              'button',
              {
                type: 'button',
                className: 'mtd-btn mtd-btn-sm mtd-danger',
                disabled: busy !== '' || selectedIds.length === 0,
                onClick: deleteSelected,
              },
              fill(t('cookies.deleteSelected'), { count: selectedIds.length }),
            ),
          ),
          groups.map((group) => {
            const open = collapsed[group.group] !== true
            const groupCookies = group.sites.reduce((sum, site) => sum + (site.cookies ?? []).length, 0)
            const groupIds = group.sites.flatMap((site) => (site.cookies ?? []).map((entry) => cookieId(site.host, entry.key)))
            const groupChecked = groupIds.length > 0 && groupIds.every((id) => selected[id] === true)
            return h(
              'div',
              { key: group.group, className: 'mtd-cookie-group' },
              h(
                'div',
                { className: 'mtd-cookie-group-head' },
                h(
                  'label',
                  { className: 'mtd-cookie-check' },
                  h('input', {
                    type: 'checkbox',
                    checked: groupChecked,
                    onChange: (event) => selectGroup(group, event.target.checked),
                  }),
                ),
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'mtd-cookie-group-toggle',
                    onClick: () => setCollapsed((previous) => ({ ...previous, [group.group]: open })),
                  },
                  h('span', { className: 'mtd-cookie-caret' }, open ? '▾' : '▸'),
                  h('span', { className: 'mtd-cookie-group-host' }, group.group),
                ),
                h('span', { className: 'mtd-cookie-site-count' }, fill(t('cookies.groupSummary'), { sites: group.sites.length, count: groupCookies })),
                h('span', { className: 'mtd-cookie-toolbar-gap' }),
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'mtd-btn mtd-btn-sm mtd-danger',
                    title: t('cookies.deleteGroup'),
                    onClick: () => group.sites.forEach((site) => remove(site.host)),
                  },
                  fill(t('cookies.deleteGroup'), { count: group.sites.length }),
                ),
              ),
              open
                ? group.sites.map((site) => {
                  const isSub = site.host !== group.group
                  const suffix = isSub ? site.host.slice(0, site.host.length - group.group.length) : ''
                  return h(
                    'div',
                    { key: site.host, className: `mtd-cookie-site${isSub ? ' sub' : ''}` },
                    h(
                      'div',
                      { className: 'mtd-cookie-site-head' },
                      h(
                        'span',
                        { className: 'mtd-cookie-site-host' },
                        isSub
                          ? [
                            h('span', { key: 'sub', className: 'mtd-cookie-host-sub' }, suffix),
                            h('span', { key: 'parent', className: 'mtd-cookie-host-parent' }, group.group),
                          ]
                          : site.host,
                      ),
                      h('span', { className: 'mtd-cookie-site-count' }, fill(t('cookies.count'), { count: (site.cookies ?? []).length })),
                      h(
                        'span',
                        { className: `mtd-cookie-source${site.source === 'browser' ? ' ok' : ''}` },
                        site.source === 'browser' ? t('cookies.sourceBrowser') : t('cookies.sourceManual'),
                      ),
                      h('span', { className: 'mtd-cookie-toolbar-gap' }),
                      h(
                        'button',
                        {
                          type: 'button',
                          className: 'mtd-btn mtd-btn-sm mtd-danger',
                          title: t('cookies.deleteSite'),
                          onClick: () => remove(site.host),
                        },
                        t('cookies.deleteSite'),
                      ),
                    ),
                    h(
                      'div',
                      { className: 'mtd-cookie-rows' },
                      (site.cookies ?? []).map((entry) => (editing !== null && editing.host === site.host && editing.key === entry.key
                        ? h(
                          'div',
                          { key: entry.key, className: 'mtd-cookie-row editing' },
                          h(
                            'div',
                            { className: 'mtd-cookie-row-main' },
                            h('label', { className: 'mtd-cookie-cell' }, t('cookies.rowName'),
                              h('input', { className: 'mtd-input', value: editing.name, spellCheck: false, onChange: (event) => patchEditing({ name: event.target.value }) })),
                            h('label', { className: 'mtd-cookie-cell mtd-cookie-cell-wide' }, t('cookies.rowValue'),
                              h('input', { className: 'mtd-input', value: editing.value, spellCheck: false, onChange: (event) => patchEditing({ value: event.target.value }) })),
                            h('label', { className: 'mtd-cookie-cell' }, t('cookies.rowDomain'),
                              h('input', { className: 'mtd-input', value: editing.domain, spellCheck: false, placeholder: 'example.com', onChange: (event) => patchEditing({ domain: event.target.value }) })),
                          ),
                          h(
                            'div',
                            { className: 'mtd-cookie-row-extra' },
                            h('label', { className: 'mtd-cookie-cell' }, t('cookies.rowPath'),
                              h('input', { className: 'mtd-input', value: editing.path, spellCheck: false, placeholder: '/', onChange: (event) => patchEditing({ path: event.target.value }) })),
                            h('label', { className: 'mtd-cookie-cell' }, t('cookies.rowSend'),
                              h('select', { className: 'mtd-input', value: editing.hostOnly === false ? 'sub' : 'host', onChange: (event) => patchEditing({ hostOnly: event.target.value !== 'sub' }) },
                                h('option', { value: 'host' }, t('cookies.sendHostOnly')),
                                h('option', { value: 'sub' }, t('cookies.sendSubdomains')))),
                            h('label', { className: 'mtd-cookie-cell' }, t('cookies.rowCreated'),
                              h('input', { className: 'mtd-input', type: 'datetime-local', value: editing.createdAt, onChange: (event) => patchEditing({ createdAt: event.target.value }) })),
                            h('label', { className: 'mtd-cookie-cell' }, t('cookies.rowExpires'),
                              h('input', { className: 'mtd-input', type: 'datetime-local', value: editing.expiresAt, onChange: (event) => patchEditing({ expiresAt: event.target.value }) })),
                            h('label', { className: 'mtd-cookie-check' },
                              h('input', { type: 'checkbox', checked: editing.httpOnly === true, onChange: (event) => patchEditing({ httpOnly: event.target.checked }) }),
                              h('span', null, t('cookies.rowHttpOnly'))),
                          ),
                          h(
                            'div',
                            { className: 'mtd-cookie-row-foot' },
                            h('span', { className: 'mtd-field-meta' }, t('cookies.editHint')),
                            h('span', { className: 'mtd-cookie-toolbar-gap' }),
                            h('button', { type: 'button', className: 'mtd-btn mtd-btn-sm', onClick: () => setEditing(null), disabled: busy !== '' }, t('cookies.cancelEdit')),
                            h('button', { type: 'button', className: 'mtd-btn mtd-btn-sm mtd-primary', onClick: saveEditing, disabled: busy !== '' }, busy === 'saveEdit' ? t('cookies.saving') : t('cookies.saveEdit')),
                          ),
                        )
                        : h(
                          'div',
                          { key: entry.key, className: `mtd-cookie-line${cookieStatusClass(entry.status)}` },
                          h(
                            'label',
                            { className: 'mtd-cookie-check' },
                            h('input', {
                              type: 'checkbox',
                              checked: selected[cookieId(site.host, entry.key)] === true,
                              onChange: () => toggleOne(cookieId(site.host, entry.key)),
                            }),
                          ),
                          h('span', { className: 'mtd-cookie-name', title: entry.name }, entry.name),
                          h('span', { className: 'mtd-cookie-path', title: entry.path }, entry.path),
                          h('span', { className: 'mtd-cookie-expiry' }, entry.expiresAt > 0
                            ? fill(t('cookies.expiresAt'), { time: cookieTimeText(entry.expiresAt) })
                            : t('cookies.sessionTag')),
                          // 会话 Cookie 没有到期时间：不特殊着色、也不加状态标签。
                          entry.status === 'session'
                            ? null
                            : h(
                              'span',
                              { className: `mtd-cookie-status${cookieStatusClass(entry.status)}` },
                              entry.status === 'expired' ? t('cookies.expiredTag') : t('cookies.validTag'),
                            ),
                          entry.httpOnly ? h('span', { className: 'mtd-cookie-flag', title: t('cookies.rowHttpOnly') }, 'H') : null,
                          entry.secure ? h('span', { className: 'mtd-cookie-flag', title: 'Secure' }, 'S') : null,
                          h('span', { className: 'mtd-cookie-toolbar-gap' }),
                          h('button', { type: 'button', className: 'mtd-btn mtd-btn-sm', onClick: () => startEdit(site.host, entry), disabled: busy !== '' }, t('cookies.edit')),
                          h(
                            'button',
                            {
                              type: 'button',
                              className: 'mtd-btn mtd-btn-sm mtd-danger',
                              title: fill(t('cookies.deleteOne'), { name: entry.name }),
                              onClick: () => remove(site.host, entry.name),
                              disabled: busy !== '',
                            },
                            '×',
                          ),
                        ))),
                    ),
                  )
                })
                : null,
            )
          }),
        )
      }

      // ---- Firefox：直接读 cookies.sqlite（明文，不需要扩展、不用关浏览器） ----

      /**
       * 扫描本机 Firefox 配置。
       *
       * `silent` 用在「打开页签时自动扫一次」：不占 busy、失败也不弹错，
       * 免得用户一进来就看到一片红。
       */
      const scanFirefox = async (silent) => {
        if (silent !== true) {
          if (busy !== '') return
          setBusy('fxScan')
          setError('')
          setNotice('')
        }
        try {
          const data = await call(`${API}/cookies/firefox/scan`, {})
          setFxProfiles(Array.isArray(data.profiles) ? data.profiles : [])
        } catch (failure) {
          setFxProfiles([])
          if (silent !== true) flash('error', failure instanceof Error ? failure.message : String(failure))
        } finally {
          if (silent !== true) setBusy('')
        }
      }

      React.useEffect(() => {
        scanFirefox(true)
        // 只在打开弹窗时扫一次；之后的刷新由按钮触发。
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [])

      /** 读一个 Firefox 配置并按域名过滤落盘；结果里的 checks 是导入后的有效性检查。 */
      const importFirefox = async (profile) => {
        if (busy !== '') return
        setBusy('fxImport')
        setError('')
        setNotice('')
        setFxChecks([])
        try {
          const data = await call(`${API}/cookies/firefox/import`, { id: profile.id, domains: fxDomains })
          const saved = Array.isArray(data.saved) ? data.saved : []
          const imported = Number(data.imported) || 0
          if (imported === 0) flash('error', t('cookies.fxEmpty'))
          else flash('ok', fill(t('cookies.fxImported'), { count: imported, hosts: saved.length }))
          setFxChecks(Array.isArray(data.checks) ? data.checks : [])
          loadSites()
          onSaved?.({})
          await scanFirefox(true)
        } catch (failure) {
          flash('error', failure instanceof Error ? failure.message : String(failure))
        } finally {
          setBusy('')
        }
      }

      // ---- 渲染：从浏览器导入 ----

      /** 导入后的有效性检查：扩展桥与 Firefox 共用同一套行。 */
      const checksBox = (list) => (list.length === 0
        ? null
        : h(
          'div',
          { className: 'mtd-cookie-checks' },
          h('div', { className: 'mtd-field-meta' }, t('cookies.bridgeCheckTitle')),
          list.map((check) => h(
            'div',
            { key: check.host, className: `mtd-cookie-check-row${check.ok === true ? ' ok' : ''}` },
            check.ok === true
              ? fill(t('cookies.bridgeCheckOk'), { host: check.host })
              : fill(t('cookies.bridgeCheckBad'), { host: check.host, detail: check.error || String(check.status || '') }),
          )),
        ))

      const browserTab = () => {
        const connected = bridge?.connected === true
        const indexAge = bridgeIndex !== null && Number.isFinite(Number(bridgeIndex.ageSec)) && bridgeIndex.ageSec !== null
          ? Number(bridgeIndex.ageSec)
          : null
        const pickedRows = bridgeRows.filter((row) => bridgePick[row.host] === true)
        const pickedCookies = pickedRows.reduce((sum, row) => sum + (Number(row.count) || 0), 0)
        const filterText = bridgeFilter.trim().toLowerCase()
        const visibleRows = filterText === ''
          ? bridgeRows
          : bridgeRows.filter((row) => String(row.host).includes(filterText))
        const allVisiblePicked = visibleRows.length > 0 && visibleRows.every((row) => bridgePick[row.host] === true)
        /**
         * 上一次推送的诊断（Host 侧记的原始条数 / 认下来的条数）。
         *
         * 情况是「连上了但列表是空的」，原因有几种：扩展读不到 Cookie、推来的
         * 还是旧格式（没有 cookies 数组）、或者条目的域名全不合法。原来这些都只
         * 表现为一句「正在接收快照…」，用户没法判断该点哪里；这里直接把原因说出来。
         */
        const bridgePush = bridge?.lastPush !== null && typeof bridge?.lastPush === 'object' ? bridge.lastPush : null
        const pushNote = () => {
          if (bridgePush === null) return null
          if (bridgePush.ok === false) return fill(t('cookies.bridgePushFailed'), { error: bridgePush.error || '—' })
          const raw = Number(bridgePush.raw) || 0
          const entries = Number(bridgePush.entries) || 0
          if (raw === 0) return t('cookies.bridgePushEmpty')
          if (entries === 0) return fill(t('cookies.bridgePushFiltered'), { raw })
          return null
        }
        const emptyReason = pushNote()
        const bridgeStateText = bridge === null
          ? t('cookies.busy')
          : bridge.running !== true
            ? t('cookies.bridgeStateOff')
            : connected
              ? (bridgeRows.length === 0 || indexAge === null
                ? emptyReason ?? t('cookies.bridgeConnectedNoIndex')
                : fill(t('cookies.bridgeConnected'), {
                  hosts: bridgeRows.length,
                  count: Number(bridgeIndex?.total) || 0,
                  ago: indexAge,
                }))
              : bridgeRows.length > 0 && indexAge !== null
                ? fill(t('cookies.bridgeOfflineSnapshot'), { ago: indexAge })
                : t('cookies.bridgeAutoWaiting')
        const copyButton = () => h(
          'button',
          {
            type: 'button',
            className: 'mtd-btn mtd-btn-sm',
            disabled: typeof bridge?.extensionPath !== 'string' || bridge.extensionPath === '',
            title: bridge?.extensionPath ?? '',
            onClick: copyExtensionPath,
          },
          t('cookies.bridgeCopyPath'),
        )
        const bridgeBox = h(
          'div',
          { className: 'mtd-cookie-bridge' },
          h('p', { className: 'mtd-modal-note' }, t('cookies.bridgeHint')),
          h(
            'div',
            { className: 'mtd-cookie-toolbar' },
            h('span', { className: 'mtd-cookie-group-host' }, t('cookies.bridgeTitle')),
            h(
              'span',
              { className: `mtd-cookie-bridge-state${connected && bridgeRows.length > 0 ? ' ok' : ''}` },
              bridgeStateText,
            ),
            h('span', { className: 'mtd-cookie-toolbar-gap' }),
            h(
              'button',
              {
                type: 'button',
                className: 'mtd-btn mtd-btn-sm',
                disabled: busy !== '' || bridge?.running !== true,
                onClick: refreshBridge,
              },
              busy === 'bridgeRefresh' ? t('cookies.bridgeRefreshing') : t('cookies.bridgeRefresh'),
            ),
            bridgeRows.length === 0 ? null : copyButton(),
          ),
          bridgeRows.length === 0
            ? h(
              'div',
              { className: 'mtd-cookie-steps' },
              h('span', { className: 'mtd-modal-note' }, t('cookies.bridgeSteps')),
              copyButton(),
            )
            : h(
              'div',
              { className: 'mtd-cookie-toolbar' },
              h('input', {
                className: 'mtd-input mtd-cookie-address',
                value: bridgeFilter,
                spellCheck: false,
                placeholder: t('cookies.bridgeFilterPlaceholder'),
                'aria-label': t('cookies.bridgeFilterLabel'),
                onChange: (event) => setBridgeFilter(event.target.value),
              }),
              h(
                'button',
                {
                  type: 'button',
                  className: 'mtd-btn mtd-btn-sm',
                  disabled: visibleRows.length === 0,
                  onClick: toggleBridgeVisible,
                },
                allVisiblePicked ? t('cookies.bridgePickNone') : t('cookies.bridgePickAll'),
              ),
              h(
                'span',
                { className: 'mtd-field-meta' },
                fill(t('cookies.bridgePicked'), { hosts: pickedRows.length, count: pickedCookies }),
              ),
            ),
          bridgeRows.length === 0
            ? null
            : h(
              'div',
              { className: 'mtd-cookie-index' },
              visibleRows.length === 0
                ? h('div', { className: 'mtd-modal-note' }, t('cookies.bridgeFilterEmpty'))
                : visibleRows.map((row) => h(
                  'label',
                  { key: row.host, className: 'mtd-cookie-site' },
                  h(
                    'span',
                    { className: 'mtd-cookie-site-head' },
                    h('input', {
                      type: 'checkbox',
                      checked: bridgePick[row.host] === true,
                      onChange: () => toggleBridgePick(row.host),
                    }),
                    h('span', { className: 'mtd-cookie-site-host' }, row.host),
                    h(
                      'span',
                      { className: 'mtd-cookie-site-count' },
                      fill(t('cookies.count'), { count: Number(row.count) || 0 }),
                    ),
                    Number(row.session) > 0
                      ? h(
                        'span',
                        { className: 'mtd-cookie-flag' },
                        fill(t('cookies.sessionCount'), { count: Number(row.session) }),
                      )
                      : null,
                  ),
                )),
            ),
          bridgeIndex?.truncated === true
            ? h('p', { className: 'mtd-modal-note' }, fill(t('cookies.bridgeTruncated'), { count: bridgeRows.length }))
            : null,
          bridgeRows.length === 0
            ? null
            : h(
              'div',
              { className: 'mtd-cookie-toolbar' },
              h('span', { className: 'mtd-cookie-toolbar-gap' }),
              h(
                'button',
                {
                  type: 'button',
                  className: 'mtd-btn mtd-btn-sm mtd-btn-accent',
                  disabled: busy !== '' || pickedRows.length === 0,
                  onClick: importBridge,
                },
                busy === 'bridgeImport' ? t('cookies.bridgeRunning') : t('cookies.bridgeImport'),
              ),
            ),
          checksBox(checks),
        )
        const fxList = fxProfiles === null
          ? null
          : fxProfiles.length === 0
            ? h('div', { className: 'mtd-modal-note' }, t('cookies.fxNone'))
            : h(
              'div',
              { className: 'mtd-cookie-local' },
              fxProfiles.map((profile) => h(
                'div',
                { key: profile.id, className: `mtd-cookie-local-row${profile.readable === false ? ' locked' : ''}` },
                h('span', { className: 'mtd-cookie-site-host' }, profile.profile),
                profile.default === true ? h('span', { className: 'mtd-cookie-flag' }, t('cookies.fxDefault')) : null,
                h('span', { className: 'mtd-cookie-site-count' }, fill(t('cookies.count'), { count: Number(profile.cookies) || 0 })),
                Number(profile.session) > 0
                  ? h('span', { className: 'mtd-cookie-status' }, fill(t('cookies.sessionCount'), { count: profile.session }))
                  : null,
                profile.readable === false
                  ? h('span', { className: 'mtd-cookie-locked' }, fill(t('cookies.fxUnreadable'), { detail: profile.error || '' }))
                  : h('span', { className: 'mtd-cookie-ok' }, t('cookies.fxReady')),
                h('span', { className: 'mtd-cookie-toolbar-gap' }),
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'mtd-btn mtd-btn-sm mtd-btn-accent',
                    disabled: busy !== '' || profile.readable === false,
                    onClick: () => importFirefox(profile),
                  },
                  busy === 'fxImport' ? t('cookies.fxImporting') : t('cookies.fxImport'),
                ),
              )),
            )

        const firefoxBox = h(
          'div',
          { className: 'mtd-cookie-bridge' },
          h('p', { className: 'mtd-field-meta' }, t('cookies.fxTitle')),
          h('p', { className: 'mtd-modal-note' }, t('cookies.fxHint')),
          h(
            'div',
            { className: 'mtd-cookie-toolbar' },
            h('input', {
              className: 'mtd-input mtd-cookie-address',
              value: fxDomains,
              spellCheck: false,
              placeholder: t('cookies.fxDomainsPlaceholder'),
              'aria-label': t('cookies.fxDomainsLabel'),
              onChange: (event) => setFxDomains(event.target.value),
            }),
            h(
              'button',
              { type: 'button', className: 'mtd-btn mtd-btn-sm', disabled: busy !== '', onClick: () => scanFirefox(false) },
              busy === 'fxScan' ? t('cookies.fxScanning') : t('cookies.fxScan'),
            ),
          ),
          fxList,
          checksBox(fxChecks),
        )

        return h('div', { className: 'mtd-cookie-browser' }, bridgeBox, firefoxBox)
      }

      // ---- 渲染：手动填写 ----

      const formTab = () => h(
        'div',
        { className: 'mtd-cookie-form' },
        h(
          'div',
          { className: 'mtd-cookie-rows-head' },
          h('span', { className: 'mtd-field-meta' }, t('cookies.manageHint')),
          h('span', { className: 'mtd-cookie-toolbar-gap' }),
          h('button', { type: 'button', className: 'mtd-btn mtd-btn-sm', onClick: clearRows, disabled: rows.length === 0 }, t('cookies.clearRows')),
          h('button', { type: 'button', className: 'mtd-btn mtd-btn-sm mtd-btn-accent', onClick: addRow }, t('cookies.addRow')),
        ),
        rows.length === 0
          ? h('div', { className: 'mtd-modal-note' }, t('cookies.emptyRows'))
          : h(
            'div',
            { className: 'mtd-cookie-rows' },
            rows.map((row) => {
              const id = `cookie-${row.key}`
              return h(
                'div',
                { key: row.key, className: 'mtd-cookie-row' },
                h(
                  'div',
                  { className: 'mtd-cookie-row-main' },
                  h('label', { className: 'mtd-cookie-cell', htmlFor: `${id}-name` }, t('cookies.rowName'),
                    h('input', {
                      id: `${id}-name`,
                      className: 'mtd-input',
                      value: row.name,
                      spellCheck: false,
                      onChange: (event) => updateRow(row.key, { name: event.target.value }),
                    })),
                  h('label', { className: 'mtd-cookie-cell mtd-cookie-cell-wide', htmlFor: `${id}-value` }, t('cookies.rowValue'),
                    h('input', {
                      id: `${id}-value`,
                      className: 'mtd-input',
                      value: row.value,
                      spellCheck: false,
                      onChange: (event) => updateRow(row.key, { value: event.target.value }),
                    })),
                  h('label', { className: 'mtd-cookie-cell', htmlFor: `${id}-domain` }, t('cookies.rowDomain'),
                    h('input', {
                      id: `${id}-domain`,
                      className: 'mtd-input',
                      value: row.domain,
                      spellCheck: false,
                      placeholder: 'example.com',
                      onChange: (event) => updateRow(row.key, { domain: event.target.value }),
                    })),
                ),
                h(
                  'div',
                  { className: 'mtd-cookie-row-tools' },
                  h(
                    'button',
                    {
                      type: 'button',
                      className: 'mtd-btn mtd-btn-sm',
                      onClick: () => updateRow(row.key, { more: !row.more }),
                    },
                    row.more ? t('cookies.less') : t('cookies.more'),
                  ),
                  h(
                    'button',
                    {
                      type: 'button',
                      className: 'mtd-btn mtd-btn-sm mtd-danger',
                      title: t('cookies.removeRow'),
                      onClick: () => removeRow(row.key),
                    },
                    '×',
                  ),
                ),
                row.more
                  ? h(
                    'div',
                    { className: 'mtd-cookie-row-extra' },
                    h('label', { className: 'mtd-cookie-cell', htmlFor: `${id}-path` }, t('cookies.rowPath'),
                      h('input', {
                        id: `${id}-path`,
                        className: 'mtd-input',
                        value: row.path,
                        spellCheck: false,
                        placeholder: '/',
                        onChange: (event) => updateRow(row.key, { path: event.target.value }),
                      })),
                    h('label', { className: 'mtd-cookie-cell', htmlFor: `${id}-send` }, t('cookies.rowSend'),
                      h(
                        'select',
                        {
                          id: `${id}-send`,
                          className: 'mtd-input',
                          value: row.hostOnly === false ? 'sub' : 'host',
                          onChange: (event) => updateRow(row.key, { hostOnly: event.target.value !== 'sub' }),
                        },
                        h('option', { value: 'host' }, t('cookies.sendHostOnly')),
                        h('option', { value: 'sub' }, t('cookies.sendSubdomains')),
                      )),
                    h('label', { className: 'mtd-cookie-cell', htmlFor: `${id}-created` }, t('cookies.rowCreated'),
                      h('input', {
                        id: `${id}-created`,
                        className: 'mtd-input',
                        type: 'datetime-local',
                        value: row.createdAt,
                        onChange: (event) => updateRow(row.key, { createdAt: event.target.value }),
                      })),
                    h('label', { className: 'mtd-cookie-cell', htmlFor: `${id}-expires` }, t('cookies.rowExpires'),
                      h('input', {
                        id: `${id}-expires`,
                        className: 'mtd-input',
                        type: 'datetime-local',
                        value: row.expiresAt,
                        onChange: (event) => updateRow(row.key, { expiresAt: event.target.value }),
                      })),
                    h('label', { className: 'mtd-cookie-check' },
                      h('input', {
                        type: 'checkbox',
                        checked: row.httpOnly === true,
                        onChange: (event) => updateRow(row.key, { httpOnly: event.target.checked }),
                      }),
                      h('span', null, t('cookies.rowHttpOnly'))),
                  )
                  : null,
              )
            }),
          ),
      )

      // ---- 渲染：批量粘贴 ----

      const pasteTab = () => h(
        'div',
        { className: 'mtd-cookie-paste' },
        h('textarea', {
          className: 'mtd-input mtd-advanced-text',
          rows: 8,
          value: paste,
          placeholder: t('cookies.pastePlaceholder'),
          'aria-label': t('cookies.paste'),
          onChange: (event) => setPaste(event.target.value),
        }),
        h(
          'div',
          { className: 'mtd-cookie-paste-tools' },
          h('span', { className: 'mtd-field-meta' }, t('cookies.pasteHint')),
          h(
            'button',
            {
              type: 'button',
              className: 'mtd-btn mtd-btn-sm mtd-btn-accent',
              disabled: busy !== '' || paste.trim() === '',
              onClick: parsePaste,
            },
            busy === 'parse' ? t('cookies.parsing') : t('cookies.parse'),
          ),
        ),
      )

      const tabs = [
        { id: 'saved', label: fill(t('cookies.tabSaved'), { count: allIds.length }), render: savedTab },
        { id: 'browser', label: t('cookies.tabBrowser'), render: browserTab },
        { id: 'form', label: fill(t('cookies.tabForm'), { count: rows.length }), render: formTab },
        { id: 'paste', label: t('cookies.tabPaste'), render: pasteTab },
      ]
      const current = tabs.find((item) => item.id === tab) ?? tabs[0]

      return h(
        'div',
        { className: 'mtd-modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': t('cookies.manageTitle') },
        h(
          'div',
          { className: 'mtd-modal-card mtd-cookie-card' },
          h(
            'div',
            { className: 'mtd-modal-head' },
            h('span', { className: 'mtd-modal-title' }, t('cookies.manageTitle')),
            h('button', { type: 'button', className: 'mtd-btn mtd-btn-sm', onClick: onClose }, t('cookies.close')),
          ),
          h(
            'div',
            { className: 'mtd-cookie-tabs' },
            tabs.map((item) => h(
              'button',
              {
                key: item.id,
                type: 'button',
                className: `mtd-cookie-tab${item.id === tab ? ' on' : ''}`,
                onClick: () => setTab(item.id),
              },
              item.label,
            )),
          ),
          h(
            'div',
            { className: 'mtd-modal-body' },
            error !== '' ? h('div', { className: 'mtd-modal-error' }, error) : null,
            notice !== '' ? h('div', { className: 'mtd-cookie-ok' }, notice) : null,
            current.render(),
          ),
          h(
            'div',
            { className: 'mtd-modal-foot' },
            h('span', { className: 'mtd-modal-path' }, tab === 'form' && rows.length > 0
              ? fill(t('cookies.count'), { count: rows.length })
              : tab === 'saved' ? fill(t('cookies.totalCount'), { count: allIds.length }) : ''),
            tab === 'form'
              ? h(
                'button',
                {
                  type: 'button',
                  className: 'mtd-btn mtd-primary',
                  disabled: busy !== '' || rows.length === 0,
                  onClick: save,
                },
                busy === 'save' ? t('cookies.saving') : t('cookies.save'),
              )
              : null,
          ),
        ),
      )
    }

    /** 自绘开关：禁用时保留开/关形态，只降低不透明度。 */
    function Toggle({ checked, disabled, label, onChange }) {
      return h('button', {
        type: 'button',
        role: 'switch',
        className: `mtd-toggle${checked ? ' on' : ''}`,
        'aria-checked': checked,
        'aria-label': label,
        disabled,
        onClick: () => {
          if (!disabled) onChange(!checked)
        },
      })
    }

    const THRESHOLD_UNIT_BYTES = { KB: 1024, MB: 1024 * 1024, GB: 1024 * 1024 * 1024 }

    /** 并发限制数（连接数 = 任务数 × 线程数）的候选值，默认 16，上限 128。 */
    const CONCURRENCY_OPTIONS = ['1', '2', '4', '6', '8', '12', '16', '24', '32', '48', '64', '96', '128']

    /** 三种查看方式；越靠后信息越多（full 额外画进度曲线）。 */
    const VIEW_MODES = ['basic', 'detailed', 'full']
    const VIEW_STORAGE_KEY = 'mtd.viewMode'

    function readViewMode() {
      try {
        const stored = window.localStorage.getItem(VIEW_STORAGE_KEY)
        return VIEW_MODES.includes(stored) ? stored : 'detailed'
      } catch {
        return 'detailed'
      }
    }

    function writeViewMode(mode) {
      try {
        window.localStorage.setItem(VIEW_STORAGE_KEY, mode)
      } catch {
        /* 隐私模式下 localStorage 可能不可写，视图切换仍然生效 */
      }
    }

    function pickThresholdUnit(bytes) {
      if (bytes >= THRESHOLD_UNIT_BYTES.GB) return 'GB'
      if (bytes >= THRESHOLD_UNIT_BYTES.MB) return 'MB'
      return 'KB'
    }

    function thresholdDisplay(bytes, unit) {
      const value = bytes / THRESHOLD_UNIT_BYTES[unit]
      return String(Math.round(value * 1000) / 1000)
    }

    function pickMinThreadUnit(bytes) {
      return bytes >= THRESHOLD_UNIT_BYTES.MB ? 'MB' : 'KB'
    }

    function DownloaderPanel({ t, defaults }) {
      const [error, setError] = React.useState('')
      const [url, setUrl] = React.useState('')
      const [directory, setDirectory] = React.useState('')
      const [threads, setThreads] = React.useState(String(defaults.threads || 4))
      // 用户手动改过线程数后，就不再被 Host 的默认值覆盖。
      const [threadsTouched, setThreadsTouched] = React.useState(false)
      const [busy, setBusy] = React.useState(false)
      const [picking, setPicking] = React.useState(false)
      // 目录选择走 DSH 的 directoryPicker：native 才有按钮，否则只提示直接输入路径。
      const [pickerNative, setPickerNative] = React.useState(null)
      const [pickerHint, setPickerHint] = React.useState(false)
      /** 列表查看方式：basic / detailed / full；记在浏览器里，换页不丢。 */
      const [view, setView] = React.useState(() => readViewMode())
      const [threshold, setThreshold] = React.useState('')
      const [thresholdUnit, setThresholdUnit] = React.useState('MB')
      const [minThread, setMinThread] = React.useState('')
      const [minThreadUnit, setMinThreadUnit] = React.useState('MB')
      const [silentEnabled, setSilentEnabled] = React.useState(true)
      const [minThreadEnabled, setMinThreadEnabled] = React.useState(true)
      const [autoThreads, setAutoThreads] = React.useState(true)
      const [fingerprintResume, setFingerprintResume] = React.useState(true)
      const [stallWatchdog, setStallWatchdog] = React.useState(true)
      const [agentAutonomy, setAgentAutonomy] = React.useState(false)
      const [dohEnabled, setDohEnabled] = React.useState(false)
      const [dohProvider, setDohProvider] = React.useState('alidns')
      const [dohConfirm, setDohConfirm] = React.useState(false)
      const [githubEnabled, setGithubEnabled] = React.useState(false)
      const [rate, setRate] = React.useState('0')
      const [concurrency, setConcurrency] = React.useState('16')
      const [loadAdaptive, setLoadAdaptive] = React.useState(true)
      const [siteAdaptive, setSiteAdaptive] = React.useState(true)
      const [headersText, setHeadersText] = React.useState('')
      const [checksumAlgorithm, setChecksumAlgorithm] = React.useState('sha256')
      const [checksum, setChecksum] = React.useState('')
      const [batch, setBatch] = React.useState('')
      const [refererPresets, setRefererPresets] = React.useState(true)
      /** Cookie 管理：手动填写弹窗 + 已保存站点清单（只含域名/名字，值在 Host）。 */
      const [cookieSites, setCookieSites] = React.useState([])
      const [cookieDialogOpen, setCookieDialogOpen] = React.useState(false)
      /** 没有地址时的就地提示：不靠禁用按钮表达「缺什么」，而是点下去明确告诉用户。 */
      const [cookieNote, setCookieNote] = React.useState('')

      const urlRef = React.useRef(null)
      const downloads = useDownloads((message) => setError(fill(t('error.request'), { message })))

      const meta = downloads.meta
      // 线程默认值以 Host 配置为准（cordis.patch.yml 里可以不是 4）。
      const defaultThreads = meta !== null && Number(meta.defaultThreads) > 0
        ? Math.round(Number(meta.defaultThreads))
        : (Number(defaults.threads) || 4)
      const threadOptions = [...new Set([1, 2, 3, 4, 6, 8, 12, 16, defaultThreads])]
        .sort((left, right) => left - right)
        .map(String)
      React.useEffect(() => {
        if (threadsTouched) return
        setThreads(String(defaultThreads))
      }, [defaultThreads, threadsTouched])
      const largeFileBytes = meta === null
        ? undefined
        : meta.largeFileBytes !== undefined
          ? meta.largeFileBytes
          : meta.largeFileMb !== undefined
            ? meta.largeFileMb * 1024 * 1024
            : undefined
      React.useEffect(() => {
        if (largeFileBytes === undefined) return
        const unit = pickThresholdUnit(largeFileBytes)
        setThresholdUnit(unit)
        setThreshold(thresholdDisplay(largeFileBytes, unit))
      }, [largeFileBytes])
      const minThreadBytes = meta === null
        ? undefined
        : meta.minThreadBytes !== undefined
          ? meta.minThreadBytes
          : meta.minThreadMb !== undefined
            ? meta.minThreadMb * 1024 * 1024
            : undefined
      React.useEffect(() => {
        if (minThreadBytes === undefined) return
        const unit = pickMinThreadUnit(minThreadBytes)
        setMinThreadUnit(unit)
        setMinThread(thresholdDisplay(minThreadBytes, unit))
      }, [minThreadBytes])

      React.useEffect(() => {
        if (meta !== null && meta.silentEnabled !== undefined) setSilentEnabled(Boolean(meta.silentEnabled))
      }, [meta === null ? undefined : meta.silentEnabled])
      React.useEffect(() => {
        if (meta !== null && meta.minThreadEnabled !== undefined) setMinThreadEnabled(Boolean(meta.minThreadEnabled))
      }, [meta === null ? undefined : meta.minThreadEnabled])
      React.useEffect(() => {
        if (meta !== null && meta.autoThreads !== undefined) setAutoThreads(Boolean(meta.autoThreads))
      }, [meta === null ? undefined : meta.autoThreads])
      React.useEffect(() => {
        if (meta !== null && meta.fingerprintResume !== undefined) setFingerprintResume(Boolean(meta.fingerprintResume))
      }, [meta === null ? undefined : meta.fingerprintResume])
      React.useEffect(() => {
        if (meta !== null && meta.stallWatchdog !== undefined) setStallWatchdog(Boolean(meta.stallWatchdog))
      }, [meta === null ? undefined : meta.stallWatchdog])
      React.useEffect(() => {
        if (meta !== null && meta.agentAutonomy !== undefined) setAgentAutonomy(Boolean(meta.agentAutonomy))
      }, [meta === null ? undefined : meta.agentAutonomy])
      React.useEffect(() => {
        if (meta !== null && meta.dohEnabled !== undefined) setDohEnabled(Boolean(meta.dohEnabled))
      }, [meta === null ? undefined : meta.dohEnabled])
      React.useEffect(() => {
        if (meta !== null && meta.dohProvider !== undefined) setDohProvider(meta.dohProvider)
      }, [meta === null ? undefined : meta.dohProvider])
      React.useEffect(() => {
        if (meta !== null && meta.githubEnabled !== undefined) setGithubEnabled(Boolean(meta.githubEnabled))
      }, [meta === null ? undefined : meta.githubEnabled])
      React.useEffect(() => {
        if (meta !== null && meta.refererPresets !== undefined) setRefererPresets(Boolean(meta.refererPresets))
      }, [meta === null ? undefined : meta.refererPresets])
      React.useEffect(() => {
        if (meta !== null && meta.loadAdaptive !== undefined) setLoadAdaptive(Boolean(meta.loadAdaptive))
      }, [meta === null ? undefined : meta.loadAdaptive])
      React.useEffect(() => {
        if (meta !== null && meta.siteAdaptive !== undefined) setSiteAdaptive(Boolean(meta.siteAdaptive))
      }, [meta === null ? undefined : meta.siteAdaptive])
      React.useEffect(() => {
        if (meta !== null && meta.rateLimitBytes !== undefined) setRate(String(Math.round(meta.rateLimitBytes / 1024)))
      }, [meta === null ? undefined : meta.rateLimitBytes])
      React.useEffect(() => {
        if (meta === null) return
        const limit = meta.maxConnections !== undefined ? meta.maxConnections : meta.maxConcurrent
        if (limit !== undefined) setConcurrency(String(limit))
      }, [meta === null ? undefined : meta.maxConnections, meta === null ? undefined : meta.maxConcurrent])
      const tasks = downloads.tasks
      const resources = meta !== null && meta.resources !== undefined ? meta.resources : null
      const sites = meta !== null && Array.isArray(meta.sites) ? meta.sites : []
      const effectiveConnections = meta !== null && meta.effectiveConnections !== undefined
        ? meta.effectiveConnections
        : meta !== null && meta.maxConnections !== undefined
          ? meta.maxConnections
          : Number(concurrency) || 0
      const active = tasks.filter((task) => task.status === 'downloading' || task.status === 'probing' || task.status === 'queued').length
      const finished = tasks.filter((task) => task.status === 'completed').length
      const speed = tasks.reduce((sum, task) => sum + (task.status === 'downloading' ? task.speed : 0), 0)
      // 面板整体 ETA：只统计正在下载的任务，大小未知的任务不计入。
      const remainingBytes = tasks.reduce((sum, task) => (
        task.status === 'downloading' && task.totalBytes > 0
          ? sum + Math.max(0, task.totalBytes - task.receivedBytes)
          : sum
      ), 0)
      const etaSeconds = meta !== null && Number(meta.etaSeconds) > 0
        ? Math.round(Number(meta.etaSeconds))
        : speed > 0 && remainingBytes > 0
          ? Math.max(1, Math.round(remainingBytes / speed))
          : 0
      const thresholdBytes = largeFileBytes !== undefined ? largeFileBytes : 16 * 1024 * 1024
      // 批量 URL 的行数用于面板上的 n/20 计数；超过上限时计数变红，提交时也会拦下。
      const batchLineCount = batch.split(/\r?\n/).filter((line) => line.trim() !== '').length

      // 只问一次能力：有原生目录对话框才显示「选择…」，否则直接提示手填路径。
      React.useEffect(() => {
        let alive = true
        void (async () => {
          try {
            const result = await call(`${API}/pick-directory`, { probe: true })
            if (alive) setPickerNative(result.available === true)
          } catch {
            if (alive) setPickerNative(false)
          }
        })()
        return () => {
          alive = false
        }
      }, [])

      const browse = async () => {
        if (picking) return
        if (pickerNative !== true) {
          setPickerHint(true)
          return
        }
        setPicking(true)
        setPickerHint(false)
        try {
          const result = await call(`${API}/pick-directory`, {})
          if (result.ok === false && typeof result.error === 'string' && result.error !== '') {
            setError(fill(t('error.pick'), { message: result.error }))
            return
          }
          if (typeof result.path === 'string' && result.path !== '') setDirectory(result.path)
        } catch (failure) {
          setPickerHint(true)
          setError(fill(t('error.pick'), { message: failure instanceof Error ? failure.message : String(failure) }))
        } finally {
          setPicking(false)
        }
      }

      /** 宽松解析：允许裸域名（缺协议时按 https 补），只有真的什么都没有才返回 ''。 */
      const cookieTarget = () => {
        const value = url.trim()
        if (value === '') return ''
        for (const candidate of [value, `https://${value}`]) {
          try {
            const parsed = new URL(candidate)
            if (parsed.hostname !== '') return parsed.hostname
          } catch {
            // 换一种写法再试
          }
        }
        return ''
      }

      /** 已保存站点清单：面板显示当前地址命中的 Cookie 名字与条数。 */
      const refreshCookieSites = React.useCallback(() => {
        call(`${API}/cookies/list`, {})
          .then((data) => setCookieSites(Array.isArray(data.sites) ? data.sites : []))
          .catch(() => setCookieSites([]))
      }, [])

      React.useEffect(() => {
        refreshCookieSites()
      }, [refreshCookieSites])

      /** 当前地址命中的已保存站点：精确主机优先，其次父域（与 Host 的发送规则一致）。 */
      const storedCookie = (() => {
        const host = cookieTarget()
        if (host === '') return null
        return cookieSites.find((site) => site.host === host || host.endsWith(`.${site.host}`)) ?? null
      })()

      const openCookieDialog = () => {
        setCookieNote('')
        setCookieDialogOpen(true)
      }

      /** 只清当前地址命中的那个站点；没有可解析地址时就地提示，而不是静默失败。 */
      const clearHostCookies = async () => {
        const host = cookieTarget()
        if (host === '') {
          setCookieNote(t('cookies.needUrl'))
          urlRef.current?.focus()
          return
        }
        setCookieNote('')
        try {
          await call(`${API}/cookies/remove`, { host })
          refreshCookieSites()
          downloads.refresh()
        } catch (failure) {
          setError(fill(t('error.cookies'), { message: failure instanceof Error ? failure.message : String(failure) }))
        }
      }

      const submit = async (event) => {
        event.preventDefault()
        const batchLines = batch.split(/\r?\n/).map((line) => line.trim()).filter((line) => line !== '')
        const targets = batchLines.length > 0 ? batchLines : (url.trim() === '' ? [] : [url.trim()])
        if (targets.length === 0 || busy) return
        if (targets.length > 20) {
          setError(t('form.batchTooMany'))
          return
        }
        setBusy(true)
        setError('')
        try {
          const headers = parseHeaders()
          for (const target of targets) {
            await call(`${API}/add`, {
              url: target,
              directory: directory.trim(),
              threads: Number(threads),
              headers,
              checksum: targets.length === 1 && checksum.trim() !== ''
                ? { algorithm: checksumAlgorithm, value: checksum.trim() }
                : undefined,
              origin: 'user',
            })
          }
          setUrl('')
          setBatch('')
          downloads.refresh()
          refreshSummary()
        } catch (failure) {
          setError(fill(t('error.add'), { message: failure instanceof Error ? failure.message : String(failure) }))
        } finally {
          setBusy(false)
        }
      }

      const parseHeaders = () => {
        const headers = {}
        for (const line of headersText.split(/\r?\n/)) {
          const index = line.indexOf(':')
          if (index <= 0) continue
          const key = line.slice(0, index).trim()
          const value = line.slice(index + 1).trim()
          if (key !== '' && value !== '') headers[key] = value
        }
        return headers
      }

      const saveRate = async () => {
        const kb = Math.round(Number(rate))
        if (!Number.isFinite(kb) || kb < 0 || kb > 1024 * 1024) {
          setError(t('settings.invalid'))
          return
        }
        await saveFlags({ rateLimitBytes: kb * 1024 })
      }

      const saveConcurrency = async (value) => {
        setConcurrency(value)
        await saveFlags({ maxConnections: Number(value) })
      }

      const requestDohToggle = (next) => {
        if (next) {
          setDohConfirm(true)
          return
        }
        setDohEnabled(false)
        void saveFlags({ dohEnabled: false })
      }

      const confirmDoh = () => {
        setDohConfirm(false)
        setDohEnabled(true)
        void saveFlags({ dohEnabled: true, dohProvider })
      }

      const changeDohProvider = (next) => {
        setDohProvider(next)
        if (dohEnabled) void saveFlags({ dohProvider: next })
      }

      const saveThreshold = async () => {
        const value = Number.parseFloat(threshold)
        const bytes = Math.round(value * THRESHOLD_UNIT_BYTES[thresholdUnit])
        if (!Number.isFinite(bytes) || bytes < 1024 || bytes > 10 * 1024 * 1024 * 1024) {
          setError(t('settings.invalid'))
          return
        }
        if (largeFileBytes !== undefined && bytes === largeFileBytes) return
        try {
          await call(`${API}/settings`, { largeFileBytes: bytes })
          setError('')
          downloads.refresh()
        } catch (failure) {
          setError(fill(t('error.control'), { message: failure instanceof Error ? failure.message : String(failure) }))
        }
      }

      const switchThresholdUnit = (next) => {
        if (next === thresholdUnit) return
        const value = Number.parseFloat(threshold)
        if (Number.isFinite(value)) {
          const bytes = value * THRESHOLD_UNIT_BYTES[thresholdUnit]
          setThreshold(String(Math.round((bytes / THRESHOLD_UNIT_BYTES[next]) * 1000) / 1000))
        }
        setThresholdUnit(next)
      }

      const saveMinThread = async () => {
        const value = Number.parseFloat(minThread)
        const bytes = Math.round((Number.isFinite(value) ? value : 0) * THRESHOLD_UNIT_BYTES[minThreadUnit])
        if (!Number.isFinite(bytes) || bytes < 0 || bytes > 10 * 1024 * 1024 * 1024) {
          setError(t('settings.minThreadInvalid'))
          return
        }
        if (minThreadBytes !== undefined && bytes === minThreadBytes) return
        try {
          await call(`${API}/settings`, { minThreadBytes: bytes })
          setError('')
          downloads.refresh()
        } catch (failure) {
          setError(fill(t('error.control'), { message: failure instanceof Error ? failure.message : String(failure) }))
        }
      }

      const control = async (id, action) => {
        setBusy(true)
        setError('')
        try {
          await call(`${API}/control`, { id, action })
          downloads.refresh()
          refreshSummary()
        } catch (failure) {
          setError(fill(t('error.control'), { message: failure instanceof Error ? failure.message : String(failure) }))
        } finally {
          setBusy(false)
        }
      }

      const saveFlags = async (patch) => {
        try {
          await call(`${API}/settings`, patch)
          setError('')
          downloads.refresh()
        } catch (failure) {
          setError(fill(t('error.control'), { message: failure instanceof Error ? failure.message : String(failure) }))
          downloads.refresh()
        }
      }

      const switchMinThreadUnit = (next) => {
        if (next === minThreadUnit) return
        const value = Number.parseFloat(minThread)
        if (Number.isFinite(value)) {
          const bytes = value * THRESHOLD_UNIT_BYTES[minThreadUnit]
          setMinThread(String(Math.round((bytes / THRESHOLD_UNIT_BYTES[next]) * 1000) / 1000))
        }
        setMinThreadUnit(next)
      }

      const defaultDirectory = meta?.directory || defaults.directory || ''
      const settingsLocked = agentAutonomy

      /** 设置分组：一个标题 + 若干设置行，收起时只显示标题与摘要。 */
      const settingGroup = (title, ...rows) => h(
        'section',
        { className: 'mtd-setting-group' },
        h('h3', { className: 'mtd-setting-group-title' }, title),
        ...rows,
      )
      const rateKb = Math.round(Number(rate))
      const settingsSummary = fill(t('settings.summary'), {
        connections: String(effectiveConnections),
        rate: Number.isFinite(rateKb) && rateKb > 0 ? fill(t('settings.rateValue'), { kb: String(rateKb) }) : t('settings.unlimited'),
        threshold: silentEnabled ? `${threshold === '' ? '–' : threshold} ${thresholdUnit}` : t('settings.silentOff'),
        doh: dohEnabled ? t('settings.dohOn') : t('settings.dohOff'),
      })

      return h(
        'div',
        { className: 'mtd-page' },
        h(
          'div',
          { className: 'mtd-scroll' },
          h(
            'div',
            { className: 'mtd-content' },
            h(
              'header',
              { className: 'mtd-head' },
              h('h1', { className: 'mtd-title' }, t('title')),
              h('span', { className: 'mtd-sub' }, t('subtitle')),
              defaultDirectory !== '' ? h('span', { className: 'mtd-dir', title: defaultDirectory }, fill(t('directory'), { directory: defaultDirectory })) : null,
            ),
            error !== '' && downloads.error === '' ? h('div', { className: 'mtd-banner', role: 'alert' }, error) : null,
            downloads.error !== '' ? h('div', { className: 'mtd-banner', role: 'alert' }, fill(t('error.request'), { message: downloads.error })) : null,
            h(
              'section',
              { className: 'mtd-card mtd-new' },
              h(
                'div',
                { className: 'mtd-card-head' },
                h('h2', { className: 'mtd-card-title' }, t('form.newTitle')),
                h(
                  'div',
                  { className: 'mtd-card-actions' },
                  storedCookie === null
                    ? null
                    : h(
                        'span',
                        { className: 'mtd-cookie-state', title: storedCookie.names.join(', ') },
                        (storedCookie.expired ?? []).length > 0
                          ? fill(t('cookies.storedExpired'), {
                              host: storedCookie.host,
                              count: storedCookie.count,
                              expired: (storedCookie.expired ?? []).length,
                            })
                          : fill(t('cookies.stored'), { host: storedCookie.host, count: storedCookie.count }),
                      ),
                  storedCookie === null
                    ? null
                    : h(
                        'button',
                        { type: 'button', className: 'mtd-btn mtd-btn-sm mtd-danger', onClick: clearHostCookies },
                        t('cookies.clear'),
                      ),
                  h(
                    'button',
                    {
                      type: 'button',
                      className: 'mtd-btn mtd-btn-sm mtd-btn-accent',
                      title: t('cookies.hint'),
                      onClick: openCookieDialog,
                    },
                    t('cookies.title'),
                  ),
                ),
              ),
              h(
                'form',
                { className: 'mtd-form', onSubmit: submit },
                h('input', {
                  className: 'mtd-input mtd-grow',
                  type: 'url',
                  required: true,
                  value: url,
                  ref: urlRef,
                  placeholder: t('form.urlPlaceholder'),
                  'aria-label': t('form.url'),
                  onChange: (event) => {
                    setUrl(event.target.value)
                    if (cookieNote !== '') setCookieNote('')
                  },
                }),
                h('input', {
                  className: 'mtd-input mtd-dirinput',
                  type: 'text',
                  value: directory,
                  placeholder: fill(t('form.directoryPlaceholder'), { directory: defaultDirectory }),
                  'aria-label': t('form.directory'),
                  onChange: (event) => {
                    setDirectory(event.target.value)
                    setPickerHint(false)
                  },
                }),
                pickerNative === true
                  ? h(
                      'button',
                      {
                        type: 'button',
                        className: 'mtd-btn',
                        disabled: picking,
                        title: t('form.browseTitle'),
                        onClick: browse,
                      },
                      picking ? '…' : t('form.browse'),
                    )
                  : null,
                h(
                  'select',
                  {
                    className: 'mtd-input mtd-select',
                    value: threads,
                    'aria-label': t('form.threads'),
                    onChange: (event) => {
                      setThreadsTouched(true)
                      setThreads(event.target.value)
                    },
                  },
                  threadOptions.map((value) =>
                    h('option', { key: value, value }, `${value} ${t('form.threads')}`),
                  ),
                ),
                h('button', { className: 'mtd-btn mtd-primary', type: 'submit', disabled: busy || (url.trim() === '' && batch.trim() === '') }, busy ? t('form.submitting') : t('form.submit')),
              ),
              pickerHint || pickerNative === false
                ? h('p', { className: 'mtd-hint', role: 'note' }, t('form.browseUnavailable'))
                : null,
              cookieNote !== '' ? h('p', { className: 'mtd-hint mtd-warn', role: 'alert' }, cookieNote) : null,
              h(
                'details',
                { className: 'mtd-advanced' },
                h(
                  'summary',
                  { className: 'mtd-advanced-head' },
                  h(
                    'span',
                    { className: 'mtd-advanced-chevron', 'aria-hidden': true },
                    h(
                      'svg',
                      { width: 10, height: 10, viewBox: '0 0 12 12', fill: 'none', focusable: 'false' },
                      h('path', {
                        d: 'M4 2 L8 6 L4 10',
                        stroke: 'currentColor',
                        strokeWidth: 1.8,
                        strokeLinecap: 'round',
                        strokeLinejoin: 'round',
                      }),
                    ),
                  ),
                  h('span', { className: 'mtd-advanced-title' }, t('form.advanced')),
                  h('span', { className: 'mtd-advanced-state' }, t('form.advancedState')),
                ),
                h(
                  'div',
                  { className: 'mtd-advanced-body' },
                  h(
                    'div',
                    { className: 'mtd-field' },
                    h('div', { className: 'mtd-field-head' }, h('span', { className: 'mtd-field-label' }, t('form.headers'))),
                    h('textarea', {
                      className: 'mtd-input mtd-advanced-text',
                      rows: 3,
                      value: headersText,
                      placeholder: t('form.headersPlaceholder'),
                      'aria-label': t('form.headers'),
                      onChange: (event) => setHeadersText(event.target.value),
                    }),
                    h('p', { className: 'mtd-field-hint' }, t('form.headersHint')),
                  ),
                  h(
                    'div',
                    { className: 'mtd-field' },
                    h(
                      'div',
                      { className: 'mtd-field-head' },
                      h('span', { className: 'mtd-field-label' }, t('form.checksum')),
                      h('span', { className: 'mtd-field-meta' }, t('form.checksumOptional')),
                    ),
                    h(
                      'div',
                      { className: 'mtd-checksum-row' },
                      h(
                        'select',
                        {
                          className: 'mtd-input mtd-checksum-select',
                          value: checksumAlgorithm,
                          'aria-label': t('form.checksumAlgorithm'),
                          onChange: (event) => setChecksumAlgorithm(event.target.value),
                        },
                        ['sha256', 'sha512', 'sha1', 'md5', 'crc32'].map((algorithm) =>
                          h('option', { key: algorithm, value: algorithm }, algorithm.toUpperCase()),
                        ),
                      ),
                      h('input', {
                        className: 'mtd-input mtd-checksum-value',
                        type: 'text',
                        value: checksum,
                        placeholder: fill(t('form.checksumPlaceholder'), {
                          bits: { md5: 32, sha1: 40, sha256: 64, sha512: 128, crc32: 8 }[checksumAlgorithm],
                        }),
                        'aria-label': t('form.checksumValue'),
                        onChange: (event) => setChecksum(event.target.value),
                      }),
                    ),
                    h('p', { className: 'mtd-field-hint' }, t('form.checksumHint')),
                  ),
                  h(
                    'div',
                    { className: 'mtd-field' },
                    h(
                      'div',
                      { className: 'mtd-field-head' },
                      h('span', { className: 'mtd-field-label' }, t('form.batch')),
                      h(
                        'span',
                        { className: `mtd-field-meta${batchLineCount > 20 ? ' mtd-warn' : ''}` },
                        fill(t('form.batchCount'), { count: batchLineCount }),
                      ),
                    ),
                    h('textarea', {
                      className: 'mtd-input mtd-advanced-text',
                      rows: 3,
                      value: batch,
                      placeholder: t('form.batchPlaceholder'),
                      'aria-label': t('form.batch'),
                      onChange: (event) => setBatch(event.target.value),
                    }),
                    h('p', { className: 'mtd-field-hint' }, t('form.batchHint')),
                  ),
                ),
              ),
            ),
            h(
              'details',
              { className: 'mtd-card mtd-settings' },
              h(
                'summary',
                { className: 'mtd-settings-head' },
                h(
                  'span',
                  { className: 'mtd-settings-chevron', 'aria-hidden': true },
                  h(
                    'svg',
                    { width: 10, height: 10, viewBox: '0 0 12 12', fill: 'none', focusable: 'false' },
                    h('path', {
                      d: 'M4 2 L8 6 L4 10',
                      stroke: 'currentColor',
                      strokeWidth: 1.8,
                      strokeLinecap: 'round',
                      strokeLinejoin: 'round',
                    }),
                  ),
                ),
                h('span', { className: 'mtd-settings-title' }, t('settings.title')),
                h('span', { className: 'mtd-settings-summary' }, settingsSummary),
              ),
              h(
                'div',
                { className: 'mtd-settings-body' },
                settingGroup(
                  t('settings.group.connection'),
                  h(
                    'div',
                    { className: 'mtd-setting-row' },
                    h('span', { className: 'mtd-setting-label' }, t('settings.concurrency')),
                    h(
                      'select',
                      {
                        className: 'mtd-input mtd-select',
                        value: concurrency,
                        'aria-label': t('settings.concurrency'),
                        onChange: (event) => void saveConcurrency(event.target.value),
                      },
                      [...new Set(CONCURRENCY_OPTIONS.concat(concurrency))].sort((left, right) => Number(left) - Number(right)).map((value) => h('option', { key: value, value }, value)),
                    ),
                    h('span', { className: 'mtd-setting-hint' }, t('settings.concurrencyHint')),
                  ),
                  h(
                    'div',
                    { className: 'mtd-setting-row' },
                    h('span', { className: 'mtd-setting-label' }, t('settings.rate')),
                    h('input', {
                      id: 'mtd-rate',
                      className: 'mtd-input mtd-threshold',
                      type: 'text',
                      inputMode: 'numeric',
                      value: rate,
                      'aria-label': t('settings.rate'),
                      onChange: (event) => setRate(event.target.value),
                      onBlur: saveRate,
                      onKeyDown: (event) => {
                        if (event.key !== 'Enter') return
                        event.preventDefault()
                        void saveRate()
                        event.currentTarget.blur()
                      },
                    }),
                    h('span', { className: 'mtd-setting-hint' }, t('settings.rateHint')),
                  ),
                  h(
                    'div',
                    { className: 'mtd-setting-row' },
                    h(
                      'label',
                      { className: 'mtd-switch-row' },
                      h(Toggle, {
                        checked: loadAdaptive,
                        label: t('settings.loadAdaptive'),
                        onChange: (next) => {
                          setLoadAdaptive(next)
                          void saveFlags({ loadAdaptive: next })
                        },
                      }),
                      h('span', null, t('settings.loadAdaptive')),
                    ),
                    h('span', { className: 'mtd-setting-hint' }, loadAdaptive ? t('settings.loadAdaptiveHint') : t('settings.loadAdaptiveOffHint')),
                  ),
                ),
                settingGroup(
                  t('settings.group.download'),
                  h(
                    'div',
                    { className: 'mtd-setting-row' },
                    h(
                      'label',
                      { className: 'mtd-switch-row' },
                      h(Toggle, {
                        checked: autoThreads,
                        label: t('settings.autoThreads'),
                        onChange: (next) => {
                          setAutoThreads(next)
                          void saveFlags({ autoThreads: next })
                        },
                      }),
                      h('span', null, t('settings.autoThreads')),
                    ),
                    h('span', { className: 'mtd-setting-hint' }, autoThreads ? t('settings.autoThreadsHint') : t('settings.autoThreadsOffHint')),
                  ),
                  h(
                    'div',
                    { className: 'mtd-setting-row' },
                    h(
                      'label',
                      { className: 'mtd-switch-row' },
                      h(Toggle, {
                        checked: fingerprintResume,
                        label: t('settings.fingerprintResume'),
                        onChange: (next) => {
                          setFingerprintResume(next)
                          void saveFlags({ fingerprintResume: next })
                        },
                      }),
                      h('span', null, t('settings.fingerprintResume')),
                    ),
                    h('span', { className: 'mtd-setting-hint' }, fingerprintResume ? t('settings.fingerprintResumeHint') : t('settings.fingerprintResumeOffHint')),
                  ),
                  h(
                    'div',
                    { className: 'mtd-setting-row' },
                    h(
                      'label',
                      { className: 'mtd-switch-row' },
                      h(Toggle, {
                        checked: stallWatchdog,
                        label: t('settings.stallWatchdog'),
                        onChange: (next) => {
                          setStallWatchdog(next)
                          void saveFlags({ stallWatchdog: next })
                        },
                      }),
                      h('span', null, t('settings.stallWatchdog')),
                    ),
                    h('span', { className: 'mtd-setting-hint' }, stallWatchdog ? t('settings.stallWatchdogHint') : t('settings.stallWatchdogOffHint')),
                  ),
                ),
                settingGroup(
                  t('settings.group.agent'),
                  h(
                    'div',
                    { className: 'mtd-setting-row' },
                    h(
                      'label',
                      { className: 'mtd-switch-row' },
                      h(Toggle, {
                        checked: agentAutonomy,
                        disabled: false,
                        label: t('settings.agentAutonomy'),
                        onChange: (next) => {
                          setAgentAutonomy(next)
                          void saveFlags({ agentAutonomy: next })
                        },
                      }),
                      h('span', null, t('settings.agentAutonomy')),
                    ),
                    h('span', { className: 'mtd-setting-hint' }, agentAutonomy ? t('settings.agentOnHint') : t('settings.agentOffHint')),
                  ),
                  h(
                    'div',
                    { className: 'mtd-setting-row' },
                    h(
                      'label',
                      { className: 'mtd-switch-row' },
                      h(Toggle, {
                        checked: silentEnabled,
                        disabled: settingsLocked,
                        label: t('settings.threshold'),
                        onChange: (next) => {
                          setSilentEnabled(next)
                          void saveFlags({ silentEnabled: next })
                        },
                      }),
                      h('span', null, t('settings.threshold')),
                    ),
                    h('input', {
                      id: 'mtd-threshold',
                      className: 'mtd-input mtd-threshold',
                      type: 'text',
                      inputMode: 'decimal',
                      disabled: settingsLocked || !silentEnabled,
                      value: threshold,
                      'aria-label': t('settings.threshold'),
                      onChange: (event) => setThreshold(event.target.value),
                      onBlur: saveThreshold,
                      onKeyDown: (event) => {
                        if (event.key !== 'Enter') return
                        event.preventDefault()
                        void saveThreshold()
                        event.currentTarget.blur()
                      },
                    }),
                    h(
                      'select',
                      {
                        className: 'mtd-input mtd-unit',
                        disabled: settingsLocked || !silentEnabled,
                        value: thresholdUnit,
                        'aria-label': t('settings.unit'),
                        onChange: (event) => switchThresholdUnit(event.target.value),
                      },
                      h('option', { value: 'KB' }, 'KB'),
                      h('option', { value: 'MB' }, 'MB'),
                      h('option', { value: 'GB' }, 'GB'),
                    ),
                    h('span', { className: 'mtd-setting-hint' }, silentEnabled ? t('settings.thresholdHint') : t('settings.thresholdOffHint')),
                  ),
                  h(
                    'div',
                    { className: 'mtd-setting-row' },
                    h(
                      'label',
                      { className: 'mtd-switch-row' },
                      h(Toggle, {
                        checked: minThreadEnabled,
                        disabled: settingsLocked,
                        label: t('settings.minThread'),
                        onChange: (next) => {
                          setMinThreadEnabled(next)
                          void saveFlags({ minThreadEnabled: next })
                        },
                      }),
                      h('span', null, t('settings.minThread')),
                    ),
                    h('input', {
                      id: 'mtd-minthread',
                      className: 'mtd-input mtd-threshold',
                      type: 'text',
                      inputMode: 'numeric',
                      disabled: settingsLocked || !minThreadEnabled,
                      value: minThread,
                      'aria-label': t('settings.minThread'),
                      onChange: (event) => setMinThread(event.target.value),
                      onBlur: saveMinThread,
                      onKeyDown: (event) => {
                        if (event.key !== 'Enter') return
                        event.preventDefault()
                        void saveMinThread()
                        event.currentTarget.blur()
                      },
                    }),
                    h(
                      'select',
                      {
                        className: 'mtd-input mtd-unit',
                        disabled: settingsLocked || !minThreadEnabled,
                        value: minThreadUnit,
                        'aria-label': t('settings.unit'),
                        onChange: (event) => switchMinThreadUnit(event.target.value),
                      },
                      h('option', { value: 'KB' }, 'KB'),
                      h('option', { value: 'MB' }, 'MB'),
                    ),
                    h('span', { className: 'mtd-setting-hint' }, minThreadEnabled ? t('settings.minThreadHint') : t('settings.minThreadOffHint')),
                  ),
                ),
                settingGroup(
                  t('settings.group.network'),
                  h(
                    'div',
                    { className: 'mtd-setting-row' },
                    h(
                      'label',
                      { className: 'mtd-switch-row' },
                      h(Toggle, {
                        checked: siteAdaptive,
                        label: t('settings.siteAdaptive'),
                        onChange: (next) => {
                          setSiteAdaptive(next)
                          void saveFlags({ siteAdaptive: next })
                        },
                      }),
                      h('span', null, t('settings.siteAdaptive')),
                    ),
                    h('span', { className: 'mtd-setting-hint' }, siteAdaptive ? t('settings.siteAdaptiveHint') : t('settings.siteAdaptiveOffHint')),
                  ),
                  h(
                    'div',
                    { className: 'mtd-setting-row' },
                    h(
                      'label',
                      { className: 'mtd-switch-row' },
                      h(Toggle, {
                        checked: dohEnabled,
                        label: t('settings.doh'),
                        onChange: requestDohToggle,
                      }),
                      h('span', null, t('settings.doh')),
                    ),
                    h(
                      'select',
                      {
                        className: 'mtd-input mtd-select',
                        value: dohProvider,
                        disabled: !dohEnabled,
                        'aria-label': t('settings.dohProvider'),
                        onChange: (event) => changeDohProvider(event.target.value),
                      },
                      h('option', { value: 'cloudflare' }, 'Cloudflare'),
                      h('option', { value: 'alidns' }, 'AliDNS'),
                      h('option', { value: 'tencent' }, 'Tencent'),
                    ),
                    h('span', { className: 'mtd-setting-hint' }, t('settings.dohHint')),
                  ),
                  h(
                    'div',
                    { className: 'mtd-setting-row' },
                    h(
                      'label',
                      { className: 'mtd-switch-row' },
                      h(Toggle, {
                        checked: githubEnabled,
                        label: t('settings.github'),
                        onChange: (next) => {
                          setGithubEnabled(next)
                          void saveFlags({ githubEnabled: next })
                        },
                      }),
                      h('span', null, t('settings.github')),
                    ),
                    h('span', { className: 'mtd-setting-hint' }, t('settings.githubHint')),
                  ),
                  h(
                    'div',
                    { className: 'mtd-setting-row' },
                    h(
                      'label',
                      { className: 'mtd-switch-row' },
                      h(Toggle, {
                        checked: refererPresets,
                        label: t('settings.refererPresets'),
                        onChange: (next) => {
                          setRefererPresets(next)
                          void saveFlags({ refererPresets: next })
                        },
                      }),
                      h('span', null, t('settings.refererPresets')),
                    ),
                    h('span', { className: 'mtd-setting-hint' }, t('settings.refererPresetsHint')),
                  ),
                ),
              ),
            ),
            h(
              'div',
              { className: 'mtd-toolbar' },
              h(
                'div',
                { className: 'mtd-stats' },
                h('span', null, `${t('stats.active')} `, h('b', null, String(active))),
                h('span', null, `${t('stats.finished')} `, h('b', null, String(finished))),
                h('span', null, `${t('stats.speed')} `, h('b', null, formatSpeed(speed))),
                etaSeconds > 0 ? h('span', null, `${t('stats.eta')} `, h('b', null, formatEta(etaSeconds))) : null,
                h('span', null, `${t('stats.connections')} `, h('b', null, `${meta === null || meta.activeConnections === undefined ? 0 : meta.activeConnections}/${effectiveConnections}`)),
                resources === null
                  ? null
                  : h(
                      'span',
                      { title: t('stats.effective') },
                      `${t('stats.load')} `,
                      h(
                        'b',
                        null,
                        [
                          resources.cpuPct === null || resources.cpuPct === undefined ? 'CPU –' : `CPU ${resources.cpuPct}%`,
                          resources.memoryPct === null || resources.memoryPct === undefined ? null : fill(t('stats.memory'), { percent: resources.memoryPct }),
                          resources.enabled === false ? null : t(`load.level.${resources.level ?? 'normal'}`),
                        ].filter(Boolean).join(' · '),
                      ),
                    ),
              ),
              h(
                'div',
                { className: 'mtd-seg', role: 'group', 'aria-label': t('view.label') },
                h('span', { className: 'mtd-seg-label' }, t('view.label')),
                VIEW_MODES.map((mode) =>
                  h(
                    'button',
                    {
                      key: mode,
                      type: 'button',
                      className: `mtd-seg-btn${view === mode ? ' on' : ''}`,
                      'aria-pressed': view === mode,
                      onClick: () => {
                        setView(mode)
                        writeViewMode(mode)
                      },
                    },
                    t(`view.${mode}`),
                  ),
                ),
              ),
            ),
            sites.length === 0
              ? null
              : h(
                  'div',
                  { className: 'mtd-card mtd-sites' },
                  h('div', { className: 'mtd-sites-title' }, t('site.title')),
                  sites.map((site) => {
                    const cooldown = Math.max(0, Math.ceil(((site.cooldownUntil ?? 0) - Date.now()) / 1000))
                    return h(
                      'div',
                      { className: 'mtd-site-row', key: site.key },
                      h('span', { className: 'mtd-site-key' }, site.key),
                      h('span', { className: `mtd-chip ${cooldown > 0 ? 'paused' : 'downloading'}` }, `L${site.level}`),
                      h('span', null, fill(t('site.connections'), { count: site.connections })),
                      site.rateBytes > 0 ? h('span', null, formatSpeed(site.rateBytes)) : null,
                      cooldown > 0 ? h('span', null, fill(t('site.cooldown'), { seconds: cooldown })) : null,
                      h('span', { className: 'mtd-site-note' }, fill(t('site.note'), { status: site.lastStatus, signals: site.signals })),
                    )
                  }),
                ),
            tasks.length === 0
              ? h(
                  'div',
                  { className: 'mtd-card mtd-empty' },
                  h('div', { className: 'mtd-empty-title' }, downloads.loading ? '…' : t('empty.title')),
                  downloads.loading ? null : h('div', { className: 'mtd-empty-hint' }, t('empty.hint')),
                )
              : h(
                  'div',
                  { className: `mtd-list mtd-list-${view}` },
                  tasks.map((task) => h(TaskRow, { key: task.id, task, t, onControl: control, busy, thresholdBytes, view })),
                ),
          ),
        ),
        cookieDialogOpen
          ? h(CookieDialog, {
              t,
              defaultDomain: cookieTarget(),
              onClose: () => setCookieDialogOpen(false),
              onSaved: () => {
                refreshCookieSites()
                downloads.refresh()
              },
            })
          : null,
        dohConfirm
          ? h(
              'div',
              { className: 'mtd-modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': t('settings.dohRiskTitle') },
              h(
                'div',
                { className: 'mtd-modal-card' },
                h('div', { className: 'mtd-modal-head' }, h('span', { className: 'mtd-modal-title' }, t('settings.dohRiskTitle'))),
                h('div', { className: 'mtd-modal-body' }, h('div', { className: 'mtd-modal-note' }, t('settings.dohRiskText'))),
                h(
                  'div',
                  { className: 'mtd-modal-foot' },
                  h('span', { className: 'mtd-modal-path' }),
                  h('button', { type: 'button', className: 'mtd-btn', onClick: () => setDohConfirm(false) }, t('settings.cancel')),
                  h('button', { type: 'button', className: 'mtd-btn mtd-primary', onClick: confirmDoh }, t('settings.dohRiskConfirm')),
                ),
              ),
            )
          : null,
      )
    }

    /** 多任务时把一条进度条按任务大小裁成多段，各自填充，旁边显示聚合百分比。 */
    const DOCK_MAX_SEGMENTS = 8

    function dockSegments(tasks) {
      const items = tasks.map((task) => ({
        ...task,
        weight: task.totalBytes > 0 ? task.totalBytes : 1,
      }))
      if (items.length <= DOCK_MAX_SEGMENTS) return items
      const head = items.slice(0, DOCK_MAX_SEGMENTS - 1)
      const rest = items.slice(DOCK_MAX_SEGMENTS - 1)
      const weight = rest.reduce((sum, item) => sum + item.weight, 0)
      const received = rest.reduce(
        (sum, item) => sum + (item.totalBytes > 0 ? item.receivedBytes : item.progress * item.weight),
        0,
      )
      head.push({ id: '__rest', filename: '', weight, progress: weight > 0 ? received / weight : 0, rest: rest.length })
      return head
    }

    /** 宽箭头：收起/展开进度条共用。 */
    function DockChevron({ up }) {
      return h(
        'svg',
        {
          className: 'mtd-chevron',
          width: 18,
          height: 9,
          viewBox: '0 0 24 12',
          fill: 'none',
          'aria-hidden': true,
          focusable: 'false',
        },
        h('path', {
          d: up ? 'M2 10 L12 2 L22 10' : 'M2 2 L12 10 L22 2',
          stroke: 'currentColor',
          strokeWidth: 2.4,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
        }),
      )
    }

    /** 收起后的窄条：宽箭头 + 任务数 + 预估剩余，点击重新展开。 */
    function DockRestore({ t, count, percent, etaSeconds, onShow }) {
      const label = `${fill(t('dock.tasks'), { count })} · ${percent}%${etaSeconds > 0 ? ` · ${fill(t('task.eta'), { eta: formatEta(etaSeconds) })}` : ''}`
      return h(
        'button',
        {
          type: 'button',
          className: 'mtd-dock-restore',
          onClick: onShow,
          title: t('dock.show'),
          'aria-label': `${t('dock.show')}: ${label}`,
        },
        h(DockChevron, { up: true }),
        h('span', null, label),
      )
    }

    /** 对话输入框上方的常驻进度条：有未完成任务时出现，点击打开下载面板，右侧可收起。 */
    function DownloadDock({ t, onOpen }) {
      const summary = useSummary()
      const [hidden, setHidden] = React.useState(false)
      const tasks = summary.tasks.length > 0 ? summary.tasks : summary.top === null ? [] : [summary.top]

      React.useEffect(() => {
        if (summary.unfinished === 0) setHidden(false)
      }, [summary.unfinished])

      if (summary.unfinished <= 0 || tasks.length === 0) return null

      const total = summary.totalBytes
      const pct = total > 0
        ? Math.min(1, summary.receivedBytes / total)
        : tasks.reduce((sum, task) => sum + task.progress, 0) / tasks.length

      if (hidden) {
        return h(DockRestore, {
          t,
          count: summary.unfinished,
          percent: Math.round(pct * 100),
          etaSeconds: summary.etaSeconds,
          onShow: () => setHidden(false),
        })
      }

      const name = tasks.length > 1
        ? fill(t('dock.tasks'), { count: summary.unfinished })
        : tasks[0].filename !== ''
          ? tasks[0].filename
          : tasks[0].url
      const size = formatBytePair(summary.receivedBytes, summary.totalBytes)
      const meta = `${size} · ${Math.round(pct * 100)}%${summary.speed > 0 ? ` · ${formatSpeed(summary.speed)}` : ''}${summary.etaSeconds > 0 ? ` · ${fill(t('task.eta'), { eta: formatEta(summary.etaSeconds) })}` : ''}`
      const segments = dockSegments(tasks)

      return h(
        'div',
        { className: 'mtd-dock' },
        h(
          'button',
          {
            type: 'button',
            className: 'mtd-dock-main',
            onClick: onOpen,
            title: t('dock.open'),
            'aria-label': `${t('dock.open')}: ${name} ${meta}`,
          },
          h(
            'span',
            { className: 'mtd-dock-row' },
            h('span', { className: 'mtd-dock-name' }, name),
            h('span', { className: 'mtd-dock-meta' }, meta),
          ),
          h(
            'span',
            { className: 'mtd-dock-bar' },
            segments.map((segment) =>
              h(
                'span',
                {
                  key: segment.id,
                  className: 'mtd-dock-seg',
                  style: { flexGrow: segment.weight, flexBasis: 0 },
                  title: segment.rest !== undefined
                    ? fill(t('dock.rest'), { count: segment.rest })
                    : `${segment.filename} ${Math.round(segment.progress * 100)}%`,
                },
                h('span', {
                  className: 'mtd-dock-seg-fill',
                  style: { width: `${Math.max(0, Math.min(100, segment.progress * 100))}%` },
                }),
              ),
            ),
          ),
        ),
        h(
          'button',
          {
            type: 'button',
            className: 'mtd-dock-hide',
            onClick: () => setHidden(true),
            title: t('dock.hide'),
            'aria-label': t('dock.hide'),
          },
          h(DockChevron, { up: false }),
        ),
      )
    }

    function PanelIcon({ size, active, t }) {
      const edge = typeof size === 'number' && size > 0 ? size : 20
      const count = useSummary().unfinished
      const nodeRef = React.useRef(null)
      // row：钉子侧边栏行右端；corner：行定位不可用时退回图标角标，保证数字不会消失。
      const [placement, setPlacement] = React.useState('row')
      const label = count > 0 ? fill(t('badge.unfinished'), { count }) : t('title')

      React.useEffect(() => {
        if (count <= 0) return undefined
        const node = nodeRef.current
        if (node === null || node === undefined || typeof node.closest !== 'function') return undefined

        const measure = () => {
          const row = node.closest('button')
          if (row === null) {
            setPlacement('corner')
            return
          }
          let positioned = false
          try {
            positioned = typeof window.getComputedStyle === 'function' && window.getComputedStyle(row).position !== 'static'
          } catch {
            positioned = false
          }
          setPlacement(positioned && row.clientWidth >= 120 ? 'row' : 'corner')
        }

        measure()
        const row = node.closest('button')
        let observer
        if (row !== null && typeof ResizeObserver === 'function') {
          observer = new ResizeObserver(measure)
          observer.observe(row)
        }
        return () => {
          if (observer !== undefined) observer.disconnect()
        }
      }, [count])

      const corner = placement === 'corner'

      return h(
        'span',
        {
          ref: nodeRef,
          className: `mtd-icon${corner ? ' mtd-icon-corner' : ''}`,
          style: { width: edge, height: edge },
          role: 'img',
          'aria-label': label,
          title: label,
        },
        h(
          'svg',
          {
            width: edge,
            height: edge,
            viewBox: '0 0 64 64',
            fill: 'none',
            stroke: 'currentColor',
            strokeWidth: active ? 5 : 4.5,
            strokeLinecap: 'round',
            strokeLinejoin: 'round',
            'aria-hidden': true,
            style: { display: 'block', opacity: active ? 1 : 0.85 },
          },
          h('path', { d: 'M32 13v25' }),
          h('path', { d: 'M21 29l11 11 11-11' }),
          h('path', { d: 'M16 45v4a3 3 0 0 0 3 3h26a3 3 0 0 0 3-3v-4' }),
        ),
        count > 0
          ? h(
              'span',
              { className: `mtd-badge${corner ? ' mtd-badge-corner' : ''}`, 'aria-hidden': true },
              count > 9 ? '9+' : String(count),
            )
          : null,
      )
    }

    return {
      name: 'dsh-multithread-downloader',
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => {
          const style = document.createElement('style')
          style.dataset.plugin = 'multithread-downloader'
          style.textContent = CSS
          document.head.appendChild(style)
          return () => {
            style.remove()
          }
        }, 'multithread-downloader: styles')

        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'multithread-downloader: dictionaries')

        const t = ctx.locale.bind(NS)
        const Plugin = () => h(DownloaderPanel, { t, defaults: { threads: 4 } })

        ctx.slots.inject('main', () =>
          ctx.slots.register({ name: 'main', key: 'multithread-downloader', locale: NS }, Plugin),
        )
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            { name: 'sidebar.panellist', id: 'multithread-downloader', order: 12, label: () => t('title'), locale: NS },
            (props) => h(PanelIcon, { size: props.size, active: props.active, t }),
          ),
        )

        const openPanel = () => {
          const layout = ctx.get('layout')
          if (layout !== null && layout !== undefined && typeof layout.selectPanel === 'function') {
            layout.selectPanel('multithread-downloader')
          }
        }
        ctx.slots.inject('conversation.input.dock', () =>
          ctx.slots.register(
            {
              name: 'conversation.input.dock',
              id: 'multithread-downloader-dock',
              order: 20,
              label: () => t('dock.open'),
              locale: NS,
            },
            () => h(DownloadDock, { t, onOpen: openPanel }),
          ),
        )
      },
    }
  },
})
