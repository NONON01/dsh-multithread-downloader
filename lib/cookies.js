/**
 * 站点 Cookie 的解析、合并与匹配（手动导入用）。
 *
 * 浏览器把 Cookie 加密存在本地数据库里（Windows DPAPI / App-Bound、Linux 密钥环），
 * 插件读不到也不该去读，所以这里只处理**用户自己给的文本或截图**：
 *
 * - `parseCookieText()` 解析粘贴文本：Cookie 头、每行一个、DevTools 表格、
 *   Set-Cookie、JSON，以及「名称 / 内容 / 域 …」这种表单式（截图识别出来的就是它）；
 * - `cookieHeaderForUrl()` 按域、路径、HttpOnly、到期筛出该请求该带的 Cookie 并拼头；
 * - `mergeCookieEntries()` 同名覆盖、其余保留，分几次填同一站点不会互相清掉；
 * - `normalizeCookieHost()` / `domainMatchesHost()` 负责域名规范化与父域匹配。
 *
 * 存储里保存的是条目数组（含属性），Cookie 头每次现拼：面板要展示名单、任务要发请求，
 * 两处需求不同，存头会丢掉属性。这里不含任何浏览器数据库读取或解密代码。
 */
import { isIP } from 'node:net'

/** Cookie 名允许的字符（RFC 6265 token）；值里不允许出现分隔符与控制字符。 */
const COOKIE_NAME = /^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/
const HOSTNAME = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)*[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/
/** Set-Cookie 里这些属性不是 Cookie 本身，遇到就忽略（Domain / Path 例外，挂到当前 Cookie 上）。 */
const COOKIE_ATTRIBUTES = new Set([
  'path', 'expires', 'max-age', 'secure', 'httponly', 'samesite', 'priority', 'partitioned', 'version', 'comment',
])

/**
 * 表单式真单：截图/Cookie 编辑器里一屏一条 Cookie，字段是中文标签。
 * 键统一去空格、去冒号、转小写后比较，所以「名 称」「Name:」都能认出来。
 */
const FIELD_LABELS = new Map([
  ['名称', 'name'], ['名', 'name'], ['name', 'name'], ['键', 'name'], ['键名', 'name'], ['cookiename', 'name'],
  ['内容', 'value'], ['值', 'value'], ['value', 'value'], ['cookievalue', 'value'],
  ['域', 'domain'], ['域名', 'domain'], ['domain', 'domain'], ['host', 'domain'], ['主机', 'domain'],
  ['路径', 'path'], ['path', 'path'],
  ['发送', 'send'], ['发送范围', 'send'], ['send', 'send'],
  ['可供脚本使用', 'httponly'], ['仅http', 'httponly'], ['httponly', 'httponly'], ['脚本', 'httponly'],
  ['已创建', 'created'], ['创建时间', 'created'], ['created', 'created'], ['createdat', 'created'],
  ['到期', 'expires'], ['过期', 'expires'], ['过期时间', 'expires'], ['expires', 'expires'], ['expiresat', 'expires'],
])

/** 取主机名（去端口、去前导点、小写）；无效返回 null。 */
export function normalizeCookieHost(value) {
  if (typeof value !== 'string') return null
  const text = value.trim()
  if (text === '') return null
  let host = text
  if (text.includes('://')) {
    try {
      host = new URL(text).hostname
    } catch {
      return null
    }
  }
  host = host.toLowerCase()
  if (host.startsWith('[')) {
    // IPv6 可能带端口：[::1]:3080
    const close = host.indexOf(']')
    if (close > 0) host = host.slice(1, close)
  } else if (host.includes(':')) {
    host = host.slice(0, host.indexOf(':'))
  }
  if (host.startsWith('.')) host = host.slice(1)
  if (host.endsWith('.')) host = host.slice(0, -1)
  if (host === '') return null
  if (isIP(host) !== 0) return host
  if (!HOSTNAME.test(host)) return null
  return host
}

/**
 * Cookie 的 domain 是否对目标 host 生效：完全相同，或是它的父域。
 *
 * 前导点只是历史写法，去掉后按标签边界匹配；IP 只允许精确相等，
 * 避免 1.2.3.4 命中 2.3.4。
 */
export function domainMatchesHost(cookieDomain, host) {
  const domain = normalizeCookieHost(cookieDomain)
  const target = normalizeCookieHost(host)
  if (domain === null || target === null) return false
  if (isIP(domain) !== 0 || isIP(target) !== 0) return domain === target
  return target === domain || target.endsWith(`.${domain}`)
}

/** 名称是否合法（空名、含 `=` 的名字都不是 Cookie）。 */
export function isValidCookieName(name) {
  return typeof name === 'string' && COOKIE_NAME.test(name)
}

/**
 * 规范化 Cookie 值：去掉成对引号，拒绝控制字符与分号（放不进请求头）。
 * 返回 `null` 表示这条 Cookie 无法安全地放进请求头。
 */
export function normalizeCookieValue(value) {
  if (value === undefined || value === null) return ''
  let text = String(value).trim()
  if (text.length >= 2 && ((text.startsWith('"') && text.endsWith('"')) || (text.startsWith("'") && text.endsWith("'")))) {
    text = text.slice(1, -1)
  }
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f;]/.test(text)) return null
  return text
}

