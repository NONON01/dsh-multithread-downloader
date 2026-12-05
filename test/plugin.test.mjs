/**
 * 插件装配层的测试：apply() 注册了什么、dispose 后是否撤干净、路由是否可用。
 *
 * 这里用假 ctx（只实现 tools / webServer / effect / inject），不启动 DSH，
 * 也不会访问外网；pick-directory 只发 probe，不弹真实对话框。
 */
import { mkdtemp, rm } from 'node:fs/promises'
import { Readable } from 'node:stream'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import assert from 'node:assert/strict'
import { __test } from '../index.js'

const { apply, TOOL_PARAMETERS, TASK_SCHEMA, COOKIES_TOOL_PARAMETERS, COOKIES_OUTPUT_SCHEMA } = __test

function fakeCtx() {
  const tools = new Map()
  const routes = []
  const effects = []
  const scoped = {
    effect: (factory) => {
      effects.push(factory())
    },
    systemPrompt: { section: () => () => {} },
    skills: { register: () => () => {} },
  }
  const ctx = {
    tools: {
      register(tool) {
        tools.set(tool.name, tool)
        return () => tools.delete(tool.name)
      },
      get(name) {
        return tools.get(name)
      },
    },
    webServer: {
      register(route) {
        routes.push(route)
        return () => {
          const index = routes.indexOf(route)
          if (index >= 0) routes.splice(index, 1)
        }
      },
    },
    effect(factory) {
      effects.push(factory())
    },
    inject(_names, callback) {
      callback(scoped)
    },
  }
  return { ctx, tools, routes, effects }
}

function fakeRequest(body, headers = {}) {
  const request = Readable.from([Buffer.from(JSON.stringify(body))])
  request.method = 'POST'
  request.headers = { host: '127.0.0.1:64967', 'content-type': 'application/json', ...headers }
  request.socket = { remoteAddress: '127.0.0.1' }
  return request
}

function fakeResponse() {
  const response = {
    status: 0,
    headers: null,
    text: '',
    writeHead(status, headers) {
      this.status = status
      this.headers = headers
      return this
    },
    end(text = '') {
      this.text = String(text)
      return this
    },
  }
  return response
}

async function callRoute(routes, path, body) {
  const route = routes.find((entry) => entry.path === path)
  assert.ok(route !== undefined, `路由必须注册：${path}`)
  const response = fakeResponse()
  await route.handler(fakeRequest(body), response)
  return { status: response.status, body: JSON.parse(response.text) }
}

test('apply registers four tools and eighteen routes, and dispose removes them all', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'mtd-apply-'))
  const previousProfile = process.env.DSH_PROFILE_DIR
  process.env.DSH_PROFILE_DIR = directory
  const { ctx, tools, routes, effects } = fakeCtx()
  try {
    apply(ctx, { directory, loadAdaptive: false, siteAdaptive: false })
    assert.deepEqual([...tools.keys()].sort(), ['cookies', 'doh_lookup', 'downloader', 'http_probe'])
    assert.deepEqual(
      routes.map((route) => route.path).sort(),
      [
        '/api/mtd/add',
        '/api/mtd/control',
        '/api/mtd/cookies/bridge/import',
        '/api/mtd/cookies/bridge/refresh',
        '/api/mtd/cookies/bridge/status',
        '/api/mtd/cookies/firefox/import',
        '/api/mtd/cookies/firefox/scan',
        '/api/mtd/cookies/get',
        '/api/mtd/cookies/list',
        '/api/mtd/cookies/parse',
        '/api/mtd/cookies/remove',
        '/api/mtd/cookies/save',
        '/api/mtd/cookies/update',
        '/api/mtd/pick-directory',
        '/api/mtd/settings',
        '/api/mtd/state',
        '/api/mtd/summary',
      ].sort(),
    )
    for (const dispose of effects) dispose()
    assert.equal(tools.size, 0, 'dispose 后工具表必须清空')
    assert.equal(routes.length, 0, 'dispose 后路由必须撤销')
  } finally {
    if (previousProfile === undefined) delete process.env.DSH_PROFILE_DIR
    else process.env.DSH_PROFILE_DIR = previousProfile
    await rm(directory, { recursive: true, force: true })
  }
})

