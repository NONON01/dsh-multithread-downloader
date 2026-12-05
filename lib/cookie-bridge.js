/**
 * 浏览器扩展桥：让用户日常用的浏览器把登录 Cookie 交给本插件。
 *
 * 为什么不用「复制配置再解密」：Chrome/Edge 127+ 的 Cookie 用 App-Bound
 * Encryption 加密，密钥绑在原始配置路径上。副本启动后浏览器解不开，还会把
 * 这些条目直接丢掉（源配置不会被改，但副本里就是 0 条）。扩展桥绕开这件事
 * 本身——它调浏览器自己的 `chrome.cookies` API，由浏览器进程解密，插件只
 * 收回环上的明文。不复制配置、不关浏览器、不需要重启。
 *
 * 流程（没有配对码，也没有「定时问要不要导」）：
 * 1. 扩展加载后凭 manifest 里的固定 `key` 与 /hello 换 token（Origin 校验），
 *    连上后**立刻**把整份 Cookie 快照推过来（`POST /index`，值也在里面）；
 * 2. Host 把它放在内存里（`stage`），面板拿域名/条数渲染成可勾选列表；
 * 3. 用户点导入时**不再问扩展**：直接从这个快照里挑出选中的域名写入
 *    Cookie 仓库，所以浏览器关掉也能导，也不会有第二次往返。
 *    想刷新快照就点「读取」，扩展会重推一份（走 /cmd 长轮询）。
 *
 * 安全边界：
 * - 只监听 127.0.0.1，端口默认 {@link DEFAULT_BRIDGE_PORT}；
 * - 唯一凭据是 `<stateDir>/multithread-downloader-bridge-token`（0600）。
 *   扩展凭「固定扩展 ID」的 Origin 直接来要（`POST /hello`），之后每次带
 *   `x-mtd-token`；
 * - 快照只在内存里、只活到下一次快照或进程退出；日志、状态接口、面板都
 *   只有域名和条数，值不进任何一条日志；
 * - 快照是一次性读取，没有持续同步：浏览器那边新登录的站点要点「读取」。
 */

import { createServer } from 'node:http'
import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { tmpdir } from 'node:os'
import { normalizeCookieHost } from './cookies.js'

export const BRIDGE_APP = 'mtd-cookie-bridge'
export const DEFAULT_BRIDGE_PORT = 53821
/** 扩展一次最多回传这么多字节（全量 Cookie 的 JSON 也不会到 32 MB）。 */
export const MAX_BODY_BYTES = 32 * 1024 * 1024
/** 「连上了」的判定窗口：扩展每 30 秒醒一次，超过这个时间就当它没连上。 */
export const CONNECTED_WINDOW_MS = 30 * 1000
/** 等扩展重推快照的上限：MV3 的 alarm 最短周期是 30 秒，留一点余量。 */
export const DEFAULT_WAIT_MS = 45 * 1000
/** 长轮询挂多久：扩展的 fetch 一直挂着，命令一到就能立刻返回。 */
export const DEFAULT_CMD_WAIT_MS = 25 * 1000
/** 清单最多回这么多行给面板，避免极端浏览器把状态响应撑爆。 */
export const MAX_INDEX_ROWS = 2000

/** 端口可以用环境变量覆盖（测试与端口冲突时用）。 */
export function bridgePort(env = process.env) {
  const raw = Number(env?.MTD_COOKIE_BRIDGE_PORT)
  return Number.isInteger(raw) && raw > 1024 && raw < 65536 ? raw : DEFAULT_BRIDGE_PORT
}

export function bridgeTokenPath(stateDir) {
  return join(stateDir, 'multithread-downloader-bridge-token')
}

/**
 * 从扩展 manifest 的 `key`（SPKI DER 的 base64）推出固定扩展 ID。
 *
 * 算法与 Chromium 一致：取公钥 DER 的 SHA-256 前 16 字节，每个十六进制字符
 * （0-f）映射到 a-p。manifest 里写了 `key`，扩展 ID 就不再随目录路径变化，
 * 于是「加载完即自动连上」可以靠 Origin 校验实现，不需要人抄任何码。
 *
 * @returns {string} 32 个 a-p 的字符；输入无效时返回空串
 */
export function extensionIdFromKey(key) {
  if (typeof key !== 'string' || key.trim() === '') return ''
  const der = Buffer.from(key.trim(), 'base64')
  // SPKI DER 至少 64 字节；短于这个只能是抄错或不是公钥。
  if (der.length < 64) return ''
  const hex = createHash('sha256').update(der).digest('hex').slice(0, 32)
  let id = ''
  for (const char of hex) id += 'abcdefghijklmnop'[parseInt(char, 16)]
  return id
}