/** 解析「发送」字段：仅限相同站点 = 只对自身域生效（host-only）。 */
export function parseSendScope(value) {
  const text = String(value ?? '').trim().toLowerCase()
  if (text === '') return null
  if (/子域|子域|subdomain|包含子域|所有子域|domain/.test(text)) return { hostOnly: false }
  if (/相同|仅限|only|host/.test(text)) return { hostOnly: true }
  return null
}

/** 解析 HttpOnly 字段：`否(HttpOnly)` 表示 HttpOnly 生效（脚本不可读）。 */
export function parseHttpOnly(value) {
  const text = String(value ?? '').trim().toLowerCase()
  if (text === '') return null
  if (/^是|true|yes|✓/.test(text)) return false
  if (/^否|false|no|✗/.test(text) || text.includes('httponly')) return true
  return null
}

const MONTHS = new Map([
  ['一', 1], ['二', 2], ['三', 3], ['四', 4], ['五', 5], ['六', 6], ['七', 7], ['八', 8], ['九', 9], ['十', 10],
  ['十一', 11], ['十二', 12],
])

/**
 * 解析时间：ISO、`2026-12-05 23:03:55`、`2026/12/5`、`2026年12月5日 23:03:55`。
 *
 * 返回毫秒时间戳；空或无法解析返回 null（视为会话 Cookie / 未填）。
 */
export function parseCookieTime(value) {
  const text = String(value ?? '').trim()
  if (text === '') return null
  const iso = Date.parse(text)
  if (Number.isFinite(iso)) return iso
  const chinese = /^(\d{4})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日(?:\s*星期([一二三四五六日]))?(?:\s*(\d{1,2})\s*[:：]\s*(\d{2})(?:\s*[:：]\s*(\d{2}))?)?/.exec(text)
  const candidate = chinese ?? /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?/.exec(text)
  if (candidate === null) return null
  const year = Number(candidate[1])
  const month = Number(candidate[2])
  const day = Number(candidate[3])
  if (!(month >= 1 && month <= 12 && day >= 1 && day <= 31)) return null
  // 中文日期后面可能直接跟时间（没有星期），两种写法的分组位置不同。
  const rest = chinese === null ? [candidate[4], candidate[5], candidate[6]] : [candidate[5], candidate[6], candidate[7]]
  const hour = rest[0] === undefined ? 0 : Number(rest[0])
  const minute = rest[1] === undefined ? 0 : Number(rest[1])
  const second = rest[2] === undefined ? 0 : Number(rest[2])
  const date = new Date(year, month - 1, day, hour, minute, second)
  return Number.isNaN(date.getTime()) ? null : date.getTime()
}