test('pick-directory probes the DSH picker capability without opening anything', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'mtd-pick-'))
  const previousProfile = process.env.DSH_PROFILE_DIR
  process.env.DSH_PROFILE_DIR = directory
  const { ctx, routes, effects } = fakeCtx()
  try {
    apply(ctx, { directory, loadAdaptive: false, siteAdaptive: false })
    // 没有 directoryPicker 服务的 Host：只回报不可用，不弹任何界面。
    const missing = await callRoute(routes, '/api/mtd/pick-directory', { probe: true })
    assert.equal(missing.status, 200)
    assert.equal(missing.body.ok, true)
    assert.equal(missing.body.available, false)
    assert.equal(missing.body.mode, null)
    assert.doesNotMatch(JSON.stringify(missing.body), /is not defined/)
  } finally {
    for (const dispose of effects) dispose()
    if (previousProfile === undefined) delete process.env.DSH_PROFILE_DIR
    else process.env.DSH_PROFILE_DIR = previousProfile
    await rm(directory, { recursive: true, force: true })
  }
})

test('pick-directory reports the native capability when the Host provides one', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'mtd-pick-native-'))
  const previousProfile = process.env.DSH_PROFILE_DIR
  process.env.DSH_PROFILE_DIR = directory
  const { ctx, routes, effects } = fakeCtx()
  const picked = []
  ctx.get = (name) => (name === 'directoryPicker'
    ? { capability: () => ({ kind: 'native', pick: async () => { picked.push(true); return join(directory, 'sub') } }) }
    : undefined)
  try {
    apply(ctx, { directory, loadAdaptive: false, siteAdaptive: false })
    const probe = await callRoute(routes, '/api/mtd/pick-directory', { probe: true })
    assert.equal(probe.body.available, true)
    assert.equal(probe.body.mode, 'native')
    assert.equal(picked.length, 0, 'probe 不得真正打开选择器')
    const chosen = await callRoute(routes, '/api/mtd/pick-directory', {})
    assert.equal(chosen.body.path, join(directory, 'sub'))
    assert.equal(picked.length, 1)
  } finally {
    for (const dispose of effects) dispose()
    if (previousProfile === undefined) delete process.env.DSH_PROFILE_DIR
    else process.env.DSH_PROFILE_DIR = previousProfile
    await rm(directory, { recursive: true, force: true })
  }
})

test('tool parameters declare every option the tool actually reads', () => {
  const properties = TOOL_PARAMETERS.properties
  for (const key of [
    'action', 'url', 'urls', 'mirrors', 'headers', 'sha256', 'checksum', 'id',
    'directory', 'filename', 'threads', 'singleThread', 'limit', 'waitSeconds',
    'forceDisplay', 'doh', 'dohProvider', 'github',
  ]) {
    assert.ok(properties[key] !== undefined, `TOOL_PARAMETERS 缺少 ${key}`)
  }
  assert.deepEqual(TOOL_PARAMETERS.required, ['action'])
})

test('cookies 工具的参数覆盖保存 / 列出 / 删除', () => {
  const properties = COOKIES_TOOL_PARAMETERS.properties
  for (const key of ['action', 'url', 'host', 'text', 'entries', 'name']) {
    assert.ok(properties[key] !== undefined, `COOKIES_TOOL_PARAMETERS 缺少 ${key}`)
  }
  assert.deepEqual(COOKIES_TOOL_PARAMETERS.required, ['action'])
  assert.deepEqual(properties.action.enum, ['save', 'list', 'remove'])
  // 条目必须有 name 与 value，其余属性可选。
  assert.deepEqual(properties.entries.items.required, ['name', 'value'])
})

