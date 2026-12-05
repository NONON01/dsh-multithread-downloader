// Firefox Cookie 直接读取：profiles.ini 解析、配置枚举、cookies.sqlite 读取。
//
// 全部在临时目录里造合成的 Firefox 配置（真的 profiles.ini + 真的 cookies.sqlite），
// 不读本机浏览器、不访问外网。
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { DatabaseSync } from 'node:sqlite'
import {
  firefoxCookieToEntry,
  firefoxCookiesDbPath,
  firefoxProfileRoots,
  listFirefoxProfiles,
  parseProfilesIni,
  readFirefoxCookies,
} from '../lib/firefox.js'

const MOZ_COOKIES = `CREATE TABLE moz_cookies (
  id INTEGER PRIMARY KEY,
  originAttributes TEXT NOT NULL DEFAULT '',
  name TEXT NOT NULL,
  value TEXT NOT NULL,
  host TEXT NOT NULL,
  path TEXT NOT NULL,
  expiry INTEGER NOT NULL DEFAULT 0,
  lastAccessed INTEGER NOT NULL DEFAULT 0,
  creationTime INTEGER NOT NULL DEFAULT 0,
  isSecure INTEGER NOT NULL DEFAULT 0,
  isHttpOnly INTEGER NOT NULL DEFAULT 0,
  inBrowserElement INTEGER NOT NULL DEFAULT 0,
  sameSite INTEGER NOT NULL DEFAULT 0,
  rawSameSite INTEGER NOT NULL DEFAULT 0,
  schemeMap INTEGER NOT NULL DEFAULT 0
)`

/** 造一个配置目录：写 profiles.ini 里对应的那一条 + cookies.sqlite。 */
async function makeProfile(root, { relative, name, rows = [], defaultProfile = true }) {
  await mkdir(join(root, relative), { recursive: true })
  const dir = join(root, relative)
  const db = new DatabaseSync(firefoxCookiesDbPath(dir))
  db.exec(MOZ_COOKIES)
  const insert = db.prepare(
    'INSERT INTO moz_cookies (name, value, host, path, expiry, creationTime, isSecure, isHttpOnly) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
  )
  for (const row of rows) {
    insert.run(
      row.name,
      row.value,
      row.host,
      row.path ?? '/',
      row.expiry ?? 0,
      row.creationTime ?? 0,
      row.isSecure === true ? 1 : 0,
      row.isHttpOnly === true ? 1 : 0,
    )
  }
  db.close()
  const ini = await readIni(root)
  const entry = [
    `[Profile${ini.count}]`,
    `Name=${name ?? relative}`,
    'IsRelative=1',
    `Path=${relative}`,
    ...(defaultProfile ? ['Default=1'] : []),
    '',
  ].join('\n')
  await writeFile(join(root, 'profiles.ini'), `${ini.text}${entry}`, 'utf8')
  return dir
}

async function readIni(root) {
  try {
    const { readFile } = await import('node:fs/promises')
    const text = await readFile(join(root, 'profiles.ini'), 'utf8')
    const count = (text.match(/^\[Profile\d+\]$/gm) ?? []).length
    return { text, count }
  } catch {
    return { text: '[General]\nStartWithLastProfile=1\n\n', count: 0 }
  }
}

const NOW_US = BigInt(Date.now()) * 1000n

test('parseProfilesIni 认出 Profile 段、相对路径与否、默认标记', () => {
  const parsed = parseProfilesIni(`[General]
StartWithLastProfile=1

[Profile0]
Name=default
IsRelative=1
Path=Profiles/aaa.default
Default=1

[Profile1]
Name=work
IsRelative=1
Path=Profiles/bbb.work
`)
  assert.deepEqual(parsed.map((item) => [item.name, item.path, item.isRelative, item.isDefault]), [
    ['default', 'Profiles/aaa.default', true, true],
    ['work', 'Profiles/bbb.work', true, false],
  ])
})

test('parseProfilesIni：[Install…] 的 Default 覆盖 Profile 的 Default=1', () => {
  const parsed = parseProfilesIni(`[Profile0]
Name=old
Path=Profiles/old.default
Default=1

[Profile1]
Name=new
Path=Profiles/new.default-release

[Install4F96D1932A9F858E]
Default=Profiles/new.default-release
Locked=1
`)
  assert.deepEqual(parsed.map((item) => item.isDefault), [false, true])
})