/** 时间戳 → `2026-12-05 23:03:55`（本地时区），空值返回空串。 */
export function formatCookieTime(value) {
  const ms = Number(value)
  if (!Number.isFinite(ms) || ms <= 0) return ''
  const date = new Date(ms)
  const pad = (input, width = 2) => String(input).padStart(width, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}

/** 一条 Cookie 是否已过期（没有到期时间 = 会话 Cookie，永不过期）。 */
export function isCookieExpired(entry, nowMs = Date.now()) {
  const expiresAt = Number(entry?.expiresAt)
  return Number.isFinite(expiresAt) && expiresAt > 0 && expiresAt <= nowMs
}

/**
 * 一条 Cookie 的展示状态：`expired`（已过期，面板标红）、`valid`（未过期，标绿）、
 * `session`（没有到期时间，按会话 Cookie 处理，不做特殊着色）。
 */
export function cookieStatus(entry, nowMs = Date.now()) {
  const expiresAt = Number(entry?.expiresAt)
  if (!Number.isFinite(expiresAt) || expiresAt <= 0) return 'session'
  return expiresAt <= nowMs ? 'expired' : 'valid'
}

/**
 * 公共后缀里由多段组成的那一批（`co.uk`、`com.cn`…）。
 *
 * 这里不引入完整的 Public Suffix List（上千条、且要定期更新），只覆盖常见写法：
 * 分组的目的是把 Cookie 排整齐，不是判断「谁可以设置 Cookie」——那一步始终按
 * 域匹配逐条做，所以这张表只影响面板的一级分组。
 */
const MULTI_PART_SUFFIXES = new Set([
  'co.uk', 'org.uk', 'gov.uk', 'ac.uk', 'me.uk', 'ltd.uk', 'plc.uk', 'net.uk',
  'com.cn', 'net.cn', 'org.cn', 'gov.cn', 'edu.cn', 'ac.cn', 'mil.cn',
  'com.hk', 'org.hk', 'net.hk', 'edu.hk', 'gov.hk',
  'com.tw', 'org.tw', 'net.tw', 'edu.tw', 'gov.tw',
  'com.au', 'net.au', 'org.au', 'edu.au', 'gov.au',
  'co.jp', 'or.jp', 'ne.jp', 'ac.jp', 'go.jp',
  'co.kr', 'or.kr', 'ne.kr', 'go.kr',
  'com.sg', 'org.sg', 'net.sg', 'edu.sg', 'gov.sg',
  'com.br', 'com.mx', 'com.ar', 'com.tr', 'com.ru', 'com.ua', 'com.pl',
  'co.nz', 'co.za', 'co.in', 'co.id', 'co.th', 'co.il',
])

/**
 * 一级分组域名（「域名」+「子域名」两级的上一级）：
 * `www.api.example.com` → `example.com`，`a.b.example.co.uk` → `example.co.uk`。
 *
 * IP（v4/v6）、localhost、单段主机名原样返回：它们没有子域可归。
 */
export function domainGroupOf(host) {
  const value = normalizeCookieHost(host)
  if (value === null) return null
  if (isIP(value) !== 0) return value
  const labels = value.split('.')
  if (labels.length <= 2) return value
  const suffixSize = MULTI_PART_SUFFIXES.has(labels.slice(-2).join('.')) ? 3 : 2
  return labels.slice(-suffixSize).join('.')
}

/**
 * 一条 Cookie 在面板里的唯一定位键：`域 | 路径 | 名称`。
 *
 * 同一个名字在不同域、不同路径下是互不相同的 Cookie，删改都按这个键定位；
 * 只按名字定位会误删同名的另一条（例如 `/` 与 `/api` 各一份 `sid`）。
 */
export function cookieKey(entry) {
  const domain = normalizeCookieHost(entry?.domain) ?? ''
  const path = String(entry?.path ?? '/').trim() || '/'
  const name = String(entry?.name ?? '').trim()
  return `${domain}|${path}|${name}`
}

/**
 * 把条目整理成面板要的「逐条明细」：属性齐全、状态已算好。
 *
 * `reveal` 为 false（默认）时不带 `value`——列表接口不把 Cookie 值下发到页面，
 * 只有用户点「编辑」请求单条详情时才带值。这样列表永远是安全的，编辑才需要明文。
 */
export function describeCookieEntries(entries, options = {}) {
  const now = Number.isFinite(Number(options.now)) ? Number(options.now) : Date.now()
  const reveal = options.reveal === true
  const fallback = normalizeCookieHost(options.host) ?? null
  const list = []
  for (const entry of Array.isArray(entries) ? entries : []) {
    const normalized = normalizeCookieEntry(entry)
    if (normalized === null) continue
    const domain = normalizeCookieHost(normalized.domain) ?? fallback ?? ''
    const item = {
      key: cookieKey({ ...normalized, domain }),
      name: normalized.name,
      domain,
      group: domainGroupOf(domain) ?? domain,
      path: normalized.path,
      hostOnly: normalized.hostOnly,
      httpOnly: normalized.httpOnly,
      secure: normalized.secure === true,
      createdAt: normalized.createdAt ?? 0,
      expiresAt: normalized.expiresAt ?? 0,
      status: cookieStatus(normalized, now),
    }
    if (reveal) item.value = normalized.value
    list.push(item)
  }
  return list
}

/**
 * 就地改一条 Cookie：按 `key` 找到它，套用 `patch` 后重新规范化。
 *
 * `patch.expiresAt = null` / `''` 表示改回会话 Cookie（去掉到期时间）；
 * 改名或改域之后键会变，调用方负责把条目放回正确的站点记录。
 * 找不到、或改完之后不合法（名字非法、值塞不进请求头）时抛错。
 */
export function applyCookiePatch(entries, key, patch = {}) {
  const list = Array.isArray(entries) ? entries : []
  const target = String(key ?? '')
  const index = list.findIndex((entry) => cookieKey(entry) === target)
  if (index < 0) throw new Error('找不到这条 Cookie，可能已被删除')
  const current = list[index]
  const merged = { ...current, ...patch, domain: current.domain }
  if (patch.domain !== undefined) merged.domain = patch.domain
  if (patch.expiresAt === null || patch.expiresAt === '') delete merged.expiresAt
  const normalized = normalizeCookieEntry(merged)
  if (normalized === null) throw new Error('改完之后这条 Cookie 不合法（名称或值含非法字符）')
  const next = list.slice()
  next[index] = normalized
  return next
}

/**
 * 路径匹配：`/` 通配全部，其它要求相同或以 `path/` 开头（RFC 6265 的简化版）。
 */
export function cookiePathMatches(cookiePath, requestPath) {
  const path = String(cookiePath ?? '').trim()
  if (path === '' || path === '/') return true
  const target = String(requestPath ?? '').split('?')[0]
  if (target === path) return true
  return target.startsWith(path.endsWith('/') ? path : `${path}/`)
}

/**
 * 规范化一条条目的属性。返回 `null` 表示名字不合法或值放不进请求头。
 *
 * 默认值按 Cookie 编辑器/浏览器的口径：path=`/`、hostOnly=true（仅当前站点）、
 * HttpOnly=false、没有到期时间（会话 Cookie）。
 */
export function normalizeCookieEntry(entry) {
  if (entry === null || typeof entry !== 'object') return null
  const name = typeof entry.name === 'string' ? entry.name.trim() : ''
  if (!isValidCookieName(name)) return null
  const value = normalizeCookieValue(entry.value)
  if (value === null) return null
  const domain = normalizeCookieHost(entry.domain)
  const output = { name, value }
  if (domain !== null) output.domain = domain
  const path = typeof entry.path === 'string' && entry.path.trim() !== '' ? entry.path.trim() : '/'
  if (!path.startsWith('/')) return null
  output.path = path
  output.hostOnly = entry.hostOnly === undefined ? true : Boolean(entry.hostOnly)
  output.httpOnly = entry.httpOnly === true
  /** Secure 只用于展示（「只走 HTTPS」），发请求时不因此跳过：下载器多数走 https。 */
  if (entry.secure === true) output.secure = true
  const createdAt = Number(entry.createdAt)
  if (Number.isFinite(createdAt) && createdAt > 0) output.createdAt = Math.round(createdAt)
  const expiresAt = Number(entry.expiresAt)
  if (Number.isFinite(expiresAt) && expiresAt > 0) output.expiresAt = Math.round(expiresAt)
  return output
}

/** 条目数组 → Cookie 请求头；跳过重复名（第一个生效）。 */
export function cookieHeaderValue(entries) {
  if (!Array.isArray(entries)) return ''
  const seen = new Set()
  const parts = []
  for (const entry of entries) {
    const normalized = normalizeCookieEntry(entry)
    if (normalized === null || seen.has(normalized.name)) continue
    if (normalized.value === '') continue
    seen.add(normalized.name)
    parts.push(`${normalized.name}=${normalized.value}`)
  }
  return parts.join('; ')
}

/** Cookie 请求头 → 条目数组（只拆名字与值；属性取默认值）。 */
export function entriesFromHeader(header, domain) {
  if (typeof header !== 'string' || header.trim() === '') return []
  const host = normalizeCookieHost(domain)
  const entries = []
  for (const segment of header.split(';')) {
    const piece = segment.trim()
    if (piece === '') continue
    const index = piece.indexOf('=')
    if (index <= 0) continue
    const name = piece.slice(0, index).trim()
    if (!isValidCookieName(name)) continue
    entries.push(host === null
      ? { name, value: piece.slice(index + 1).trim(), path: '/', hostOnly: true, httpOnly: false }
      : { name, value: piece.slice(index + 1).trim(), domain: host, path: '/', hostOnly: true, httpOnly: false })
  }
  return entries
}

/** Cookie 头里的名字列表（面板用来展示，不回传值）。 */
export function cookieNames(entriesOrHeader, domain) {
  const entries = Array.isArray(entriesOrHeader) ? entriesOrHeader : entriesFromHeader(entriesOrHeader, domain)
  return entries.map((entry) => entry.name)
}

/**
 * 合并两组条目：`incoming` 里出现的 Cookie 覆盖旧的，其余保留；顺序「旧在前、新在后」。
 *
 * 判重用的是 `cookieKey()`（域 + 路径 + 名称）：`/` 下的 `sid` 与 `/api` 下的
 * `sid` 是两条不同的 Cookie，浏览器也是这么存的；只按名字判重会把其中一条吃掉。
 */
export function mergeCookieEntries(existing, incoming) {
  const merged = []
  const indexOf = new Map()
  for (const entry of [...(Array.isArray(existing) ? existing : []), ...(Array.isArray(incoming) ? incoming : [])]) {
    const normalized = normalizeCookieEntry(entry)
    if (normalized === null) continue
    const key = cookieKey(normalized)
    if (indexOf.has(key)) merged[indexOf.get(key)] = normalized
    else {
      indexOf.set(key, merged.length)
      merged.push(normalized)
    }
  }
  return merged
}

/** 去掉一组条目里某个名字。 */
export function removeCookieEntry(entries, name) {
  const target = String(name ?? '').trim()
  if (target === '') return Array.isArray(entries) ? entries : []
  return (Array.isArray(entries) ? entries : []).filter((entry) => entry?.name !== target)
}

/**
 * 某个 URL 该带上的 Cookie 头。
 *
 * 规则按浏览器发送 Cookie 的简化模型：域匹配（host-only 只管自身）、路径前缀、
 * 未过期；同名时更具体的域优先。返回 `{ header, entries, expired }`，
 * `expired` 是被跳过（已过期）的名字，面板/工具可以提示用户。
 */
export function cookiesForUrl(store, url, nowMs = Date.now()) {
  const empty = { header: '', entries: [], expired: [] }
  let parsed
  try {
    parsed = new URL(String(url))
  } catch {
    return empty
  }
  const host = normalizeCookieHost(parsed.hostname)
  if (host === null || store === null || typeof store !== 'object') return empty
  const requestPath = parsed.pathname === '' ? '/' : parsed.pathname
  const expired = []
  const collected = []
  const seen = new Set()
  // 精确主机优先，然后逐级父域；同一名字先收集到的（更具体）胜出。
  const chain = []
  const labels = host.split('.')
  for (let index = 0; index < labels.length; index += 1) chain.push(labels.slice(index).join('.'))
  for (const domain of chain) {
    const record = store[domain]
    if (record === undefined || record === null) continue
    const entries = Array.isArray(record.cookies) ? record.cookies : entriesFromHeader(record.cookie, domain)
    for (const entry of entries) {
      const normalized = normalizeCookieEntry({ ...entry, domain: entry.domain ?? domain })
      if (normalized === null) continue
      if (normalized.hostOnly && normalized.domain !== host) continue
      if (!cookiePathMatches(normalized.path, requestPath)) continue
      if (isCookieExpired(normalized, nowMs)) {
        if (!expired.includes(normalized.name)) expired.push(normalized.name)
        continue
      }
      if (seen.has(normalized.name)) continue
      seen.add(normalized.name)
      collected.push(normalized)
    }
  }
  return { header: cookieHeaderValue(collected), entries: collected, expired }
}

/** 一行里像不像主机名（表格粘贴时第三列常是 Domain）。 */
function looksLikeHost(value) {
  const text = String(value ?? '').trim()
  if (text === '') return false
  if (/^(?:true|false|session|\/\S*)$/i.test(text)) return false
  // 日期/时间（2026-12-05、23:03:55）也是合法主机名字符，别把表格里的它们当成域名。
  if (/^\d{4}[-/]\d{1,2}[-/]\d{1,2}/.test(text) || /^\d{1,2}:\d{2}(?::\d{2})?$/.test(text)) return false
  return normalizeCookieHost(text) !== null
}

/** 第一行像不像表头（DevTools 复制出来会带 Name / Value / Domain 列名）。 */
function isHeaderRow(cells) {
  const first = normalizeLabel(cells[0])
  const key = FIELD_LABELS.get(first)
  return key === 'name'
}

/** 标签规范化：去空白、去冒号、小写。 */
function normalizeLabel(value) {
  return String(value ?? '').replace(/[\s:：]/g, '').toLowerCase()
}

/** 从 Set-Cookie 风格的片段里取 Domain / Path 等属性。 */
function attributesFromSegments(segments) {
  const attributes = {}
  for (const segment of segments) {
    const piece = segment.trim()
    const index = piece.indexOf('=')
    if (index <= 0) continue
    const key = piece.slice(0, index).trim().toLowerCase()
    const value = piece.slice(index + 1).trim()
    if (key === 'domain') {
      const domain = normalizeCookieHost(value)
      if (domain !== null) attributes.domain = domain
    } else if (key === 'path') {
      if (value.startsWith('/')) attributes.path = value
    } else if (key === 'expires') {
      const expiresAt = parseCookieTime(value)
      if (expiresAt !== null) attributes.expiresAt = expiresAt
    } else if (key === 'max-age') {
      const seconds = Number(value)
      if (Number.isFinite(seconds)) attributes.expiresAt = Date.now() + seconds * 1000
    } else if (key === 'httponly') {
      attributes.httpOnly = true
    }
  }
  return attributes
}

/** 解析单行文本：一行里可能有多条 Cookie（`a=1; b=2`）或 Set-Cookie 的属性。 */
function parseLine(line, warnings, lineNumber) {
  const entries = []
  const text = line.trim()
  if (text === '') return entries
  const stripped = text.replace(/^(?:cookie|set-cookie)\s*:\s*/i, '')
  const isSetCookie = /^set-cookie\s*:/i.test(text)
  if (stripped.includes('\t')) {
    const cells = stripped.split('\t').map((cell) => cell.trim())
    if (isHeaderRow(cells)) return entries
    const name = cells[0]
    const value = cells.length > 1 ? cells[1] : ''
    if (!isValidCookieName(name)) {
      warnings.push(`第 ${lineNumber} 行的名字不合法，已忽略：${name.slice(0, 40)}`)
      return entries
    }
    const item = { name, value }
    for (const cell of cells.slice(2)) {
      if (looksLikeHost(cell)) {
        const domain = normalizeCookieHost(cell)
        if (domain !== null) item.domain = domain
        break
      }
    }
    entries.push(item)
    return entries
  }
  const segments = stripped.split(';').map((segment) => segment.trim()).filter((segment) => segment !== '')
  let current = null
  for (const segment of segments) {
    const index = segment.indexOf('=')
    if (index <= 0) {
      // 只有名字的片段：Set-Cookie 里的 HttpOnly / Secure 是属性，其它情况是坏行。
      if (isSetCookie) {
        if (current !== null && segment.toLowerCase() === 'httponly') current.httpOnly = true
        continue
      }
      if (!COOKIE_ATTRIBUTES.has(segment.toLowerCase()) && FIELD_LABELS.get(normalizeLabel(segment)) === undefined) {
        warnings.push(`第 ${lineNumber} 行不是 name=value，已忽略：${segment.slice(0, 40)}`)
      }
      continue
    }
    const key = segment.slice(0, index).trim()
    const value = segment.slice(index + 1).trim()
    const lower = key.toLowerCase()
    // Set-Cookie 的属性挂到前一条 Cookie 上，不单独算一条。
    if (isSetCookie && current !== null && (COOKIE_ATTRIBUTES.has(lower) || lower === 'domain')) {
      if (lower === 'domain') {
        const domain = normalizeCookieHost(value)
        if (domain !== null) current.domain = domain
      } else if (lower === 'path' && value.startsWith('/')) current.path = value
      else if (lower === 'expires') {
        const expiresAt = parseCookieTime(value)
        if (expiresAt !== null) current.expiresAt = expiresAt
      } else if (lower === 'max-age') {
        const seconds = Number(value)
        if (Number.isFinite(seconds)) current.expiresAt = Date.now() + seconds * 1000
      } else if (lower === 'httponly') current.httpOnly = true
      continue
    }
    if (!isValidCookieName(key)) {
      warnings.push(`第 ${lineNumber} 行的名字不合法，已忽略：${key.slice(0, 40)}`)
      continue
    }
    current = { name: key, value }
    entries.push(current)
  }
  return entries
}

/**
 * 表单式解析：Cookie 编辑器的详情页就是这样一条一条排的，
 * 形如「名称 / 内容 / 域 / 路径 / 发送 / 可供脚本使用 / 已创建 / 到期」。
 *
 * 同时接受「标签一行、值下一行」（截图转写常见）与 `域名: example.com` 两种写法。
 * 返回 `{ entry, consumed }`；没有识别出名称/内容时返回 null。
 */
export function parseCookieFields(text) {
  if (typeof text !== 'string' || text.trim() === '') return null
  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter((line) => line !== '')
  const fields = {}
  const warnings = []
  const leftover = []
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index]
    const match = /^([^:：]{1,16})\s*[:：]\s*(.*)$/.exec(line)
    if (match !== null && FIELD_LABELS.has(normalizeLabel(match[1]))) {
      const key = FIELD_LABELS.get(normalizeLabel(match[1]))
      fields[key] = match[2].trim()
      continue
    }
    const key = FIELD_LABELS.get(normalizeLabel(line))
    if (key === undefined) {
      leftover.push(line)
      continue
    }
    // 标签后面还有没有值：截图转写常把值放到下一行，中间可能夹空行。
    let value = lines[index + 1]
    if (value === undefined) {
      fields[key] = ''
      continue
    }
    // 下一行也是标签 → 这个字段空着。
    if (FIELD_LABELS.has(normalizeLabel(value)) || /^([^:：]{1,16})\s*[:：]/.test(value) && FIELD_LABELS.has(normalizeLabel(/^([^:：]{1,16})\s*[:：]/.exec(value)[1]))) {
      fields[key] = ''
      continue
    }
    fields[key] = value
    index += 1
  }
  const name = String(fields.name ?? '').trim()
  const value = String(fields.value ?? '').trim()
  if (!isValidCookieName(name)) return null
  const entry = { name, value }
  const domain = normalizeCookieHost(fields.domain)
  if (domain !== null) entry.domain = domain
  if (fields.path !== undefined && fields.path.trim() !== '') {
    if (fields.path.trim().startsWith('/')) entry.path = fields.path.trim()
    else warnings.push(`路径不是以 / 开头，已按 / 处理：${fields.path.slice(0, 40)}`)
  }
  const scope = parseSendScope(fields.send)
  if (scope !== null) entry.hostOnly = scope.hostOnly
  const httpOnly = parseHttpOnly(fields.httponly)
  if (httpOnly !== null) entry.httpOnly = httpOnly
  const createdAt = parseCookieTime(fields.created)
  if (createdAt !== null) entry.createdAt = createdAt
  const expiresAt = parseCookieTime(fields.expires)
  if (expiresAt !== null) entry.expiresAt = expiresAt
  return { entry, warnings, leftover }
}