test('cookies 工具走同一套 manager：save → list → remove', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'mtd-cookies-tool-'))
  const previousProfile = process.env.DSH_PROFILE_DIR
  process.env.DSH_PROFILE_DIR = directory
  const { ctx, tools, effects } = fakeCtx()
  try {
    apply(ctx, { directory, loadAdaptive: false, siteAdaptive: false })
    const tool = tools.get('cookies')
    assert.ok(tool !== undefined)
    const saved = await tool.execute({ action: 'save', host: 'example.com', text: 'sid=abc; uid=42' }, {})
    assert.equal(saved.ok, true)
    assert.equal(saved.host, undefined)
    assert.equal(saved.total, 2)
    const listed = await tool.execute({ action: 'list' }, {})
    assert.equal(listed.sites.length, 1)
    assert.deepEqual(listed.sites[0].names, ['sid', 'uid'])
    assert.equal(JSON.stringify(listed).includes('abc'), false, 'list 不回传 Cookie 值')
    const removed = await tool.execute({ action: 'remove', host: 'example.com', name: 'sid' }, {})
    assert.equal(removed.removed, 1)
    const after = await tool.execute({ action: 'list' }, {})
    assert.deepEqual(after.sites[0].names, ['uid'])
    const missing = await tool.execute({ action: 'save', text: 'sid=abc' }, {})
    assert.equal(missing.ok, false)
    assert.match(missing.error, /缺少域名/)
    const unknown = await tool.execute({ action: 'nope' }, {})
    assert.equal(unknown.ok, false)
  } finally {
    for (const dispose of effects) dispose()
    if (previousProfile === undefined) delete process.env.DSH_PROFILE_DIR
    else process.env.DSH_PROFILE_DIR = previousProfile
    await rm(directory, { recursive: true, force: true })
  }
})


/** 极简 schema 校验：只覆盖工具输出用到的 type / properties / items / additionalProperties。 */
function assertMatchesSchema(value, schema, path = 'value') {
  if (schema === undefined) return
  if (schema.type === 'object') {
    assert.equal(typeof value, 'object', `${path} 应为对象`)
    assert.ok(value !== null && !Array.isArray(value), `${path} 应为对象`)
    for (const key of Object.keys(value)) {
      assert.ok(schema.properties[key] !== undefined, `${path}.${key} 未在 schema 里声明`)
    }
    for (const [key, child] of Object.entries(schema.properties)) {
      if (value[key] === undefined) continue
      assertMatchesSchema(value[key], child, `${path}.${key}`)
    }
    if (schema.additionalProperties === false) {
      for (const key of Object.keys(value)) {
        assert.ok(schema.properties[key] !== undefined, `${path}.${key} 未在 schema 里声明`)
      }
    }
    return
  }
  if (schema.type === 'array') {
    assert.ok(Array.isArray(value), `${path} 应为数组`)
    for (const [index, item] of value.entries()) assertMatchesSchema(item, schema.items, `${path}[${index}]`)
    return
  }
  if (schema.type === 'string') {
    assert.equal(typeof value, 'string', `${path} 应为 string`)
    return
  }
  if (schema.type === 'integer') {
    assert.equal(Number.isInteger(value), true, `${path} 应为 integer`)
    return
  }
  if (schema.type === 'boolean') {
    assert.equal(typeof value, 'boolean', `${path} 应为 boolean`)
  }
}

test('cookies 工具的每种输出都符合声明的 schema（多字段/空值都会被 DSH 拒绝）', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'mtd-cookies-schema-'))
  const previousProfile = process.env.DSH_PROFILE_DIR
  process.env.DSH_PROFILE_DIR = directory
  const { ctx, tools, effects } = fakeCtx()
  try {
    apply(ctx, { directory, loadAdaptive: false, siteAdaptive: false })
    const tool = tools.get('cookies')
    const outputs = [
      await tool.execute({ action: 'save', host: 'example.com', text: 'sid=abc' }, {}),
      await tool.execute({ action: 'list' }, {}),
      await tool.execute({ action: 'remove', host: 'example.com', name: 'sid' }, {}),
      await tool.execute({ action: 'remove' }, {}),
      await tool.execute({ action: 'remove', host: 'example.com' }, {}),
      await tool.execute({ action: 'save', text: 'sid=abc' }, {}),
      await tool.execute({ action: 'nope' }, {}),
    ]
    for (const output of outputs) assertMatchesSchema(output, COOKIES_OUTPUT_SCHEMA)
  } finally {
    for (const dispose of effects) dispose()
    if (previousProfile === undefined) delete process.env.DSH_PROFILE_DIR
    else process.env.DSH_PROFILE_DIR = previousProfile
    await rm(directory, { recursive: true, force: true })
  }
})

test('task schema declares the fields list actually returns', () => {
  const keys = Object.keys(TASK_SCHEMA.properties)
  for (const key of [
    'remainingBytes', 'etaSeconds', 'visibleInUi', 'origin', 'doh', 'dohProvider',
    'github', 'forceDisplay', 'checksum', 'fingerprint', 'siteKey', 'siteThrottle',
    'riskRetries', 'riskNote',
  ]) {
    assert.ok(keys.includes(key), `TASK_SCHEMA 缺少 ${key}`)
  }
})
