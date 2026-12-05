// 弹窗：看连接状态与上次推送结果；真正的读取在 background.js。
// 没有配对码输入框：扩展凭 manifest 里的固定 key 自动连上，弹窗只留一个刷新。

const $ = (id) => document.getElementById(id)

function say(text, kind) {
  const node = $('status')
  node.textContent = text
  node.className = `status${kind ? ` ${kind}` : ''}`
}

function timeText(ms) {
  if (!Number.isFinite(ms) || ms <= 0) return ''
  const date = new Date(ms)
  const pad = (value) => String(value).padStart(2, '0')
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}

function agoText(ms) {
  if (!Number.isFinite(ms) || ms <= 0) return ''
  const seconds = Math.max(0, Math.round((Date.now() - ms) / 1000))
  if (seconds < 60) return `${seconds} 秒前`
  if (seconds < 3600) return `${Math.round(seconds / 60)} 分钟前`
  return `${Math.round(seconds / 3600)} 小时前`
}

async function refresh() {
  const { token = '', lastPush = null } = await chrome.storage.local.get({
    token: '',
    lastPush: null,
  })
  if (token === '') {
    say('未连接：本机插件面板打开后，几秒内会自动连上（不用填任何东西）')
  } else if (lastPush && lastPush.ok !== true) {
    say(`已连接，但上次推送失败：${lastPush.error || '未知错误'}`, 'bad')  } else {
    say('已连接 · 本机插件已收到 Cookie 快照，去面板里勾选导入即可', 'ok')
  }

  const lines = []
  if (lastPush) {
    const accepted = Number.isFinite(lastPush.accepted) ? ` · Host 认下 ${lastPush.accepted} 个站点` : ''
    lines.push(`快照 ${Number(lastPush.hosts) || 0} 个站点 / ${Number(lastPush.total) || 0} 条${accepted} · ${timeText(lastPush.at)}${lastPush.at ? `（${agoText(lastPush.at)}）` : ''}`)
  }
  $('meta').textContent = lines.join('\n')
}

async function poke() {
  say('正在读取全部 Cookie…')
  try {
    await chrome.runtime.sendMessage({ type: 'mtd-poke' })
  } catch (error) {
    say(`唤醒后台失败：${error && error.message ? error.message : error}`, 'bad')
    return
  }
  // 后台是异步的：稍等一会儿再看结果。
  setTimeout(() => { void refresh() }, 1200)
}

$('refresh').addEventListener('click', poke)

void refresh()