/** JSON 粘贴：`[{name,value,domain?}]`、`[[name,value]]` 或 `{name: value}`。 */
function parseJson(text, warnings) {
  let data
  try {
    data = JSON.parse(text)
  } catch (error) {
    warnings.push(`当作 JSON 解析失败（${error instanceof Error ? error.message : String(error)}），已按文本处理`)
    return null
  }
  const entries = []
  const push = (item) => {
    const normalized = normalizeCookieEntry(item)
    if (normalized === null) {
      warnings.push(`忽略一条不合法的 Cookie：${String(item?.name ?? item?.key).slice(0, 40)}`)
      return
    }
    entries.push(normalized)
  }
  if (Array.isArray(data)) {
    for (const item of data) {
      if (Array.isArray(item)) push({ name: item[0], value: item[1], domain: item[2] })
      else if (item !== null && typeof item === 'object') {
        push({
          name: item.name ?? item.key,
          value: item.value ?? item.val,
          domain: item.domain ?? item.host,
          path: item.path,
          hostOnly: item.hostOnly,
          httpOnly: item.httpOnly ?? item.http_only,
          createdAt: item.createdAt ?? item.created,
          expiresAt: item.expiresAt ?? item.expires,
        })
      } else warnings.push(`忽略无法识别的条目：${JSON.stringify(item).slice(0, 40)}`)
    }
    return entries
  }
  if (data !== null && typeof data === 'object') {
    if (data.name !== undefined && (data.value !== undefined || data.val !== undefined)) {
      push({
        name: data.name,
        value: data.value ?? data.val,
        domain: data.domain ?? data.host,
        path: data.path,
        hostOnly: data.hostOnly,
        httpOnly: data.httpOnly,
        createdAt: data.createdAt,
        expiresAt: data.expiresAt,
      })
      return entries
    }
    for (const [key, value] of Object.entries(data)) push({ name: key, value })
    return entries
  }
  warnings.push('JSON 顶层不是对象或数组，已按文本处理')
  return null
}

