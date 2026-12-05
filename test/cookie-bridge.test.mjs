// 浏览器扩展桥：自动连接、Cookie 快照、本地导入、长轮询刷新、域名过滤。
//
// 这里起的是真的回环 HTTP 服务（端口交给系统分配），再用 fetch 扮演扩展，
// 因为这一层的风险全在「谁能调它」和「过滤器是否真的挡住了别的域」。

import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import {
  BRIDGE_APP,
  DEFAULT_BRIDGE_PORT,
  bridgePort,
  bridgeTokenPath,
  cookieDomainMatches,
  createCookieBridge,
  entryFromExtensionCookie,
  extensionIdFromKey,
  getOrCreateBridgeToken,
  indexFromCookies,
  normalizeDomains,
} from '../lib/cookie-bridge.js'

/** manifest 里登记的公钥推出来的固定扩展 ID：换 key 就等于换 ID，这里钉住。 */
const EXTENSION_ID = 'knmlomlnfijggnfekmelaaalfokjllpk'
const EXTENSION_ORIGIN = `chrome-extension://${EXTENSION_ID}`

test('扩展 ID 由 manifest 的 key 推导：固定、32 位 a-p', async () => {
  const { readFile } = await import('node:fs/promises')
  const manifest = JSON.parse(await readFile(new URL('../extension/manifest.json', import.meta.url), 'utf8'))
  assert.equal(manifest.key.length > 300, true)
  assert.equal(extensionIdFromKey(manifest.key), EXTENSION_ID)
  assert.equal(extensionIdFromKey(''), '')
  assert.equal(extensionIdFromKey('not-base64'), '')
})

/** 扮演扩展：靠 Origin 换 token（没有配对码这条路）。 */
async function hello(base, origin) {
  const response = await fetch(`${base}/hello`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(origin === undefined ? {} : { origin }) },
    body: JSON.stringify({ app: 'mtd-cookie-bridge-extension' }),
  })
  return { status: response.status, body: await response.json() }
}

async function startBridge(overrides = {}) {
  const stateDir = await mkdtemp(join(tmpdir(), 'mtd-bridge-'))
  const calls = []
  const bridge = createCookieBridge({
    stateDir,
    port: 0,
    extensionIds: [EXTENSION_ID],
    waitMs: 3000,
    cmdWaitMs: 200,
    onCookies: async (entries, job) => {
      calls.push({ entries, job })
      return { saved: entries.length }
    },
    ...overrides,
  })
  await bridge.start()
  const status = await bridge.status()
  return { bridge, stateDir, calls, base: `http://127.0.0.1:${status.port}`, status }
}

/** 扮演扩展：连上并拿到 token。 */
async function connect(base) {
  const { body } = await hello(base, EXTENSION_ORIGIN)
  return body.token
}

/** 扮演扩展：推整份 Cookie 快照（值也在里面，和 background.js 一样）。 */
async function pushSnapshot(base, token, cookies) {
  const response = await fetch(`${base}/index`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ token, cookies }),
  })
  return { status: response.status, body: await response.json() }
}

/** 扮演扩展：挂着长轮询等下一条命令。 */
async function nextCommand(base, token, wait = 2000) {
  const response = await fetch(`${base}/cmd?wait=${wait}`, { headers: { 'x-mtd-token': token } })
  if (response.status === 204) return null
  return response.json()
}

/** 一条最小的扩展侧 Cookie。 */
function cookie(name, domain, extra = {}) {
  return { name, value: `v-${name}`, domain, path: '/', ...extra }
}

test('域名清单接受数组与逗号文本，剥协议与路径并去重', () => {
  assert.deepEqual(normalizeDomains(['https://Example.com/path', 'example.com', ' .a.com ', '', 42]), ['example.com', 'a.com'])
  assert.deepEqual(normalizeDomains('a.com, b.com;c.com'), ['a.com', 'b.com', 'c.com'])
  assert.deepEqual(normalizeDomains(null), [])
})

