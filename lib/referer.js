/**
 * 主流平台的 Referer 预设 —— 供下载器自动补请求头使用。
 *
 * 不少站点/CDN 会检查 Referer 做防盗链，缺了它直接 403；浏览器手动下载时这些头
 * 由浏览器自动带上，脚本下载则没有。这里只维护一份「主机后缀 → Referer」的静态
 * 表，匹配逻辑保持确定性：要么完全相同，要么是它的子域；`*` 只匹配一个主机标签，
 * 不做包含/模糊匹配，避免 `evil-example.com` 误命中 `example.com`。
 *
 * `REFERER_PRESETS` 的顺序同时也是同分匹配的优先级：最长后缀优先，因此
 * `modelscope.oss-cn-beijing.aliyuncs.com` 会命中 ModelScope，而不是宽泛的阿里云 OSS。
 */

/** 各预设的稳定标识，与 REFERER_PRESETS 下标一一对应（不塞进对外结构里）。 */
const SITE_IDS = [
  'github',
  'sourceforge',
  'google-drive',
  'onedrive',
  'baidu-pan',
  'modelscope',
  'aliyun-oss',
  'tencent-cos',
  'qiniu',
  '123pan',
  'lanzou',
  'pixeldrain',
  'mediafire',
  'mega',
  'bilibili',
  'huggingface',
  'steam',
  'discord',
  'twitter',
  'patreon',
]

/**
 * 平台预设表。
 *
 * - `hostSuffixes`：主机后缀，含 `*` 时只匹配单个标签（如 `lanzou*.com`）；
 * - `referer`：命中后补的 Referer，统一带 https 与结尾斜杠；
 * - `note`：中文说明，供设置页/文档展示。
 */
export const REFERER_PRESETS = Object.freeze([
  {
    hostSuffixes: ['github.com', 'objects.githubusercontent.com', 'codeload.github.com', 'raw.githubusercontent.com'],
    referer: 'https://github.com/',
    note: 'GitHub 源码、Release 资产与 raw 文件，直链下载时常要求来源页。',
  },
  {
    hostSuffixes: ['sourceforge.net', 'downloads.sourceforge.net'],
    referer: 'https://sourceforge.net/',
    note: 'SourceForge 下载节点会校验来源，缺少 Referer 易被重定向到镜像页。',
  },
  {
    hostSuffixes: ['drive.google.com', 'docs.google.com', 'drive.usercontent.google.com'],
    referer: 'https://drive.google.com/',
    note: 'Google Drive / Docs 的导出与直链下载。',
  },
  {
    hostSuffixes: ['onedrive.live.com', '1drv.ms', 'sharepoint.com'],
    referer: 'https://onedrive.live.com/',
    note: 'OneDrive 与 SharePoint（含 *.sharepoint.com 租户域）的共享文件。',
  },
  {
    hostSuffixes: ['pan.baidu.com', 'pcs.baidu.com', 'baidupcs.com'],
    referer: 'https://pan.baidu.com/',
    note: '百度网盘分享页与 PCS 下载节点。',
  },
  {
    // 必须排在阿里云 OSS 之前：这是 aliyuncs.com 下更具体的子域。
    hostSuffixes: ['modelscope.cn', 'modelscope.oss-cn-beijing.aliyuncs.com'],
    referer: 'https://modelscope.cn/',
    note: 'ModelScope 模型文件，OSS 直链需要魔搭站点 Referer。',
  },
  {
    hostSuffixes: ['aliyuncs.com'],
    referer: 'https://www.aliyun.com/',
    note: '阿里云 OSS 通用直链（不覆盖 ModelScope 专用域名）。',
  },
  {
    hostSuffixes: ['myqcloud.com'],
    referer: 'https://cloud.tencent.com/',
    note: '腾讯云 COS 对象存储直链。',
  },
  {
    hostSuffixes: ['qiniudn.com', 'clouddn.com', 'qnssl.com'],
    referer: 'https://www.qiniu.com/',
    note: '七牛云存储测试/下载域名。',
  },
  {
    hostSuffixes: ['123pan.com', '123684.com', '123865.com'],
    referer: 'https://www.123pan.com/',
    note: '123 云盘分享与下载节点。',
  },
  {
    hostSuffixes: ['lanzou*.com', 'lanzoui.com', 'lanzoux.com', 'lanzouw.com', 'lanzou.com'],
    referer: 'https://www.lanzou.com/',
    note: '蓝奏云各备用域名（lanzoua/b/... 等单标签变体）。',
  },
  {
    hostSuffixes: ['pixeldrain.com'],
    referer: 'https://pixeldrain.com/',
    note: 'pixeldrain 文件直链。',
  },
  {
    hostSuffixes: ['mediafire.com'],
    referer: 'https://www.mediafire.com/',
    note: 'MediaFire 下载页与 CDN。',
  },
  {
    hostSuffixes: ['mega.nz', 'mega.co.nz'],
    referer: 'https://mega.nz/',
    note: 'MEGA 文件节点。',
  },
  {
    hostSuffixes: ['bilivideo.com', 'bilivideo.cn', 'hdslb.com'],
    referer: 'https://www.bilibili.com/',
    note: '哔哩哔哩音视频 CDN 防盗链（bilivideo / hdslb）。',
  },
  {
    hostSuffixes: ['huggingface.co', 'cdn-lfs.huggingface.co', 'cdn-lfs.hf.co', 'hf.co'],
    referer: 'https://huggingface.co/',
    note: 'Hugging Face 模型与 LFS 文件。',
  },
  {
    hostSuffixes: ['steamcontent.com', 'steamusercontent.com'],
    referer: 'https://steamcommunity.com/',
    note: 'Steam 内容 CDN 与创意工坊图片。',
  },
  {
    hostSuffixes: ['cdn.discordapp.com', 'media.discordapp.net'],
    referer: 'https://discord.com/',
    note: 'Discord 附件与媒体代理。',
  },
  {
    hostSuffixes: ['twimg.com'],
    referer: 'https://x.com/',
    note: 'Twitter/X 图片与视频 CDN（pbs.twimg.com 等）。',
  },
  {
    hostSuffixes: ['patreon.com', 'patreonusercontent.com'],
    referer: 'https://www.patreon.com/',
    note: 'Patreon 帖内附件与媒体 CDN。',
  },
])

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * 判断 host 是否命中某个后缀。
 *
 * 返回 `{ score }` 或 null；score 是字面量部分长度，用于“最长后缀优先”。
 * 带 `*` 的后缀只允许通配一个标签（`[^.]+`），因此 `lanzou*.com` 不会命中
 * `evil.lanzou.com.evil.com` 这类拼接域名。
 */