/**
 * 解析用户粘贴的 Cookie 文本。
 *
 * 支持：`a=1; b=2`、每行一个 `a=1`、DevTools 表格（Tab 分隔，第三列是域名）、
 * `Set-Cookie: a=1; Domain=.example.com`、JSON，以及「名称/内容/域…」的单条表单。
 * `entries` 已去重（同名后者覆盖），`warnings` 说明被跳过的内容。
 */
export function parseCookieText(text) {
  const warnings = []
  if (typeof text !== 'string' || text.trim() === '') return { entries: [], warnings }
  const trimmed = text.trim()
  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    const parsed = parseJson(trimmed, warnings)
    if (parsed !== null) return { entries: mergeCookieEntries([], parsed), warnings }
  }
  // 先试单条表单：截图识别出来的几乎都是这种一屏一条的详情。
  const fields = parseCookieFields(trimmed)
  if (fields !== null && fields.leftover.every((line) => !line.includes('=')) ) {
    return { entries: mergeCookieEntries([], [fields.entry]), warnings: [...warnings, ...fields.warnings] }
  }
  const lines = trimmed.split(/\r?\n/)
  const collected = []
  lines.forEach((line, index) => {
    collected.push(...parseLine(line, warnings, index + 1))
  })
  return { entries: mergeCookieEntries([], collected), warnings }
}

