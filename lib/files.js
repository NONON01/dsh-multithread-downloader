/**
 * 目录、文件名与磁盘工具（从下载器拆出的可复用模块）。
 *
 * 不依赖下载器状态：Known Folder 解析、文件名规范化、同名避让、线程数阶梯与磁盘剩余空间。
 * 目录选择不在本模块：原生对话框由 DSH 的 `ctx.directoryPicker` 提供（插件不再自带 picker.exe）。
 */
import { readFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { open, statfs } from 'node:fs/promises'
import { homedir } from 'node:os'
import { entriesFromHeader, normalizeCookieEntry } from './cookies.js'
import { extname, isAbsolute, join } from 'node:path'

/** 展开 Windows 注册表里的 %VAR%，保持原样表示无法展开。 */
function expandWindowsEnvironment(value) {
  return value.replace(/%([^%]+)%/g, (match, name) => {
    const key = Object.keys(process.env).find((candidate) => candidate.toLowerCase() === name.toLowerCase())
    return key === undefined ? match : process.env[key]
  })
}

/**
 * 解码外部进程的输出。
 *
 * Windows 的 `reg.exe`、`chcp` 等控制台程序按当前 OEM 代码页（中文系统是 GBK）
 * 写管道，而不是 UTF-8；直接按 UTF-8 解码会把中文路径变成乱码。
 * 先严格按 UTF-8 解，失败再回退 OEM 代码页（Node 的 gbk 标签实际是 GB18030）。
 */
function decodeProcessOutput(buffer, fallbackEncoding = 'gbk') {
  if (buffer === undefined || buffer === null || buffer.length === 0) return ''
  const bytes = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer)
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    try {
      return new TextDecoder(fallbackEncoding).decode(bytes)
    } catch {
      return bytes.toString('latin1')
    }
  }
}

/** 把子进程的 stdout/stderr 收成 Buffer，避免多字节字符被分块截断。 */

/** Windows 的“下载” Known Folder，支持被重定向到 OneDrive/D: 等位置。 */
function windowsDownloadDirectory() {
  try {
    const result = spawnSync(
      'reg',
      [
        'query',
        'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\User Shell Folders',
        '/v',
        '{374DE290-123F-4565-9164-39C4925E467B}',
      ],
      { encoding: 'buffer', windowsHide: true, timeout: 1500 },
    )
    if (result.status !== 0 || !Buffer.isBuffer(result.stdout)) return ''
    // reg 的输出按 OEM 代码页编码，中文系统的“下载”目录常带中文用户名。
    const stdout = decodeProcessOutput(result.stdout)
    const match = /REG_\w+\s+(.+?)\r?$/m.exec(stdout)
    if (match === null) return ''
    const expanded = expandWindowsEnvironment(match[1].trim())
    return isAbsolute(expanded) ? expanded : ''
  } catch {
    return ''
  }
}

/** Linux 的 XDG 下载目录（~/.config/user-dirs.dirs）。 */
function xdgDownloadDirectory(home) {
  try {
    const text = readFileSync(join(home, '.config', 'user-dirs.dirs'), 'utf8')
    const match = /^XDG_DOWNLOAD_DIR="(.+)"$/m.exec(text)
    if (match === null) return ''
    const value = match[1].replace(/^\$HOME/, home)
    return isAbsolute(value) ? value : ''
  } catch {
    return ''
  }
}

/** 解析默认下载目录：配置 > Known Folder > 用户主目录/Downloads。 */
function defaultDownloadDirectory() {
  const home = homedir()
  if (process.platform === 'win32') {
    const known = windowsDownloadDirectory()
    if (known !== '') return known
  } else if (process.platform === 'linux') {
    const xdg = xdgDownloadDirectory(home)
    if (xdg !== '') return xdg
  }
  return join(home, 'Downloads')
}

/** settings 文件当前 schema 版本；旧版本遗留的字段在读取时被丢弃。 */
const SETTINGS_SCHEMA_VERSION = 15

/**
 * 站点 Cookie 表的形状校验：{ host: { cookie, source, count, importedAt } }。
 *
 * 只接受真正用得到的字段，其余丢弃；导入时间戳用于面板提示「什么时候导入的」。
 */
