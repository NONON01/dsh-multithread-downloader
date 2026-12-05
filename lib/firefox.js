/**
 * Firefox 站点 Cookie 直接读取（「从浏览器导入」的另一条通道）。
 *
 * Chromium 系浏览器把 Cookie 加密在 SQLite 里（Windows DPAPI / App-Bound、Linux 系统密钥环），
 * 密钥绑在原始配置目录上，复制配置也解不开——那条路只能靠扩展桥让浏览器自己解密。
 * **Firefox 不一样**：Cookie 值在 `cookies.sqlite` 里就是明文（NSS 密钥库只用于登录密码），
 * 所以不需要扩展、也不需要退出浏览器：找到配置目录，只读打开 Cookie 库即可。
 *
 * - `firefoxProfileRoots()` 按平台列出配置根目录（只列存在的）；
 * - `parseProfilesIni()` 解析 `profiles.ini`（`[ProfileN]` 与 `[Install…]` 两种写法都认）；
 * - `listFirefoxProfiles()` 逐个配置数条数与会话条数，读不到时给原因而不是抛错；
 * - `readFirefoxCookies()` 读出条目（host / path / expiry / isSecure / isHttpOnly → 插件条目形状）。
 *
 * 优先**直接只读打开活库**（不落任何副本）；活库在 WAL 上锁住时退回「把 db + -wal + -shm
 * 复制到临时目录再读，读完删掉」。两条路都不修改原文件、不启动浏览器。
 */
import { existsSync, readFileSync } from 'node:fs'
import { copyFile, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, join, resolve } from 'node:path'
import { normalizeCookieEntry, normalizeCookieHost } from './cookies.js'

/**
 * `node:sqlite` 是惰性加载的：它在 Node 22.5 之后才有，早期 22.x 还需要实验开关。
 * 静态 import 会让整个插件在那种 Node 上加载失败，所以这里按需加载并给出可操作的原因。
 */
let sqliteModule = null
async function loadSqlite() {
  if (sqliteModule !== null) return sqliteModule
  try {
    sqliteModule = await import('node:sqlite')
  } catch {
    throw new Error('这台机器的 Node 不支持 node:sqlite：Firefox 导入需要 Node 22.13+ 或 24+；请升级 Node，或改用「手动填写 / 批量粘贴」导入 Cookie')
  }
  return sqliteModule
}

/** 读 Cookie 的 SQL：只取需要的列，`moz_cookies` 在 FF 里一直存在（没有则当空库）。 */
const SELECT_COOKIES = 'SELECT name, value, host, path, expiry, creationTime, isSecure, isHttpOnly FROM moz_cookies'
const SELECT_COUNTS = 'SELECT COUNT(*) AS total, COALESCE(SUM(CASE WHEN expiry = 0 THEN 1 ELSE 0 END), 0) AS session FROM moz_cookies'

/**
 * 各平台的配置根目录（只返回真的存在的）。
 *
 * Flatpak / Snap 的 Firefox 把配置放在沙盒里，也一并列上——那里同样有可读的
 * `cookies.sqlite`，不列的话 Linux 用户会看到「没找到 Firefox」。
 */
export function firefoxProfileRoots(env = process.env, platform = process.platform) {
  const candidates = []
  if (platform === 'win32') {
    const appData = env.APPDATA ?? ''
    if (appData !== '') candidates.push(join(appData, 'Mozilla', 'Firefox'))
  } else if (platform === 'darwin') {
    const home = env.HOME ?? ''
    if (home !== '') candidates.push(join(home, 'Library', 'Application Support', 'Firefox'))
  } else {
    const home = env.HOME ?? ''
    if (home !== '') {
      candidates.push(join(home, '.mozilla', 'firefox'))
      candidates.push(join(home, 'snap', 'firefox', 'common', '.mozilla', 'firefox'))
      candidates.push(join(home, '.var', 'app', 'org.mozilla.firefox', '.mozilla', 'firefox'))
    }
  }
  const seen = new Set()
  const found = []
  for (const candidate of candidates) {
    const full = resolve(candidate)
    if (seen.has(full)) continue
    seen.add(full)
    try {
      if (existsSync(full)) found.push(full)
    } catch {
      // 权限/路径异常一律当作不存在：扫配置不该因为一个坏路径整段失败。
    }
  }
  return found
}