/**
 * 读或创建共享 token。
 *
 * 扩展通过 /hello 拿到它，之后每次请求都带 `x-mtd-token`。文件权限 0600：
 * 本机同用户下的进程都能读，所以它不是「防本机」的，而是防「别的网站」——
 * 浏览器里的网页拿不到这个文件，也就调不动这个桥。
 */
export async function getOrCreateBridgeToken(stateDir) {
  const file = bridgeTokenPath(stateDir)
  try {
    const existing = (await readFile(file, 'utf8')).trim()
    if (existing.length >= 32) return existing
  } catch {
    // 没有就建一份。
  }
  const token = randomBytes(24).toString('hex')
  await mkdir(dirname(file), { recursive: true }).catch(() => {})
  await writeFile(file, token, { encoding: 'utf8', mode: 0o600 }).catch(() => {})
  return token
}

/** 域名清单：接受数组或逗号文本，去重、小写、剥掉协议与路径。 */
export function normalizeDomains(input) {
  const list = Array.isArray(input)
    ? input
    : typeof input === 'string' ? input.split(/[\s,;]+/) : []
  const out = []
  const seen = new Set()
  for (const item of list) {
    if (typeof item !== 'string') continue
    const host = normalizeCookieHost(item.replace(/^[a-z]+:\/\//i, '').replace(/\/.*$/, ''))
    if (host === null || seen.has(host)) continue
    seen.add(host)
    out.push(host)
  }
  return out
}

/**
 * 快照条目 → 站点清单：按域名合并、按条数从多到少排。
 *
 * 只保留 `{ host, count, session }`——面板拿它做勾选列表就够了；Cookie 的
 * 名字与值留在 Host 的暂存区里，不经过这个函数的返回值。
 */
export function indexFromCookies(entries) {
  const list = Array.isArray(entries) ? entries : []
  const map = new Map()
  for (const entry of list) {
    if (entry === null || typeof entry !== 'object') continue
    const host = normalizeCookieHost(entry.domain)
    if (host === null) continue
    const previous = map.get(host)
    const session = entry.expiresAt === undefined ? 1 : 0
    if (previous === undefined) map.set(host, { host, count: 1, session })
    else {
      previous.count += 1
      previous.session += session
    }
  }
  return [...map.values()].sort((left, right) => right.count - left.count || left.host.localeCompare(right.host))
}

/** 扩展回来的域（`.example.com` / `example.com`）是否落在请求的域名里。 */
export function cookieDomainMatches(domain, domains) {
  const host = String(domain ?? '').replace(/^\./, '').toLowerCase()
  if (host === '') return false
  if (!Array.isArray(domains) || domains.length === 0) return true
  return domains.some((wanted) => host === wanted || host.endsWith(`.${wanted}`))
}

/** 扩展的 Cookie 对象 → 本插件的条目（属性按浏览器的口径保留）。 */
export function entryFromExtensionCookie(raw) {
  if (raw === null || typeof raw !== 'object') return null
  if (typeof raw.name !== 'string' || raw.name === '') return null
  if (typeof raw.value !== 'string') return null
  const domain = normalizeCookieHost(raw.domain)
  if (domain === null) return null
  const entry = {
    name: raw.name,
    value: raw.value,
    domain,
    path: typeof raw.path === 'string' && raw.path.startsWith('/') ? raw.path : '/',
    // 浏览器给了 hostOnly 就是权威值；没给时按「带前导点的域可以发子域」推断。
    hostOnly: raw.hostOnly === undefined ? !String(raw.domain ?? '').startsWith('.') : raw.hostOnly === true,
    httpOnly: raw.httpOnly === true,
  }
  if (raw.secure === true) entry.secure = true
  const expires = Number(raw.expirationDate)
  if (Number.isFinite(expires) && expires > 0) entry.expiresAt = Math.round(expires * 1000)
  return entry
}

function tokenMatches(expected, got) {
  if (typeof got !== 'string') return false
  const a = Buffer.from(expected)
  const b = Buffer.from(got)
  return a.length === b.length && timingSafeEqual(a, b)
}

function sendJson(response, status, body, extraHeaders = {}) {
  const text = JSON.stringify(body)
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    // 扩展的 service worker 有 host_permissions，本来不吃 CORS；写上是为了
    // 用户用普通标签页手测（curl / 网页）时能看懂响应。
    'access-control-allow-origin': '*',
    'access-control-allow-methods': 'GET, POST, OPTIONS',
    'access-control-allow-headers': 'content-type, x-mtd-token',
    'cache-control': 'no-store',
    ...extraHeaders,
  })
  response.end(text)
}