function matchHostSuffix(host, suffix) {
  const pattern = String(suffix ?? '').trim().toLowerCase()
  if (pattern === '') return null
  if (!pattern.includes('*')) {
    if (host === pattern) return { score: pattern.length }
    if (host.endsWith(`.${pattern}`)) return { score: pattern.length }
    return null
  }
  const body = pattern.split('*').map(escapeRegExp).join('[^.]+')
  const regex = new RegExp(`(^|\\.)${body}$`)
  if (!regex.test(host)) return null
  return { score: pattern.replace(/\*/g, '').length }
}

/**
 * 按 host 后缀查预设 Referer。
 *
 * 解析失败（空串、相对路径、非法 URL）返回 null；多个预设同时命中时取字面量后缀
 * 最长的那个，同长度按 REFERER_PRESETS 的顺序。
 */
export function presetReferer(urlString) {
  if (typeof urlString !== 'string' || urlString.trim() === '') return null
  let url
  try {
    url = new URL(urlString.trim())
  } catch {
    return null
  }
  const host = url.hostname.toLowerCase().replace(/\.$/, '')
  if (host === '') return null

  let best = null
  for (let index = 0; index < REFERER_PRESETS.length; index += 1) {
    const preset = REFERER_PRESETS[index]
    for (const suffix of preset.hostSuffixes) {
      const match = matchHostSuffix(host, suffix)
      if (match === null) continue
      if (best === null || match.score > best.score) {
        best = { score: match.score, index, referer: preset.referer }
      }
    }
  }
  if (best === null) return null
  return { referer: best.referer, site: SITE_IDS[best.index] }
}

/**
 * 给请求头补上预设 Referer。
 *
 * 调用方已经显式带了任意大小写形式的 referer（Referer / referer / REFERER）时原样
 * 返回，不覆盖用户意图；命中预设时返回新对象，绝不修改入参。未命中返回原值。
 */
export function withPresetReferer(headers, urlString) {
  const isPlainObject = headers !== null && typeof headers === 'object' && !Array.isArray(headers)
  if (isPlainObject) {
    for (const key of Object.keys(headers)) {
      if (key.toLowerCase() === 'referer') return headers
    }
  }
  const preset = presetReferer(urlString)
  if (preset === null) return headers
  return { ...(isPlainObject ? headers : {}), Referer: preset.referer }
}