function normalizeSiteCookies(input) {
  if (input === null || typeof input !== 'object' || Array.isArray(input)) return {}
  const output = {}
  for (const [host, record] of Object.entries(input)) {
    const key = String(host ?? '').trim().toLowerCase()
    if (key === '' || record === null || typeof record !== 'object') continue
    // v15 起存条目数组（带路径 / HttpOnly / 到期等属性）；v14 的旧文件只有拼好的
    // Cookie 头，这里就地拆成条目，读到旧文件不需要额外迁移步骤。
    const entries = []
    if (Array.isArray(record.cookies)) {
      for (const item of record.cookies) {
        const normalized = normalizeCookieEntry({ ...item, domain: item?.domain ?? key })
        if (normalized !== null) entries.push(normalized)
      }
    } else if (typeof record.cookie === 'string' && record.cookie.trim() !== '') {
      entries.push(...entriesFromHeader(record.cookie, key))
    }
    if (entries.length === 0) continue
    const source = typeof record.source === 'string' ? record.source.trim().slice(0, 32) : ''
    output[key] = {
      cookies: entries,
      source: source === '' ? 'manual' : source,
      count: entries.length,
      importedAt: Number.isFinite(Number(record.importedAt)) ? Math.round(Number(record.importedAt)) : 0,
    }
  }
  return output
}

/** 读取持久化的阈值设置；损坏或缺失时返回空对象。 */
function readSettingsFile(path) {
  try {
    const data = JSON.parse(readFileSync(path, 'utf8'))
    const settings = {}
    const bytes = Number(data.largeFileBytes)
    const minThreadBytes = Number(data.minThreadBytes)
    const minThreadMb = Number(data.minThreadMb)
    if (Number.isFinite(bytes)) settings.largeFileBytes = bytes
    if (Number.isFinite(minThreadBytes)) settings.minThreadBytes = minThreadBytes
    else if (Number.isFinite(minThreadMb)) settings.minThreadMb = minThreadMb
    if (typeof data.minThreadEnabled === 'boolean') settings.minThreadEnabled = data.minThreadEnabled
    if (typeof data.silentEnabled === 'boolean') settings.silentEnabled = data.silentEnabled
    if (typeof data.agentAutonomy === 'boolean') settings.agentAutonomy = data.agentAutonomy
    if (typeof data.autoThreads === 'boolean') settings.autoThreads = data.autoThreads
    if (typeof data.fingerprintResume === 'boolean') settings.fingerprintResume = data.fingerprintResume
    if (Number.isFinite(data.rateLimitBytes)) settings.rateLimitBytes = data.rateLimitBytes
    // v10 及更早把"任务限制数"写进 maxConcurrent，和现在的并发上限不是同一个量，
    // 这里只认 maxConnections；旧键忽略后并发上限回到插件默认值，而不是继承旧的任务数。
    if (Number.isFinite(data.maxConnections)) settings.maxConnections = data.maxConnections
    if (typeof data.loadAdaptive === 'boolean') settings.loadAdaptive = data.loadAdaptive
    if (typeof data.siteAdaptive === 'boolean') settings.siteAdaptive = data.siteAdaptive
    if (typeof data.dohEnabled === 'boolean') settings.dohEnabled = data.dohEnabled
    if (typeof data.dohProvider === 'string') settings.dohProvider = data.dohProvider
    if (typeof data.githubEnabled === 'boolean') settings.githubEnabled = data.githubEnabled
    if (typeof data.stallWatchdog === 'boolean') settings.stallWatchdog = data.stallWatchdog
    if (Number.isFinite(data.stallWindowSec)) settings.stallWindowSec = data.stallWindowSec
    // v14：预设 Referer 与从浏览器导入的站点 Cookie。
    if (typeof data.refererPresets === 'boolean') settings.refererPresets = data.refererPresets
    if (data.siteCookies !== undefined) settings.siteCookies = normalizeSiteCookies(data.siteCookies)
    // 非枚举字段：只给调用方判断是否需要重写文件，不参与 applySettings。
    Object.defineProperty(settings, 'schemaVersion', { value: Number(data.version), enumerable: false })
    return settings
  } catch {
    return {}
  }
}

/**
 * 解码 Content-Disposition 里的文件名。
 *
 * HTTP 头在 undici 里是按 latin1 拿到的字节串：站点若直接写 UTF-8 能解开，
 * 老站点按 GBK（中文 Windows 常见）写就会变成乱码，这里先试 UTF-8 再回退 GBK。
 */
function decodeHeaderText(value) {
  const text = String(value ?? '')
  if (text === '' || /^[\u0020-\u007e]*$/.test(text)) return text
  const bytes = Buffer.from(text, 'latin1')
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    try {
      return new TextDecoder('gbk').decode(bytes)
    } catch {
      return text
    }
  }
}