test('站点清单从快照条目算：按域名合并、剥前导点、按条数排序、会话数单算', () => {
  const entries = [
    { name: 'a', value: '1', domain: 'example.com', path: '/' },
    { name: 'b', value: '2', domain: 'example.com', path: '/', expiresAt: 1 },
    { name: 'c', value: '3', domain: 'a.cn', path: '/' },
    { name: 'd', value: '4', domain: 'a.cn', path: '/' },
    { name: 'e', value: '5', domain: 'a.cn', path: '/' },
    null,
  ]
  assert.deepEqual(indexFromCookies(entries), [
    { host: 'a.cn', count: 3, session: 3 },
    { host: 'example.com', count: 2, session: 1 },
  ])
  assert.deepEqual(indexFromCookies(null), [])
})

test('域名过滤覆盖子域，空清单表示全部', () => {
  assert.equal(cookieDomainMatches('.example.com', ['example.com']), true)
  assert.equal(cookieDomainMatches('cdn.example.com', ['example.com']), true)
  assert.equal(cookieDomainMatches('notexample.com', ['example.com']), false)
  assert.equal(cookieDomainMatches('anything.org', []), true)
})

test('扩展的 Cookie 对象转成条目：到期秒换算成毫秒', () => {
  const entry = entryFromExtensionCookie({
    name: 'sid',
    value: 'v',
    domain: '.example.com',
    path: '/x',
    secure: true,
    httpOnly: true,
    expirationDate: 1700000000,
  })
  assert.equal(entry.domain, 'example.com')
  assert.equal(entry.path, '/x')
  assert.equal(entry.hostOnly, false)
  assert.equal(entry.httpOnly, true)
  assert.equal(entry.secure, true)
  assert.equal(entry.expiresAt, 1700000000 * 1000)
  // 没有域 / 没有名字的条目直接丢掉，不能猜。
  assert.equal(entryFromExtensionCookie({ name: 'a', value: 'b' }), null)
  assert.equal(entryFromExtensionCookie({ value: 'b', domain: 'a.com' }), null)
})

test('端口有稳定的默认值，也能用环境变量覆盖', () => {
  assert.equal(bridgePort({}), DEFAULT_BRIDGE_PORT)
  assert.equal(bridgePort({ MTD_COOKIE_BRIDGE_PORT: '61000' }), 61000)
  assert.equal(bridgePort({ MTD_COOKIE_BRIDGE_PORT: 'nope' }), DEFAULT_BRIDGE_PORT)
})

test('token 只生成一次，之后复用', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'mtd-token-'))
  const first = await getOrCreateBridgeToken(dir)
  const second = await getOrCreateBridgeToken(dir)
  assert.equal(first, second)
  assert.equal(first.length, 48)
  assert.equal(bridgeTokenPath(dir).endsWith('multithread-downloader-bridge-token'), true)
})

test('/hello：登记过的扩展凭 Origin 拿 token，其他 Origin 一律拒绝', async () => {
  const { bridge, base } = await startBridge()
  try {
    const good = await hello(base, EXTENSION_ORIGIN)
    assert.equal(good.status, 200)
    assert.equal(good.body.ok, true)
    assert.equal(good.body.auto, true)
    assert.equal(typeof good.body.token, 'string')
    assert.ok(good.body.token.length >= 32)

    const status = await bridge.status()
    assert.equal(status.connected, true)
    assert.equal(status.autoConnect, true)
    assert.equal(JSON.stringify(status).includes(good.body.token), false)

    // 别的扩展、普通网页、干脆不带 Origin：都不给。
    assert.equal((await hello(base, 'chrome-extension://aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa')).status, 403)
    assert.equal((await hello(base, 'https://evil.example')).status, 403)
    assert.equal((await hello(base)).status, 403)
  } finally {
    bridge.dispose()
  }
})

test('/hello：没登记扩展 ID 时明确拒绝，不提示任何码', async () => {
  const { bridge, base } = await startBridge({ extensionIds: [] })
  try {
    const response = await hello(base, EXTENSION_ORIGIN)
    assert.equal(response.status, 403)
    assert.equal(/配对码/.test(String(response.body.error)), false)
    const status = await bridge.status()
    assert.equal(status.autoConnect, false)
    assert.equal(status.connected, false)
  } finally {
    bridge.dispose()
  }
})