/** 一组条目覆盖了哪些域名（没有显式 domain 的用 `fallback`）。 */
export function groupEntriesByDomain(entries, fallback) {
  const fallbackHost = normalizeCookieHost(fallback)
  const groups = new Map()
  for (const entry of Array.isArray(entries) ? entries : []) {
    const normalized = normalizeCookieEntry(entry)
    if (normalized === null) continue
    const domain = normalizeCookieHost(normalized.domain) ?? fallbackHost
    if (domain === null) continue
    if (!groups.has(domain)) groups.set(domain, [])
    groups.get(domain).push({ ...normalized, domain })
  }
  return groups
}

/**
 * 一批条目按域名汇总：条数、Cookie 名、已过期与会话条数。
 *
 * 只给面板看「有哪些站点、各多少条」，**不含值**——导入前预览与导入后回报都用它。
 */
export function summarizeCookieHosts(entries) {
  const groups = new Map()
  for (const entry of Array.isArray(entries) ? entries : []) {
    const host = normalizeCookieHost(entry?.domain)
    if (host === null) continue
    const record = groups.get(host) ?? { host, count: 0, names: [], expired: 0, session: 0 }
    record.count += 1
    record.names.push(entry.name)
    const expiresAt = Number(entry.expiresAt)
    if (Number.isFinite(expiresAt) && expiresAt > 0) {
      if (expiresAt <= Date.now()) record.expired += 1
    } else record.session += 1
    groups.set(host, record)
  }
  return [...groups.values()].sort((left, right) => right.count - left.count || left.host.localeCompare(right.host))
}

export const __test = Object.freeze({
  parseJson,
  parseLine,
  parseCookieFields,
  looksLikeHost,
  isHeaderRow,
  normalizeLabel,
  MONTHS,
})
