/**
 * 站点 Cookie 解析与匹配的单元测试（手动导入）。
 *
 * 全部是纯函数测试：不读本机浏览器、不写设置文件（那部分在 host.test.mjs）。
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  __test,
  applyCookiePatch,
  cookieHeaderValue,
  cookieKey,
  cookieStatus,
  cookieNames,
  cookiePathMatches,
  cookiesForUrl,
  describeCookieEntries,
  domainGroupOf,
  domainMatchesHost,
  entriesFromHeader,
  formatCookieTime,
  groupEntriesByDomain,
  isCookieExpired,
  isValidCookieName,
  mergeCookieEntries,
  normalizeCookieEntry,
  normalizeCookieHost,
  normalizeCookieValue,
  parseCookieFields,
  parseCookieText,
  parseCookieTime,
  parseHttpOnly,
  parseSendScope,
  removeCookieEntry,
} from '../lib/cookies.js'

const AT = Date.parse('2026-11-30T12:00:00Z')

test('normalizeCookieHost：URL、端口、前导点、IP、非法值', () => {
  assert.equal(normalizeCookieHost('https://www.Example.com:8080/a/b'), 'www.example.com')
  assert.equal(normalizeCookieHost('.example.com'), 'example.com')
  assert.equal(normalizeCookieHost('example.com.'), 'example.com')
  assert.equal(normalizeCookieHost('127.0.0.1:3080'), '127.0.0.1')
  assert.equal(normalizeCookieHost('[::1]:3080'), '::1')
  assert.equal(normalizeCookieHost('example.com/path'), null)
  assert.equal(normalizeCookieHost('  '), null)
  assert.equal(normalizeCookieHost(undefined), null)
})

test('domainMatchesHost：子域匹配、相似域不匹配、IP 只精确相等', () => {
  assert.equal(domainMatchesHost('example.com', 'example.com'), true)
  assert.equal(domainMatchesHost('example.com', 'www.example.com'), true)
  assert.equal(domainMatchesHost('.example.com', 'a.b.example.com'), true)
  assert.equal(domainMatchesHost('badexample.com', 'www.example.com'), false)
  assert.equal(domainMatchesHost('.example.com', 'example.com.evil.com'), false)
  assert.equal(domainMatchesHost('1.2.3.4', '1.2.3.4'), true)
  assert.equal(domainMatchesHost('1.2.3.4', '11.2.3.4'), false)
  assert.equal(domainMatchesHost('', 'example.com'), false)
})

test('Cookie 名与值的合法性', () => {
  assert.equal(isValidCookieName('session_id'), true)
  assert.equal(isValidCookieName('dh-auth-VPhEec'), true)
  assert.equal(isValidCookieName(''), false)
  assert.equal(isValidCookieName('a=b'), false)
  assert.equal(isValidCookieName('名字'), false)
  assert.equal(normalizeCookieValue('  abc  '), 'abc')
  assert.equal(normalizeCookieValue('"quoted"'), 'quoted')
  assert.equal(normalizeCookieValue('has;semicolon'), null)
  assert.equal(normalizeCookieValue('bad\u0000'), null)
  assert.equal(normalizeCookieValue(undefined), '')
})

test('cookieHeaderValue / entriesFromHeader / cookieNames 往返', () => {
  const header = cookieHeaderValue([
    { name: 'a', value: '1' },
    { name: 'b', value: '2' },
    { name: 'a', value: 'ignored-same-name' },
    { name: 'empty', value: '' },
    { name: 'bad name', value: 'x' },
  ])
  assert.equal(header, 'a=1; b=2')
  assert.deepEqual(entriesFromHeader(header).map((entry) => [entry.name, entry.value]), [['a', '1'], ['b', '2']])
  assert.deepEqual(cookieNames(header), ['a', 'b'])
  assert.deepEqual(cookieNames([{ name: 'x', value: '1' }]), ['x'])
  assert.equal(cookieHeaderValue(undefined), '')
})

test('normalizeCookieEntry：默认值、路径必须 / 开头、时间戳保留', () => {
  const entry = normalizeCookieEntry({ name: 'sid', value: 'v', domain: '.Example.com', createdAt: 1, expiresAt: 2 })
  assert.deepEqual(entry, {
    name: 'sid',
    value: 'v',
    domain: 'example.com',
    path: '/',
    hostOnly: true,
    httpOnly: false,
    createdAt: 1,
    expiresAt: 2,
  })
  assert.equal(normalizeCookieEntry({ name: 'sid', value: 'v', path: 'relative' }), null)
  assert.equal(normalizeCookieEntry({ value: 'v' }), null)
  assert.equal(normalizeCookieEntry({ name: 'sid', value: 'bad;value' }), null)
  const scoped = normalizeCookieEntry({ name: 'sid', value: 'v', hostOnly: false, httpOnly: true, path: '/dl' })
  assert.equal(scoped.hostOnly, false)
  assert.equal(scoped.httpOnly, true)
  assert.equal(scoped.path, '/dl')
})

test('mergeCookieEntries：同名覆盖、其余保留、属性一起覆盖', () => {
  const merged = mergeCookieEntries(
    [{ name: 'a', value: 'old' }, { name: 'b', value: 'keep' }],
    [{ name: 'a', value: 'new', expiresAt: 123 }, { name: 'c', value: 'added' }],
  )
  assert.deepEqual(merged.map((entry) => entry.name), ['a', 'b', 'c'])
  assert.equal(merged[0].value, 'new')
  assert.equal(merged[0].expiresAt, 123)
  assert.equal(merged[1].value, 'keep')
  assert.deepEqual(removeCookieEntry(merged, 'b').map((entry) => entry.name), ['a', 'c'])
  assert.deepEqual(removeCookieEntry(merged, '').length, 3)
})

test('parseCookieText：Cookie 头、每行一个、表格、Set-Cookie、JSON', () => {
  const header = parseCookieText('a=1; b=2; a=3')
  assert.deepEqual(header.entries.map((entry) => [entry.name, entry.value]), [['a', '3'], ['b', '2']])

  const lines = parseCookieText('sid=abc\nuid=42\nnot a cookie line')
  assert.deepEqual(lines.entries.map((entry) => [entry.name, entry.value]), [['sid', 'abc'], ['uid', '42']])
  assert.equal(lines.warnings.length, 1)

  const table = parseCookieText('Name\tValue\tDomain\nsid\tabc\t.example.com\nuid\t42\texample.com')
  assert.deepEqual(table.entries.map((entry) => [entry.name, entry.value, entry.domain]), [
    ['sid', 'abc', 'example.com'],
    ['uid', '42', 'example.com'],
  ])

  const setCookie = parseCookieText('Set-Cookie: sid=abc; Path=/dl; Domain=.example.com; HttpOnly')
  assert.equal(setCookie.entries.length, 1)
  assert.equal(setCookie.entries[0].domain, 'example.com')
  assert.equal(setCookie.entries[0].path, '/dl')
  assert.equal(setCookie.entries[0].httpOnly, true)

  const json = parseCookieText('[{"name":"sid","value":"abc","domain":".example.com"},{"name":"uid","value":"42"}]')
  assert.deepEqual(json.entries.map((entry) => [entry.name, entry.value, entry.domain]), [
    ['sid', 'abc', 'example.com'],
    ['uid', '42', undefined],
  ])

  const object = parseCookieText('{"sid":"abc","uid":"42"}')
  assert.deepEqual(object.entries.map((entry) => entry.name), ['sid', 'uid'])

  assert.deepEqual(parseCookieText('').entries, [])
  assert.deepEqual(parseCookieText('   ').entries, [])
})

test('parseCookieFields：截图式「名称 / 内容 / 域 …」单条表单（中英文与同行写法）', () => {
  const zh = parseCookieFields(
    [
      '名称', 'dh-auth-VPhEecLKeqRD8oaIzN2Nm7CnfxKhLEOOpKIDWxt1sw',
      '内容', 'v1.eyJ2XJzaWgu',
      '域', '127.0.0.1',
      '路径', '/',
      '发送', '仅限相同站点的连接',
      '可供脚本使用', '否(HtmlOnly)',
      '已创建', '2026年11月5日 星期四 23:03:55',
      '到期', '2026年12月5日 星期六 23:03:55',
    ].join('\n'),
  )
  assert.equal(zh.entry.name, 'dh-auth-VPhEecLKeqRD8oaIzN2Nm7CnfxKhLEOOpKIDWxt1sw')
  assert.equal(zh.entry.value, 'v1.eyJ2XJzaWgu')
  assert.equal(zh.entry.domain, '127.0.0.1')
  assert.equal(zh.entry.path, '/')
  assert.equal(zh.entry.hostOnly, true)
  assert.equal(zh.entry.httpOnly, true)
  assert.equal(formatCookieTime(zh.entry.createdAt), '2026-11-05 23:03:55')
  assert.equal(formatCookieTime(zh.entry.expiresAt), '2026-12-05 23:03:55')

  const inline = parseCookieFields('Name: sid\nValue: abc\nDomain: .example.com\nPath: /dl\n')
  assert.deepEqual([inline.entry.name, inline.entry.value, inline.entry.domain, inline.entry.path], ['sid', 'abc', 'example.com', '/dl'])

  const english = parseCookieFields('Name\nsid\nValue\nabc\nDomain\nexample.com\nSend\nsubdomains')
  assert.equal(english.entry.hostOnly, false)

  // 缺名称或内容时不算一条 Cookie。
  assert.equal(parseCookieFields('名称\n内容\n域\nexample.com'), null)
})

test('parseSendScope / parseHttpOnly：两种写法的对照', () => {
  assert.deepEqual(parseSendScope('仅限相同站点的连接'), { hostOnly: true })
  assert.deepEqual(parseSendScope('包含子域'), { hostOnly: false })
  assert.deepEqual(parseSendScope('subdomains'), { hostOnly: false })
  assert.equal(parseSendScope(''), null)
  assert.equal(parseHttpOnly('否(HttpOnly)'), true)
  assert.equal(parseHttpOnly('是'), false)
  assert.equal(parseHttpOnly('true'), false)
  assert.equal(parseHttpOnly(''), null)
})

test('parseCookieTime：ISO、斜杠、中文日期、非法值', () => {
  assert.equal(parseCookieTime('2026-12-05 23:03:55'), new Date(2026, 11, 5, 23, 3, 55).getTime())
  assert.equal(parseCookieTime('2026/12/5'), new Date(2026, 11, 5).getTime())
  assert.equal(parseCookieTime('2026年12月5日 星期六 23:03:55'), new Date(2026, 11, 5, 23, 3, 55).getTime())
  assert.equal(parseCookieTime(''), null)
  assert.equal(parseCookieTime('不是时间'), null)
  assert.equal(formatCookieTime(0), '')
  assert.equal(formatCookieTime(Number.NaN), '')
})

test('cookiePathMatches：/ 通配、前缀按目录边界、查询串忽略', () => {
  assert.equal(cookiePathMatches('/', '/a/b'), true)
  assert.equal(cookiePathMatches('/dl', '/dl'), true)
  assert.equal(cookiePathMatches('/dl', '/dl/a.iso?x=1'), true)
  assert.equal(cookiePathMatches('/dl', '/download/x'), false)
  assert.equal(cookiePathMatches('', '/anything'), true)
})

test('cookiesForUrl：父域继承、host-only 不外溢、路径与到期筛选', () => {
  const store = {
    'example.com': {
      cookies: [
        { name: 'sid', value: 'root', domain: 'example.com', path: '/', hostOnly: false },
        { name: 'expired', value: 'x', domain: 'example.com', path: '/', hostOnly: false, expiresAt: AT - 1000 },
        { name: 'dl', value: 'yes', domain: 'example.com', path: '/files', hostOnly: false },
        { name: 'hostonly', value: 'no', domain: 'example.com', path: '/', hostOnly: true },
      ],
    },
    'www.example.com': {
      cookies: [{ name: 'mine', value: 'w', domain: 'www.example.com', path: '/', hostOnly: true }],
    },
  }
  const www = cookiesForUrl(store, 'https://www.example.com/files/a.iso', AT)
  assert.equal(www.header, 'mine=w; sid=root; dl=yes')
  assert.deepEqual(www.expired, ['expired'])
  // host-only 的 root 域 Cookie 不会发给子域。
  assert.equal(www.entries.some((entry) => entry.name === 'hostonly'), false)

  const other = cookiesForUrl(store, 'https://static.example.com/a.iso', AT)
  assert.equal(other.header, 'sid=root')
  assert.equal(other.entries.some((entry) => entry.name === 'mine'), false)

  const unrelated = cookiesForUrl(store, 'https://elsewhere.test/a.iso', AT)
  assert.equal(unrelated.header, '')
  assert.deepEqual(cookiesForUrl(store, 'not a url', AT), { header: '', entries: [], expired: [] })
})

test('isCookieExpired：没有到期时间按会话 Cookie 处理', () => {
  assert.equal(isCookieExpired({ name: 'a', value: '1' }, AT), false)
  assert.equal(isCookieExpired({ name: 'a', value: '1', expiresAt: 0 }, AT), false)
  assert.equal(isCookieExpired({ name: 'a', value: '1', expiresAt: AT + 1000 }, AT), false)
  assert.equal(isCookieExpired({ name: 'a', value: '1', expiresAt: AT - 1 }, AT), true)
})

test('groupEntriesByDomain：显式域优先，缺省用 fallback，非法域名丢弃', () => {
  const groups = groupEntriesByDomain(
    [
      { name: 'a', value: '1', domain: '.Example.com' },
      { name: 'b', value: '2' },
      { name: 'c', value: '3', domain: 'bad host' },
    ],
    'fallback.test',
  )
  const map = Object.fromEntries([...groups].map(([host, entries]) => [host, entries.map((entry) => entry.name)]))
  assert.deepEqual(map, { 'example.com': ['a'], 'fallback.test': ['b', 'c'] })
  // fallback 缺失且条目无域时不落盘。
  assert.equal(groupEntriesByDomain([{ name: 'a', value: '1' }], '').size, 0)
})

test('__test 内部工具：表头识别与主机判断', () => {
  assert.equal(__test.isHeaderRow(['Name', 'Value', 'Domain']), true)
  assert.equal(__test.isHeaderRow(['名称', '内容']), true)
  assert.equal(__test.isHeaderRow(['sid', 'abc']), false)
  assert.equal(__test.looksLikeHost('.example.com'), true)
  assert.equal(__test.looksLikeHost('2026-12-05'), false)
  assert.equal(__test.looksLikeHost('/path'), false)
})

test('domainGroupOf：一级域分组、多段公共后缀、IP 与单段主机名', () => {
  assert.equal(domainGroupOf('example.com'), 'example.com')
  assert.equal(domainGroupOf('www.example.com'), 'example.com')
  assert.equal(domainGroupOf('a.b.c.example.com'), 'example.com')
  assert.equal(domainGroupOf('.api.example.co.uk'), 'example.co.uk')
  assert.equal(domainGroupOf('a.b.example.com.cn'), 'example.com.cn')
  assert.equal(domainGroupOf('127.0.0.1'), '127.0.0.1')
  assert.equal(domainGroupOf('localhost'), 'localhost')
  assert.equal(domainGroupOf('not a host'), null)
})

test('cookieStatus：已过期 / 有效 / 会话（没有到期时间）', () => {
  assert.equal(cookieStatus({ expiresAt: AT - 1000 }, AT), 'expired')
  assert.equal(cookieStatus({ expiresAt: AT + 1000 }, AT), 'valid')
  assert.equal(cookieStatus({}, AT), 'session')
  assert.equal(cookieStatus({ expiresAt: 0 }, AT), 'session')
  assert.equal(cookieStatus({ expiresAt: 'nope' }, AT), 'session')
})

test('cookieKey：域 + 路径 + 名称，区分同名不同路径', () => {
  assert.equal(cookieKey({ name: 'sid', domain: 'example.com', path: '/' }), 'example.com|/|sid')
  assert.equal(cookieKey({ name: 'sid', domain: 'example.com', path: '/api' }), 'example.com|/api|sid')
  assert.equal(cookieKey({ name: 'sid', domain: '.EXAMPLE.com' }), 'example.com|/|sid')
  assert.notEqual(
    cookieKey({ name: 'sid', domain: 'example.com', path: '/' }),
    cookieKey({ name: 'sid', domain: 'example.com', path: '/api' }),
  )
})

test('describeCookieEntries：默认不带值、状态已算好、可按一级域分组', () => {
  const entries = [
    { name: 'a', value: 'secret', domain: 'www.example.com', expiresAt: AT - 1 },
    { name: 'b', value: 'v', domain: 'www.example.com', expiresAt: AT + 100000, secure: true },
    { name: 'c', value: 'w', domain: 'www.example.com' },
  ]
  const hidden = describeCookieEntries(entries, { now: AT })
  assert.deepEqual(hidden.map((item) => item.status), ['expired', 'valid', 'session'])
  assert.deepEqual(hidden.map((item) => item.group), ['example.com', 'example.com', 'example.com'])
  assert.equal(JSON.stringify(hidden).includes('secret'), false)
  assert.equal(hidden[0].key, 'www.example.com|/|a')
  assert.equal(hidden[1].secure, true)

  const revealed = describeCookieEntries(entries, { now: AT, reveal: true })
  assert.equal(revealed[0].value, 'secret')

  // 条目没写 domain 时用 host 兜底（老格式的兼容路径）。
  const fromHost = describeCookieEntries([{ name: 'x', value: '1' }], { host: 'a.example.com', now: AT })
  assert.equal(fromHost[0].domain, 'a.example.com')
  assert.equal(fromHost[0].hostOnly, true)
})

test('applyCookiePatch：改值、清到期变会话、改名换键、非法改动报错', () => {
  const entries = [
    { name: 'sid', value: 'old', domain: 'example.com', path: '/', expiresAt: AT + 1000 },
    { name: 'other', value: 'keep', domain: 'example.com' },
  ]
  const updated = applyCookiePatch(entries, 'example.com|/|sid', { value: 'new', expiresAt: null })
  assert.equal(updated[0].value, 'new')
  assert.equal('expiresAt' in updated[0], false)
  assert.equal(updated[1].value, 'keep')

  const renamed = applyCookiePatch(entries, 'example.com|/|sid', { name: 'token' })
  assert.equal(renamed[0].name, 'token')
  assert.equal(cookieKey(renamed[0]), 'example.com|/|token')

  assert.throws(() => applyCookiePatch(entries, 'example.com|/|nope', {}), /找不到这条 Cookie/)
  assert.throws(() => applyCookiePatch(entries, 'example.com|/|sid', { name: 'bad name' }), /不合法/)
})

test('mergeCookieEntries：同名不同路径是两条 Cookie，同键才覆盖', () => {
  const merged = mergeCookieEntries(
    [{ name: 'sid', value: 'root', domain: 'example.com', path: '/' }],
    [
      { name: 'sid', value: 'api', domain: 'example.com', path: '/api' },
      { name: 'sid', value: 'root2', domain: 'example.com', path: '/' },
    ],
  )
  assert.deepEqual(merged.map((entry) => `${entry.path}=${entry.value}`), ['/=root2', '/api=api'])
})