/** 从 Content-Disposition 取文件名（兼容 filename*）。 */
function filenameFromDisposition(value) {
  if (typeof value !== 'string' || value === '') return ''
  const extended = /filename\*\s*=\s*(?:UTF-8'')?([^;]+)/i.exec(value)
  if (extended !== null) {
    try {
      return decodeURIComponent(extended[1].trim().replace(/^"|"$/g, ''))
    } catch {
      /* 忽略损坏的 filename* */
    }
  }
  const plain = /filename\s*=\s*"([^"]+)"/i.exec(value) ?? /filename\s*=\s*([^;]+)/i.exec(value)
  return plain === null ? '' : decodeHeaderText(plain[1].trim())
}

/**
 * 去掉文件名里不允许的字符，避免路径逃逸。
 *
 * Windows 与 POSIX 的非法字符集不同：Linux 上 `:` `*` `?` `<` `>` `|` 都是合法字符，
 * 一刀切替换会把 `report:2026.pdf` 变成 `report_2026.pdf`；反过来 `/` 在 POSIX 上是
 * 路径分隔符，必须替换。保留名（con/aux/…）只在 Windows 有约束。
 */
const WINDOWS_RESERVED_NAME = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i

function sanitizeFilename(name, platform = process.platform) {
  const windows = platform === 'win32'
  let cleaned = String(name ?? '')
    .replace(windows ? /[\\/:*?"<>|\u0000-\u001f]/g : /[/\u0000]/g, '_')
    .replace(/^\.+$/, '')
    .trim()
    .replace(/[. ]+$/, '')
  // POSIX 的单段名上限是 255 字节：按 UTF-8 字节截断，别把中文件名切成半个字符。
  if (Buffer.byteLength(cleaned, 'utf8') > 240) {
    let kept = ''
    for (const character of cleaned) {
      if (Buffer.byteLength(kept + character, 'utf8') > 240) break
      kept += character
    }
    cleaned = kept
  }
  if (cleaned === '') return ''
  if (windows && WINDOWS_RESERVED_NAME.test(cleaned)) return `_${cleaned}`
  return cleaned
}

/** 从 URL 推断文件名；非法百分号编码回退到未解码路径，避免整个任务失败。 */
function filenameFromUrl(url) {
  const tail = url.pathname.split('/').pop() ?? ''
  let raw = tail
  try {
    raw = decodeURIComponent(tail)
  } catch {
    // 形如 %zz 的非法编码：按原样取文件名，交给 sanitizeFilename 清理。
  }
  const cleaned = sanitizeFilename(raw)
  return cleaned === '' ? 'download.bin' : cleaned
}

/** 目标目录里重名时追加 (n)。 */
async function uniqueName(dir, name, reserved) {
  const extension = extname(name)
  const stem = extension === '' ? name : name.slice(0, -extension.length)
  let candidate = name
  for (let index = 1; index < 1000; index += 1) {
    const target = join(dir, candidate)
    if (!(reserved?.has(target) ?? false)) {
      try {
        await open(target, 'r').then((handle) => handle.close())
      } catch (error) {
        if (error?.code === 'ENOENT') return candidate
        throw error
      }
    }
    candidate = `${stem} (${index})${extension}`
  }
  return `${stem}-${Date.now()}${extension}`
}

/**
 * 分片数阶梯：仅在调用方没有显式指定线程数、且开启 autoThreads 时生效。
 * 小文件本来就受单线程阈值约束，这里只负责中大型文件别一直用 4 条连接。
 */
function autoThreadsForBytes(size) {
  if (!Number.isFinite(size) || size <= 0) return 1
  if (size < 32 * 1024 * 1024) return 4
  if (size < 256 * 1024 * 1024) return 6
  return 8
}

/** 目标目录可用空间；不支持 statfs 时返回 null。 */
async function freeDiskBytes(directory) {
  try {
    const info = await statfs(directory)
    const blockSize = Number(info.bsize)
    const available = Number(info.bavail)
    if (!Number.isFinite(blockSize) || !Number.isFinite(available)) return null
    return blockSize * available
  } catch {
    return null
  }
}

export {
  expandWindowsEnvironment,
  decodeProcessOutput,
  windowsDownloadDirectory,
  xdgDownloadDirectory,
  defaultDownloadDirectory,
  readSettingsFile,
  normalizeSiteCookies,
  SETTINGS_SCHEMA_VERSION,
  filenameFromDisposition,
  decodeHeaderText,
  sanitizeFilename,
  filenameFromUrl,
  uniqueName,
  autoThreadsForBytes,
  freeDiskBytes,
}