test('没有任何配对码接口：/pair 已经不存在', async () => {
  const { bridge, base } = await startBridge()
  try {
    const response = await fetch(`${base}/pair`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ code: 'ABCDEF' }),
    })
    assert.equal(response.status, 404)
  } finally {
    bridge.dispose()
  }
})

test('快照：扩展连上推一次，状态里就有可勾选的站点与总条数', async () => {
  const { bridge, base } = await startBridge()
  try {
    const token = await connect(base)
    // 没有 token 推不动快照。
    assert.equal((await pushSnapshot(base, 'x'.repeat(48), [cookie('a', 'a.com')])).status, 403)

    const pushed = await pushSnapshot(base, token, [
      cookie('a', '.example.com'),
      cookie('b', 'example.com', { expirationDate: 1900000000 }),
      cookie('c', 'a.cn'),
      cookie('d', 'a.cn'),
      cookie('e', 'a.cn'),
    ])
    assert.equal(pushed.status, 200)
    assert.equal(pushed.body.hosts, 2)
    assert.equal(pushed.body.total, 5)

    const status = await bridge.status()
    assert.equal(status.index.hosts, 2)
    assert.equal(status.index.total, 5)
    assert.equal(status.index.ageSec, 0)
    assert.deepEqual(status.index.domains, [
      { host: 'a.cn', count: 3, session: 3 },
      { host: 'example.com', count: 2, session: 1 },
    ])
    // 状态接口里不能出现 Cookie 的值。
    assert.equal(JSON.stringify(status).includes('v-a'), false)
    // 推送诊断：扩展推来几条、认下几条，面板靠它解释「连上了但列表是空的」。
    assert.equal(status.lastPush.ok, true)
    assert.equal(status.lastPush.raw, 5)
    assert.equal(status.lastPush.entries, 5)

    const ping = await (await fetch(`${base}/ping`)).json()
    assert.equal(ping.app, BRIDGE_APP)
    assert.equal(ping.connected, true)
  } finally {
    bridge.dispose()
  }
})

test('旧版扩展只推站点清单（没有 cookies 数组）：明确报错，不当成空快照', async () => {
  const { bridge, base } = await startBridge()
  try {
    const token = await connect(base)
    const response = await fetch(`${base}/index`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token, reason: 'connect', index: [{ host: 'a.com', count: 3 }] }),
    })
    const body = await response.json()
    assert.equal(response.status, 400)
    assert.equal(body.ok, false)
    assert.match(body.error, /重新加载/)
    // 收到的键名要回给扩展/日志，否则没法判断它推的是什么。
    assert.equal(body.shape, 'token,reason,index')

    const status = await bridge.status()
    assert.equal(status.index.hosts, 0)
    assert.equal(status.lastPush.ok, false)
    assert.equal(status.lastPush.raw, null)
    assert.match(status.lastPush.error, /cookies/)
    // 快照没被替换：之后「导入」还是那句「还没收到快照」，而不是悄悄导 0 条。
    await assert.rejects(() => bridge.importCookies({ domains: ['a.com'] }), /还没收到/)
  } finally {
    bridge.dispose()
  }
})

test('长轮询：没命令时挂到超时回 204，有 token 才认得', async () => {
  const { bridge, base } = await startBridge()
  try {
    const anonymous = await fetch(`${base}/cmd`)
    assert.equal(anonymous.status, 403)
    const token = await connect(base)
    const started = Date.now()
    const command = await nextCommand(base, token, 120)
    assert.equal(command, null)
    assert.ok(Date.now() - started >= 100)
  } finally {
    bridge.dispose()
  }
})

test('导入：直接从快照里挑选中域名，不再向扩展要数据', async () => {
  const { bridge, base, calls } = await startBridge()
  try {
    const token = await connect(base)
    await pushSnapshot(base, token, [
      cookie('sid', '.example.com', { expirationDate: 1800000000 }),
      cookie('sid', 'cdn.example.com'),
      cookie('other', 'evil.test'),
    ])

    const started = Date.now()
    const report = await bridge.importCookies({ domains: ['example.com'], verify: false })
    assert.equal(report.ok, true)
    assert.equal(report.matched, 2)
    assert.equal(report.saved, 2)
    // 本地挑数据，不等任何往返：扩展的长轮询那边也没有命令可拿。
    assert.ok(Date.now() - started < 1000)
    assert.equal(await nextCommand(base, token, 100), null)

    assert.equal(calls.length, 1)
    assert.deepEqual(calls[0].entries.map((entry) => entry.name), ['sid', 'sid'])
    assert.deepEqual(calls[0].entries.map((entry) => entry.domain), ['example.com', 'cdn.example.com'])
    assert.equal(calls[0].job.domains[0], 'example.com')
    assert.equal(calls[0].job.dryRun, false)
    assert.ok(calls[0].job.snapshotAt > 0)
  } finally {
    bridge.dispose()
  }
})