test('parseProfilesIni：空文本、注释、非 Profile 段都不产生条目', () => {
  assert.deepEqual(parseProfilesIni(''), [])
  assert.deepEqual(parseProfilesIni('[General]\n; Path=nope\nfoo=bar\n'), [])
  assert.deepEqual(parseProfilesIni('[Profile0]\nName=x\n'), [])
})

test('firefoxProfileRoots 只列真的存在的配置根目录（Windows）', async () => {
  const base = await mkdtemp(join(tmpdir(), 'mtd-ff-roots-'))
  try {
    assert.deepEqual(firefoxProfileRoots({ APPDATA: base }, 'win32'), [])
    await mkdir(join(base, 'Mozilla', 'Firefox'), { recursive: true })
    const roots = firefoxProfileRoots({ APPDATA: base }, 'win32')
    assert.equal(roots.length, 1)
    assert.match(roots[0], /Mozilla[\\/]Firefox$/)
  } finally {
    await rm(base, { recursive: true, force: true })
  }
})

test('firefoxProfileRoots 覆盖 Linux 的 snap / flatpak 路径', async () => {
  const home = await mkdtemp(join(tmpdir(), 'mtd-ff-home-'))
  try {
    assert.deepEqual(firefoxProfileRoots({ HOME: home }, 'linux'), [])
    await mkdir(join(home, '.mozilla', 'firefox'), { recursive: true })
    await mkdir(join(home, 'snap', 'firefox', 'common', '.mozilla', 'firefox'), { recursive: true })
    const roots = firefoxProfileRoots({ HOME: home }, 'linux')
    assert.equal(roots.length, 2)
    assert.match(roots[0], /\.mozilla[\\/]firefox$/)
    assert.match(roots[1], /snap/)
  } finally {
    await rm(home, { recursive: true, force: true })
  }
})