/**
 * 解析 `profiles.ini`，返回 `[{ name, path, isRelative, isDefault }]`。
 *
 * 认两种写法：`[ProfileN]`（`Path=` + 可选 `IsRelative=` / `Default=1`）与
 * `[InstallXXXXXXXX]`（`Default=Profiles/xxx.default-release`）。后者的默认项
 * 会覆盖前者的 `Default=1`——Firefox 自己也是这么判定的。
 */
export function parseProfilesIni(text) {
  const sections = []
  let current = null
  for (const rawLine of String(text ?? '').split(/\r?\n/)) {
    const line = rawLine.trim()
    if (line === '' || line.startsWith(';') || line.startsWith('#')) continue
    const section = /^\[(.+)\]$/.exec(line)
    if (section !== null) {
      current = { name: section[1].trim(), values: new Map() }
      sections.push(current)
      continue
    }
    if (current === null) continue
    const split = line.indexOf('=')
    if (split <= 0) continue
    current.values.set(line.slice(0, split).trim(), line.slice(split + 1).trim())
  }

  const profiles = []
  let installDefault = ''
  for (const section of sections) {
    if (/^Profile\d+$/i.test(section.name)) {
      const path = section.values.get('Path') ?? ''
      if (path === '') continue
      profiles.push({
        name: section.values.get('Name') ?? '',
        path,
        isRelative: section.values.get('IsRelative') !== '0',
        isDefault: section.values.get('Default') === '1',
      })
    } else if (/^Install/i.test(section.name)) {
      const fallback = section.values.get('Default') ?? ''
      if (fallback !== '') installDefault = fallback
    }
  }
  // `[Install…]` 的 Default 与 Profile 的 Path 写法一致（都是相对根目录的路径）。
  if (installDefault !== '') {
    for (const profile of profiles) profile.isDefault = profile.path === installDefault
  }
  return profiles
}

/** 一个配置目录里的 Cookie 库路径（Firefox 一直用同一个文件名）。 */
export function firefoxCookiesDbPath(profileDir) {
  return join(profileDir, 'cookies.sqlite')
}

/**
 * 打开 Cookie 库：先试活库只读，失败才复制到临时目录读副本。
 *
 * 返回 `{ db, cleanup }`；`cleanup()` 关连接并删掉副本（没复制过就只关连接）。
 * `forceCopy` 只给测试用，正常路径不需要。
 */
async function openCookiesDb(dbPath, options = {}) {
  const { DatabaseSync } = await loadSqlite()
  if (options.forceCopy !== true) {
    try {
      const db = new DatabaseSync(dbPath, { readOnly: true })
      return { db, cleanup: async () => db.close() }
    } catch {
      // 活库在 WAL 上被锁、或只读打开后查询要回放日志：走复制。
    }
  }
  const dir = await mkdtemp(join(tmpdir(), 'dsh-firefox-cookies-'))
  const copy = join(dir, 'cookies.sqlite')
  try {
    await copyFile(dbPath, copy)
    for (const suffix of ['-wal', '-shm']) {
      const side = `${dbPath}${suffix}`
      if (!existsSync(side)) continue
      try {
        await copyFile(side, `${copy}${suffix}`)
      } catch {
        // 边车文件复制失败不致命：主库里的已提交数据仍然读得到。
      }
    }
    const db = new DatabaseSync(copy)
    return {
      db,
      cleanup: async () => {
        try {
          db.close()
        } catch {
          // 已经关掉就算了。
        }
        await rm(dir, { recursive: true, force: true })
      },
    }
  } catch (error) {
    await rm(dir, { recursive: true, force: true })
    throw error
  }
}

/** 查询包一层：表不存在（新建的空配置）按 0 条处理，其余错误照实抛。 */
function queryRows(db, sql, params = []) {
  try {
    return db.prepare(sql).all(...params)
  } catch (error) {
    if (/no such table/i.test(String(error?.message ?? error))) return []
    throw error
  }
}

/**
 * 列本机 Firefox 配置：条数、会话条数、能否读。
 *
 * 读不到时把原因放进 `error`（同一个配置里别的配置仍然要能列出来），
 * 不抛错——「本机没装 Firefox」和「某个配置坏了」都该是列表里的状态。
 * `path` 只给 Host 内部用，路由不转发给面板。
 */