test('导入不需要扩展在线：快照推过之后，扩展睡过去也照样导', async () => {
  const { bridge, base, calls } = await startBridge()
  try {
    const token = await connect(base)
    await pushSnapshot(base, token, [cookie('sid', 'a.com')])
    // 没有挂起的长轮询（扩展已经睡回去），也没有排队的命令：导入仍然立刻完成。
    assert.equal(await nextCommand(base, token, 80), null)
    const report = await bridge.importCookies({ domains: ['a.com'], verify: false })
    assert.equal(report.ok, true)
    assert.equal(report.saved, 1)
    assert.equal(calls.length, 1)
  } finally {
    bridge.dispose()
  }
})

test('dryRun 只统计不落盘（onCookies 拿到 dryRun 标记）', async () => {
  const { bridge, base, calls } = await startBridge()
  try {
    const token = await connect(base)
    await pushSnapshot(base, token, [cookie('a', 'a.com')])
    const report = await bridge.importCookies({ domains: [], dryRun: true })
    assert.equal(report.dryRun, true)
    assert.equal(calls[0].job.dryRun, true)
  } finally {
    bridge.dispose()
  }
})

test('导入时 onCookies 抛错：报告 ok:false 带原因，不写任何东西', async () => {
  const { bridge, base } = await startBridge({
    onCookies: async () => {
      throw new Error('磁盘满了')
    },
  })
  try {
    const token = await connect(base)
    await pushSnapshot(base, token, [cookie('a', 'a.com')])
    const report = await bridge.importCookies({ domains: ['a.com'], verify: false })
    assert.equal(report.ok, false)
    assert.equal(report.error, '磁盘满了')
  } finally {
    bridge.dispose()
  }
})

test('还没收到快照就导入 / 还没连上就刷新：直接报错，不挂在那儿等', async () => {
  const { bridge } = await startBridge()
  try {
    await assert.rejects(() => bridge.importCookies({ domains: ['a.com'] }), /快照/)
    await assert.rejects(() => bridge.refreshIndex(), /还没连上/)
  } finally {
    bridge.dispose()
  }
})

test('读取：命令交给扩展，扩展推回新快照后立刻返回', async () => {
  const { bridge, base } = await startBridge()
  try {
    const token = await connect(base)
    await pushSnapshot(base, token, [cookie('old', 'old.com')])
    assert.equal((await bridge.status()).index.hosts, 1)

    const waiting = bridge.refreshIndex({ waitMs: 3000 })
    const command = await nextCommand(base, token)
    assert.equal(command.type, 'refresh')

    const started = Date.now()
    await pushSnapshot(base, token, [cookie('a', 'new.com'), cookie('b', 'new.com'), cookie('c', 'old.com')])
    const report = await waiting
    assert.equal(report.ok, true)
    assert.equal(report.index.hosts, 2)
    assert.equal(report.index.total, 3)
    assert.deepEqual(report.index.domains.map((row) => row.host), ['new.com', 'old.com'])
    assert.ok(Date.now() - started < 1000)
  } finally {
    bridge.dispose()
  }
})

test('扩展不回话时按超时返回，而不是永远等下去', async () => {
  const { bridge, base } = await startBridge({ waitMs: 120 })
  try {
    await connect(base)
    const report = await bridge.refreshIndex({ waitMs: 120 })
    assert.equal(report.ok, false)
    assert.equal(report.timedOut, true)
  } finally {
    bridge.dispose()
  }
})

test('dispose 之后端口不再接受连接', async () => {
  const { bridge, base } = await startBridge()
  await connect(base)
  bridge.dispose()
  await assert.rejects(() => fetch(`${base}/ping`))
})