async function readJsonBody(request) {
  const chunks = []
  let size = 0
  for await (const chunk of request) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    size += buffer.length
    if (size > MAX_BODY_BYTES) throw new Error('请求体过大')
    chunks.push(buffer)
  }
  if (chunks.length === 0) return {}
  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}

/**
 * 创建（尚未启动的）回环接收器。
 *
 * @param {object} options
 * @param {string} options.stateDir      token 与状态落在哪个目录
 * @param {number} [options.port]
 * @param {object} [options.env]
 * @param {string[]} [options.extensionIds]  已登记的扩展 ID（manifest key 推出）
 * @param {(entries: object[], job: object) => Promise<object>} options.onCookies
 *        收到 Cookie 后做什么（保存 / 只统计）。返回值会并进报告。
 * @param {number} [options.waitMs]      点「读取」时最多等扩展多久
 * @param {number} [options.cmdWaitMs]   长轮询挂多久
 */
export function createCookieBridge(options = {}) {
  const stateDir = typeof options.stateDir === 'string' && options.stateDir !== ''
    ? options.stateDir
    : join(tmpdir(), 'dsh-mtd-cookie-bridge')
  const port = Number.isInteger(options.port) ? options.port : bridgePort(options.env)
  const onCookies = typeof options.onCookies === 'function' ? options.onCookies : async () => ({})
  const waitMs = Number(options.waitMs) > 0 ? Number(options.waitMs) : DEFAULT_WAIT_MS
  const cmdWaitMs = Number(options.cmdWaitMs) > 0 ? Number(options.cmdWaitMs) : DEFAULT_CMD_WAIT_MS
  /** 已登记的扩展 ID：只有这些 Origin 能从 /hello 换到 token。 */
  const extensionIds = (Array.isArray(options.extensionIds) ? options.extensionIds : [])
    .filter((item) => typeof item === 'string' && /^[a-p]{32}$/.test(item))
  /** 真的端口：传 0 时由系统分配，listen 之后才知道。 */
  let boundPort = port

  const state = {
    server: null,
    token: '',
    startedAt: 0,
    lastSeenAt: 0,
    connectedAt: 0,
    index: [],
    indexAt: 0,
    indexReceived: 0,
    /** 最近一次快照的条目（含值）：只活在内存里，下一次快照整体替换。 */
    staged: [],
    stagedAt: 0,
    /** 最近一次推快照的摘要（`raw` = 扩展推来的条数，`entries` = 认下来的条数）。 */
    lastPush: null,
    commands: [],
    cmdWaiters: [],
    indexWaiters: [],
    lastError: '',
  }
  let starting = null

  const connected = () => Date.now() - state.lastSeenAt < CONNECTED_WINDOW_MS

  function waitForSignal(bucket, timeoutMs, take) {
    return new Promise((resolve) => {
      let timer = null
      let entry = null
      const finish = (value) => {
        if (timer !== null) clearTimeout(timer)
        const index = bucket.indexOf(entry)
        if (index >= 0) bucket.splice(index, 1)
        resolve(value)
      }
      entry = { resolve: finish }
      bucket.push(entry)
      timer = setTimeout(() => finish(null), timeoutMs)
      timer.unref?.()
      take?.()
    })
  }

  /** 命令通道：有长轮询挂着的就直接回给它，否则排队等下一次轮询。 */
  function pushCommand(command) {
    const waiter = state.cmdWaiters.shift()
    if (waiter !== undefined) {
      waiter.resolve(command)
      return
    }
    // 扩展长期不在时别把队列堆爆；旧命令已经没意义了。
    if (state.commands.length >= 32) state.commands.shift()
    state.commands.push(command)
  }

  /**
   * 扩展推上来的整份快照：转成条目、放内存、算好清单、叫醒等刷新的人。
   *
   * 这里刻意不回显任何条目内容：响应里只有站点数与总条数。
   */
  function handleIndex(body) {
    if (!tokenMatches(state.token, body?.token)) {
      return { status: 403, body: { ok: false, error: '凭据不对' } }
    }
    state.lastSeenAt = Date.now()
    const reason = typeof body?.reason === 'string' ? body.reason : ''
    const raw = body?.cookies
    if (!Array.isArray(raw)) {
      // 旧版扩展只推「站点清单」，没有 cookies 数组。以前这里静默当成空快照，
      // 面板就只剩「连上了但什么都没有」，没人能猜到是扩展没重载——于是把这种
      // 情况明确回给扩展（它的弹窗会显示这条错误），并记进 lastPush 备查。
      const shape = body !== null && typeof body === 'object' ? Object.keys(body).join(',') : typeof body
      state.lastPush = {
        at: Date.now(),
        reason,
        ok: false,
        raw: null,
        entries: 0,
        error: `快照里没有 cookies 数组（收到：${shape === '' ? '空对象' : shape}）`,
      }
      return {
        status: 400,
        body: {
          ok: false,
          error: '这个扩展推的还不是 Cookie 快照：请在浏览器扩展页点「重新加载」，再点「读取」',
          shape,
        },
      }
    }
    const entries = raw.map((item) => entryFromExtensionCookie(item)).filter((entry) => entry !== null)
    state.staged = entries
    state.stagedAt = Date.now()
    state.index = indexFromCookies(entries)
    state.indexAt = state.stagedAt
    state.indexReceived = entries.length
    state.lastPush = { at: state.stagedAt, reason, ok: true, raw: raw.length, entries: entries.length }
    const waiter = state.indexWaiters.shift()
    if (waiter !== undefined) waiter.resolve({ ok: true, rows: state.index })
    return { status: 200, body: { ok: true, hosts: state.index.length, total: entries.length } }
  }

  async function handleCommand(request, response, url) {
    if (!tokenMatches(state.token, request.headers['x-mtd-token'])) {
      sendJson(response, 403, { ok: false, error: '凭据不对' })
      return
    }
    state.lastSeenAt = Date.now()
    const wanted = Math.trunc(Number(url.searchParams.get('wait')))
    const hold = Number.isFinite(wanted) && wanted > 0 ? Math.min(wanted, 60_000) : cmdWaitMs
    const queued = state.commands.shift()
    if (queued !== undefined) {
      sendJson(response, 200, queued)
      return
    }
    const command = await waitForSignal(state.cmdWaiters, hold)
    if (command === null) {
      // 没命令就是常态：204 让扩展继续下一个周期。
      response.writeHead(204, { 'cache-control': 'no-store', 'access-control-allow-origin': '*' })
      response.end()
      return
    }
    sendJson(response, 200, command)
  }

  async function route(request, response) {
    try {
      if (request.method === 'OPTIONS') {
        sendJson(response, 204, {})
        return
      }
      const url = new URL(request.url ?? '/', 'http://127.0.0.1')
      const pathname = url.pathname
      if (request.method === 'GET' && (pathname === '/ping' || pathname === '/health')) {
        sendJson(response, 200, {
          ok: true,
          app: BRIDGE_APP,
          port: boundPort,
          connected: connected(),
          autoConnect: extensionIds.length > 0,
        })
        return
      }
      if (request.method === 'POST' && pathname === '/hello') {
        // 免配对：只认登记过的扩展 ID。
        //
        // 浏览器对跨源 fetch 会带真实 Origin（网页无法伪造），所以
        // `Origin: chrome-extension://<id>` 就是扩展的身份证明；本机进程即使
        // 能伪造 Origin，也本来就能读 token 文件，安全级别不变。
        if (extensionIds.length === 0) {
          sendJson(response, 403, {
            ok: false,
            error: '这个扩展 ID 没有登记：请用插件自带 extension/ 目录里那份扩展',
          })
          return
        }
        const origin = String(request.headers.origin ?? '').toLowerCase()
        if (!extensionIds.some((id) => origin === `chrome-extension://${id}`)) {
          sendJson(response, 403, { ok: false, error: '扩展 ID 不在登记范围内：请用插件自带的扩展目录' })
          return
        }
        state.lastSeenAt = Date.now()
        state.connectedAt = Date.now()
        sendJson(response, 200, { ok: true, token: state.token, port: boundPort, auto: true })
        return
      }
      if (request.method === 'POST' && (pathname === '/index' || pathname === '/snapshot')) {
        const result = handleIndex(await readJsonBody(request))
        sendJson(response, result.status, result.body)
        return
      }
      if (request.method === 'GET' && pathname === '/cmd') {
        await handleCommand(request, response, url)
        return
      }
      sendJson(response, 404, { ok: false, error: '没有这个接口' })
    } catch (error) {
      sendJson(response, 400, { ok: false, error: error instanceof Error ? error.message : String(error) })
    }
  }

  async function start() {
    if (state.server !== null) return state
    if (starting !== null) return starting
    starting = (async () => {
      state.token = await getOrCreateBridgeToken(stateDir)
      const server = createServer((request, response) => { void route(request, response) })
      await new Promise((resolve, reject) => {
        server.once('error', (error) => {
          reject(new Error(`回环接收器起不来（127.0.0.1:${boundPort}）：${error.code === 'EADDRINUSE' ? '端口被占用，关掉占用它的程序后重试' : error.message}`))
        })
        server.listen(port, '127.0.0.1', () => {
          const actual = server.address()
          if (actual !== null && typeof actual === 'object' && Number.isInteger(actual.port) && actual.port > 0) boundPort = actual.port
          resolve()
        })
      })
      server.unref?.()
      state.server = server
      state.startedAt = Date.now()
      return state
    })()
    try {
      return await starting
    } catch (error) {
      starting = null
      state.lastError = error instanceof Error ? error.message : String(error)
      throw error
    }
  }

  function indexSummary() {
    const hosts = state.index.reduce((sum, row) => sum + row.count, 0)
    return {
      at: state.indexAt,
      ageSec: state.indexAt > 0 ? Math.max(0, Math.round((Date.now() - state.indexAt) / 1000)) : null,
      hosts: state.index.length,
      total: state.indexReceived > 0 ? state.indexReceived : hosts,
      domains: state.index.slice(0, MAX_INDEX_ROWS),
      truncated: state.index.length > MAX_INDEX_ROWS,
    }
  }

  async function status() {
    try {
      await start()
    } catch (error) {
      return {
        running: false,
        port: boundPort,
        connected: false,
        error: error instanceof Error ? error.message : String(error),
        index: { at: 0, ageSec: null, hosts: 0, total: 0, domains: [], truncated: false },
        lastPush: state.lastPush,
      }
    }
    return {
      running: true,
      port: boundPort,
      connected: connected(),
      connectedAgoSec: state.connectedAt > 0 ? Math.round((Date.now() - state.connectedAt) / 1000) : null,
      autoConnect: extensionIds.length > 0,
      extensionIds: [...extensionIds],
      index: indexSummary(),
      lastPush: state.lastPush,
      tokenPath: bridgeTokenPath(stateDir),
    }
  }

  /**
   * 让扩展重新推一次站点清单（用户点了「读取」或在扩展弹窗里点刷新）。
   *
   * 命令立刻交给挂着长轮询的扩展；扩展不在时最多等 `waitMs`。
   */
  async function refreshIndex(options = {}) {
    await start()
    if (!connected()) {
      throw new Error('浏览器扩展还没连上：在 Chrome / Edge / Brave 里打开扩展页加载插件自带的 extension 目录，几秒内会自动连上')
    }
    const before = state.indexAt
    const waiting = waitForSignal(state.indexWaiters, Number(options.waitMs) > 0 ? Number(options.waitMs) : waitMs)
    pushCommand({ type: 'refresh', id: randomUUID(), at: Date.now() })
    const report = await waiting
    if (report === null || state.indexAt === before) {
      return { ok: false, timedOut: true, index: indexSummary() }
    }
    return { ok: true, index: indexSummary() }
  }

  /**
   * 从最近一次快照里导入选中的站点。
   *
   * 这一步**不再向扩展要数据**：快照在扩展连上时就整份推过来了（`/index`），
   * 这里只是按域名把条目挑出来交给 `onCookies`。于是浏览器关掉也能导，也不
   * 存在第二次往返；快照旧了就点「读取」让扩展重推一份。
   */
  async function importCookies(input = {}) {
    await start()
    if (state.stagedAt === 0) {
      throw new Error('还没收到浏览器的 Cookie 快照：确认扩展已加载、浏览器开着，然后点「读取」')
    }
    const domains = normalizeDomains(input.domains)
    const entries = state.staged.filter((entry) => cookieDomainMatches(entry.domain, domains))
    const job = {
      jobId: randomUUID(),
      domains,
      dryRun: input.dryRun === true,
      verify: input.verify !== false,
      received: state.staged.length,
      snapshotAt: state.stagedAt,
    }
    try {
      const extra = await onCookies(entries, job)
      return { ok: true, ...job, matched: entries.length, ...(extra ?? {}) }
    } catch (error) {
      return {
        ok: false,
        ...job,
        matched: entries.length,
        error: error instanceof Error ? error.message : String(error),
      }
    }
  }

  function dispose() {
    if (state.server !== null) {
      state.server.close()
      state.server = null
    }
    for (const waiter of [...state.cmdWaiters, ...state.indexWaiters]) waiter.resolve(null)
    state.cmdWaiters.length = 0
    state.indexWaiters.length = 0
    state.commands.length = 0
    state.staged = []
    state.stagedAt = 0
    starting = null
  }

  return {
    get port() {
      return boundPort
    },
    tokenPath: bridgeTokenPath(stateDir),
    start,
    status,
    refreshIndex,
    importCookies,
    dispose,
  }
}