export async function listFirefoxProfiles(options = {}) {
  const roots = Array.isArray(options.roots) ? options.roots : firefoxProfileRoots(options.env, options.platform)
  const found = []
  const usedIds = new Set()
  for (const root of roots) {
    let iniText = ''
    try {
      iniText = readFileSync(join(root, 'profiles.ini'), 'utf8')
    } catch {
      continue
    }
    for (const profile of parseProfilesIni(iniText)) {
      const dir = profile.isRelative ? resolve(root, profile.path) : resolve(profile.path)
      const dbPath = firefoxCookiesDbPath(dir)
      // id 用 profiles.ini 里的相对路径：稳定、不把用户的绝对路径发给面板。
      let id = `${basename(root)}/${profile.path}`
      if (usedIds.has(id)) {
        let n = 2
        while (usedIds.has(`${id}#${n}`)) n += 1
        id = `${id}#${n}`
      }
      usedIds.add(id)
      const record = {
        id,
        profile: profile.name !== '' ? profile.name : basename(dir),
        path: dir,
        root,
        default: profile.isDefault,
        cookies: 0,
        session: 0,
        readable: false,
        error: null,
      }
      if (!existsSync(dbPath)) {
        record.error = '这个配置里还没有 Cookie 库（Firefox 还没写过站点）'
        found.push(record)
        continue
      }
      let handle = null
      try {
        handle = await openCookiesDb(dbPath)
        const [counts] = queryRows(handle.db, SELECT_COUNTS)
        record.cookies = Number(counts?.total) || 0
        record.session = Number(counts?.session) || 0
        record.readable = true
      } catch (error) {
        record.error = error instanceof Error ? error.message : String(error)
      } finally {
        if (handle !== null) {
          try {
            await handle.cleanup()
          } catch {
            // 清理失败不该让整次扫描失败。
          }
        }
      }
      found.push(record)
    }
  }
  // 默认配置排前面，其余按条数降序：面板第一行就是用户最可能要的那个。
  found.sort((left, right) => Number(right.default === true) - Number(left.default === true) || right.cookies - left.cookies || left.profile.localeCompare(right.profile))
  return found
}

/** `moz_cookies` 的一行 → 插件条目（含域、路径、到期与会话 Cookie 的处理）。 */
export function firefoxCookieToEntry(row) {
  if (row === null || typeof row !== 'object') return null
  const rawHost = String(row.host ?? '').trim()
  const domain = normalizeCookieHost(rawHost)
  if (domain === null) return null
  const expiry = Number(row.expiry) || 0
  const created = Number(row.creationTime) || 0
  const entry = {
    name: row.name,
    value: row.value,
    domain,
    // Firefox 用前导点表示「包含子域」，没有点的就是 host-only。
    hostOnly: !rawHost.startsWith('.'),
    path: typeof row.path === 'string' && row.path.trim() !== '' ? row.path.trim() : '/',
    httpOnly: Number(row.isHttpOnly) === 1,
  }
  if (Number(row.isSecure) === 1) entry.secure = true
  // PRTime 是「自 1970 起的微秒数」；0 表示会话 Cookie。
  if (expiry > 0) entry.expiresAt = Math.round(expiry / 1000)
  if (created > 0) entry.createdAt = Math.round(created / 1000)
  return normalizeCookieEntry(entry)
}

/**
 * 读一个配置的全部 Cookie。
 *
 * 返回 `{ entries, total, skipped }`；重复的「域 + 路径 + 名」与空值条目会被丢掉
 * （浏览器里同一个键不会重复，副本里偶尔会有历史残留）。
 */
export async function readFirefoxCookies(profile, options = {}) {
  const dir = typeof profile === 'string' ? profile : String(profile?.path ?? '')
  if (dir === '') throw new Error('没有指定 Firefox 配置目录')
  const dbPath = firefoxCookiesDbPath(dir)
  if (!existsSync(dbPath)) {
    throw new Error('这个 Firefox 配置里还没有 Cookie 库（Firefox 还没写过站点），先在它里面登录一次再试')
  }
  const handle = await openCookiesDb(dbPath, { forceCopy: options.forceCopy === true })
  try {
    const rows = queryRows(handle.db, SELECT_COOKIES)
    const entries = []
    const seen = new Set()
    let skipped = 0
    for (const row of rows) {
      const entry = firefoxCookieToEntry(row)
      if (entry === null || entry.value === '') {
        skipped += 1
        continue
      }
      const key = `${entry.domain}|${entry.path}|${entry.name}`
      if (seen.has(key)) {
        skipped += 1
        continue
      }
      seen.add(key)
      entries.push(entry)
    }
    return { entries, total: rows.length, skipped }
  } finally {
    await handle.cleanup()
  }
}

export const __test = Object.freeze({ openCookiesDb, queryRows, SELECT_COOKIES })
