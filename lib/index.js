/**
 * 可复用模块入口。
 *
 * 下载器的内部能力按用途拆成 9 个模块，其它插件或脚本可以直接
 * `import { ... } from 'dsh-multithread-downloader/lib'`（或按子路径导入），
 * 不需要启动下载器、也不需要 DSH 上下文：
 *
 * - `doh`      DNS over HTTPS 解析（A/AAAA/CNAME/TXT…、undici dispatcher）
 * - `net`      URL 校验、请求头规范化、跟随重定向、HEAD/Range 探测、指纹比较
 * - `files`    下载目录解析、文件名规范化、同名避让、磁盘空间
 * - `limits`   连接配额、令牌桶限速、设备负载自适应、站点风控自适应
 * - `checksum` 文件校验（md5/sha1/sha256/sha512/crc32）
 * - `referer`  主流平台的预设 Referer（防盗链）
 * - `cookies`  站点 Cookie 的解析、合并与按域/路径/到期匹配（手动导入用）
 * - `cookie-bridge` 浏览器扩展桥：回环接收器 + 站点清单 + 按选中域名导出（从日常浏览器导入登录态）
 * - `firefox`  Firefox 直接读取：列配置、读 cookies.sqlite（明文）里的站点 Cookie
 *
 * 示例：
 * ```js
 * import { doh } from 'dsh-multithread-downloader/lib'
 * const { addresses } = await doh.createDohResolver({ provider: 'alidns' }).resolve('example.com')
 * ```
 */
export * as checksum from './checksum.js'
export * as cookieBridge from './cookie-bridge.js'
export * as cookies from './cookies.js'
export * as doh from './doh.js'
export * as files from './files.js'
export * as firefox from './firefox.js'
export * as limits from './limits.js'
export * as net from './net.js'
export * as referer from './referer.js'

export { firefoxCookieToEntry, firefoxCookiesDbPath, firefoxProfileRoots, listFirefoxProfiles, parseProfilesIni, readFirefoxCookies } from './firefox.js'
export { CHECKSUM_ALGORITHMS, fileChecksum, normalizeChecksum } from './checksum.js'
export { BRIDGE_APP, CONNECTED_WINDOW_MS, DEFAULT_BRIDGE_PORT, MAX_INDEX_ROWS, bridgePort, bridgeTokenPath, cookieDomainMatches, createCookieBridge, entryFromExtensionCookie, extensionIdFromKey, getOrCreateBridgeToken, indexFromCookies, normalizeDomains } from './cookie-bridge.js'
export { DOH_PROVIDERS, createDohDispatcher, createDohResolver, normalizeDohProvider, resolveAddresses, resolverFor } from './doh.js'
export { defaultDownloadDirectory, filenameFromDisposition, filenameFromUrl, freeDiskBytes, sanitizeFilename, uniqueName, decodeHeaderText, decodeProcessOutput } from './files.js'
export { SETTINGS_SCHEMA_VERSION } from './files.js'
export { ConnectionSlots, LoadGovernor, RateLimiter, SiteGovernor, SiteLimiter, loadStepFor, siteKeyForUrl } from './limits.js'
export { fetchWithRedirects, fingerprintChange, ifRangeValue, probe, sanitizeHeaders } from './net.js'
export { REFERER_PRESETS, presetReferer, withPresetReferer } from './referer.js'

// package.json 的 main 指向本文件：既导出可复用模块，也导出插件本体，
// 让 Node 侧 `import 'dsh-multithread-downloader'` 和插件加载都能用同一个入口。
export { apply, inject } from '../index.js'