test('listFirefoxProfiles：条数与会话条数、默认配置排第一、id 用相对路径', async () => {
  const root = await mkdtemp(join(tmpdir(), 'mtd-ff-list-'))
  try {
    await makeProfile(root, { relative: 'Profiles/b.default-release', name: 'default-release', defaultProfile: false })
    await makeProfile(root, {
      relative: 'Profiles/a.work',
      name: 'work',
      defaultProfile: true,
      rows: [
        { name: 'sid', value: 'abc', host: 'example.com', expiry: NOW_US + 86_400_000_000n },
        { name: 'tmp', value: '1', host: '.example.com', expiry: 0 },
        { name: 'other', value: '2', host: 'other.test', expiry: NOW_US + 1000n },
      ],
    })
    const profiles = await listFirefoxProfiles({ roots: [root] })
    assert.equal(profiles.length, 2)
    assert.equal(profiles[0].profile, 'work', '默认配置排第一')
    assert.equal(profiles[0].default, true)
    assert.equal(profiles[0].cookies, 3)
    assert.equal(profiles[0].session, 1)
    assert.equal(profiles[0].readable, true)
    assert.equal(profiles[0].error, null)
    assert.match(profiles[0].id, /Profiles\/a\.work$/)
    assert.ok(!profiles[0].id.includes(root), 'id 不能带绝对路径')
    assert.equal(profiles[1].cookies, 0)
    assert.equal(profiles[1].readable, true)
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('listFirefoxProfiles：没有 cookies.sqlite 的配置给出原因而不是抛错', async () => {
  const root = await mkdtemp(join(tmpdir(), 'mtd-ff-empty-'))
  try {
    await writeFile(join(root, 'profiles.ini'), '[Profile0]\nName=blank\nIsRelative=1\nPath=Profiles/blank\nDefault=1\n', 'utf8')
    await mkdir(join(root, 'Profiles', 'blank'), { recursive: true })
    const profiles = await listFirefoxProfiles({ roots: [root] })
    assert.equal(profiles.length, 1)
    assert.equal(profiles[0].readable, false)
    assert.match(profiles[0].error, /还没有 Cookie 库/)
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('listFirefoxProfiles：坏库（不是 sqlite）也只是 readable=false', async () => {
  const root = await mkdtemp(join(tmpdir(), 'mtd-ff-bad-'))
  try {
    await writeFile(join(root, 'profiles.ini'), '[Profile0]\nName=bad\nIsRelative=1\nPath=Profiles/bad\n', 'utf8')
    await mkdir(join(root, 'Profiles', 'bad'), { recursive: true })
    await writeFile(firefoxCookiesDbPath(join(root, 'Profiles', 'bad')), 'not a database', 'utf8')
    const profiles = await listFirefoxProfiles({ roots: [root] })
    assert.equal(profiles.length, 1)
    assert.equal(profiles[0].readable, false)
    assert.ok(typeof profiles[0].error === 'string' && profiles[0].error !== '')
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('readFirefoxCookies：域/路径/到期/会话/标志位都翻译成条目', async () => {
  const root = await mkdtemp(join(tmpdir(), 'mtd-ff-read-'))
  try {
    const dir = await makeProfile(root, {
      relative: 'Profiles/r.default',
      name: 'r',
      rows: [
        { name: 'sid', value: 'abc', host: 'example.com', path: '/', expiry: NOW_US + 3_600_000_000n, creationTime: NOW_US - 1000n, isSecure: true, isHttpOnly: true },
        { name: 'wide', value: 'w', host: '.example.com', path: '/api', expiry: 0 },
      ],
    })
    const { entries, total, skipped } = await readFirefoxCookies(dir)
    assert.equal(total, 2)
    assert.equal(skipped, 0)
    const sid = entries.find((entry) => entry.name === 'sid')
    assert.equal(sid.domain, 'example.com')
    assert.equal(sid.hostOnly, true)
    assert.equal(sid.httpOnly, true)
    assert.equal(sid.secure, true)
    assert.equal(sid.expiresAt, Math.round(Number(NOW_US + 3_600_000_000n) / 1000))
    assert.equal(sid.createdAt, Math.round(Number(NOW_US - 1000n) / 1000))
    const wide = entries.find((entry) => entry.name === 'wide')
    assert.equal(wide.hostOnly, false, '前导点 = 包含子域')
    assert.equal(wide.path, '/api')
    assert.equal(wide.expiresAt, undefined, '会话 Cookie 没有到期时间')
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('readFirefoxCookies：复制副本这条路读到同样的条目（forceCopy）', async () => {
  const root = await mkdtemp(join(tmpdir(), 'mtd-ff-copy-'))
  try {
    const dir = await makeProfile(root, {
      relative: 'Profiles/c.default',
      name: 'c',
      rows: [{ name: 'a', value: '1', host: 'copy.test', expiry: NOW_US + 1000n }],
    })
    const direct = await readFirefoxCookies(dir)
    const copied = await readFirefoxCookies(dir, { forceCopy: true })
    assert.deepEqual(copied.entries, direct.entries)
    assert.equal(copied.total, 1)
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('readFirefoxCookies：空值、重复键与非法域被跳过并计数', async () => {
  const root = await mkdtemp(join(tmpdir(), 'mtd-ff-skip-'))
  try {
    const dir = await makeProfile(root, {
      relative: 'Profiles/s.default',
      name: 's',
      rows: [
        { name: 'keep', value: 'v', host: 'dup.test' },
        { name: 'keep', value: 'v2', host: 'dup.test' },
        { name: 'empty', value: '', host: 'dup.test' },
        { name: 'badhost', value: 'x', host: 'not a host' },
      ],
    })
    const { entries, total, skipped } = await readFirefoxCookies(dir)
    assert.equal(total, 4)
    assert.deepEqual(entries.map((entry) => entry.name), ['keep'])
    assert.equal(skipped, 3)
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('readFirefoxCookies：缺库时明确报错（不静默返回空）', async () => {
  const root = await mkdtemp(join(tmpdir(), 'mtd-ff-missing-'))
  try {
    await assert.rejects(() => readFirefoxCookies(root), /还没有 Cookie 库/)
    await assert.rejects(() => readFirefoxCookies(''), /没有指定 Firefox 配置目录/)
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

test('firefoxCookieToEntry：坏行与非法域返回 null，路径缺省为 /', () => {
  assert.equal(firefoxCookieToEntry(null), null)
  assert.equal(firefoxCookieToEntry({ name: 'a', value: '1', host: 'not a host' }), null)
  const entry = firefoxCookieToEntry({ name: 'a', value: '1', host: 'ok.test', path: '' })
  assert.equal(entry.domain, 'ok.test')
  assert.equal(entry.path, '/')
  assert.equal(entry.hostOnly, true)
})
