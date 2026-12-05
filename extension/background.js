// MV3 service worker：连上本机下载器插件后，立刻把整份 Cookie 快照推过去，
// 然后挂着长轮询。面板上的勾选与导入都在 Host 那边完成——它拿着这份快照直接
// 写库，不需要再回来问一次；点「读取」时这里重推一份。
//
// 读的是浏览器自己解密好的值（chrome.cookies API），不碰磁盘上的加密库，也
// 不需要浏览器重启。
//
// 只和 127.0.0.1 通信。凭据来自 manifest 里固定的 `key`：插件据此算出扩展 ID，
// 向 /hello 发一次请求（浏览器会带上 chrome-extension://<id> 的 Origin）就换到
// token。加载完扩展即连上，不需要人抄任何码。

const ALARM = 'mtd-bridge-poll'
const DEFAULT_PORT = '53821'
/** 一条长轮询挂多久：命令一到插件那边就立刻返回。 */
const CMD_WAIT_SECONDS = 25
/** 挂几轮再睡：MV3 的 alarm 最低 30 秒，这几轮能把「等命令」的窗口拉长。 */
const LOOP_LIMIT = 4

/** 本次 service worker 醒来是否已经推过快照（睡醒后再推一次）。 */
let wakePushed = false
let running = false

async function say(patch) {
  await chrome.storage.local.set(patch)
}

/** 从 Cookie 的 domain 取站点名：去掉前导点、转小写。 */
function hostOf(domain) {
  const text = String(domain ?? '').trim().toLowerCase().replace(/^\./, '').replace(/\.$/, '')
  return text === '' ? '' : text
}

/**
 * 全量 Cookie → 快照（值一起带上，Host 导入时就不用再回来问）。
 *
 * 只留 Host 需要的字段，省掉浏览器特有的多余属性。
 */
async function readSnapshot() {
  const all = await chrome.cookies.getAll({})
  const cookies = []
  for (const cookie of all) {
    if (hostOf(cookie.domain) === '') continue
    cookies.push({
      name: cookie.name,
      value: cookie.value,
      domain: cookie.domain,
      path: cookie.path,
      secure: cookie.secure,
      httpOnly: cookie.httpOnly,
      sameSite: cookie.sameSite,
      expirationDate: cookie.expirationDate,
      hostOnly: cookie.hostOnly,
    })
  }
  return cookies
}

/**
 * 拿 token：优先用存过的；没有（或插件重置了）就凭 Origin 向 /hello 自动要。
 * 端口固定，但记住上次成功的那个也无害。
 */
async function connect() {
  const stored = await chrome.storage.local.get({ token: '', port: DEFAULT_PORT })
  if (stored.token !== '') return { token: stored.token, port: String(stored.port || DEFAULT_PORT) }
  try {
    const response = await fetch(`http://127.0.0.1:${DEFAULT_PORT}/hello`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      cache: 'no-store',
      body: JSON.stringify({ app: 'mtd-cookie-bridge-extension' }),
    })
    const body = await response.json().catch(() => ({}))
    if (response.ok && body.ok === true && typeof body.token === 'string' && body.token !== '') {
      const port = String(body.port || DEFAULT_PORT)
      await chrome.storage.local.set({ token: body.token, port, connectedAt: Date.now() })
      return { token: body.token, port }
    }
  } catch {
    // 插件面板没打开、接收器没起来：等下一轮。
  }
  return { token: '', port: DEFAULT_PORT }
}

async function forgetToken() {
  await chrome.storage.local.remove(['token', 'connectedAt'])
}

/** 推快照。`reason` 只用于弹窗里的展示。 */
async function pushSnapshot(token, port, reason) {
  const cookies = await readSnapshot()
  const hosts = new Set(cookies.map((cookie) => hostOf(cookie.domain)))
  try {
    const response = await fetch(`http://127.0.0.1:${port}/index`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-mtd-token': token },
      cache: 'no-store',
      body: JSON.stringify({ token, reason, cookies }),
    })
    if (response.status === 403) {
      await forgetToken()
      return false
    }
    const body = await response.json().catch(() => ({}))
    const ok = response.ok && body.ok === true
    await say({
      lastPush: {
        at: Date.now(),
        reason,
        hosts: hosts.size,
        total: cookies.length,
        // Host 那边真正认下来的站点数：自己数的和它认下的不一致，就是推送格式
        // 对不上（例如扩展是旧版），弹窗里能一眼看出来。
        accepted: Number.isFinite(Number(body.hosts)) ? Number(body.hosts) : null,
        ok,
        error: ok ? '' : String(body.error || response.status),
      },
    })
    return ok
  } catch (error) {
    await say({
      lastPush: { at: Date.now(), reason, ok: false, error: String(error && error.message ? error.message : error) },
    })
    return false
  }
}

/** 长轮询一次：有命令立刻返回，没有就挂到超时（返回 null）。 */
async function waitCommand(token, port) {
  try {
    const response = await fetch(`http://127.0.0.1:${port}/cmd?wait=${CMD_WAIT_SECONDS}`, {
      headers: { 'x-mtd-token': token },
      cache: 'no-store',
    })
    if (response.status === 204) return null
    if (response.status === 403) {
      await forgetToken()
      return null
    }
    if (!response.ok) return null
    return await response.json().catch(() => null)
  } catch {
    return null
  }
}

async function loop() {
  if (running) return
  running = true
  try {
    const { token, port } = await connect()
    if (token === '') return
    if (!wakePushed) wakePushed = await pushSnapshot(token, port, 'connect')
    for (let step = 0; step < LOOP_LIMIT; step += 1) {
      const command = await waitCommand(token, port)
      if (command === null) break
      // 目前只有一种命令：重推快照。别的类型忽略，别把循环卡死。
      if (command.type === 'refresh') await pushSnapshot(token, port, 'refresh')
    }
  } finally {
    running = false
  }
}

function ensureAlarm() {
  // 30 秒是 MV3 允许的最短周期；它也是「service worker 被回收后重新挂上长轮询」的兜底。
  void chrome.alarms.create(ALARM, { periodInMinutes: 0.5 })
}

function forcePush() {
  wakePushed = false
  void loop()
}

chrome.runtime.onInstalled.addListener(() => {
  ensureAlarm()
  void loop()
})
chrome.runtime.onStartup.addListener(() => {
  ensureAlarm()
  void loop()
})
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === ALARM) void loop()
})
chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message) return
  if (message.type === 'mtd-poke') {
    ensureAlarm()
    forcePush()
    sendResponse({ ok: true })
  }
})

ensureAlarm()
void loop()
