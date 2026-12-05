/**
 * Referer 预设的单元测试：命中、未命中、不覆盖已有头、不修改入参、优先级。
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { REFERER_PRESETS, presetReferer, withPresetReferer } from '../lib/referer.js'

test('presetReferer 命中各主流平台', () => {
  const cases = [
    ['https://github.com/user/repo/releases/download/v1/a.zip', 'https://github.com/', 'github'],
    ['https://objects.githubusercontent.com/github-production-release-asset/x', 'https://github.com/', 'github'],
    ['https://codeload.github.com/user/repo/zip/refs/heads/main', 'https://github.com/', 'github'],
    ['https://downloads.sourceforge.net/project/a/b.zip', 'https://sourceforge.net/', 'sourceforge'],
    ['https://drive.google.com/uc?id=abc&export=download', 'https://drive.google.com/', 'google-drive'],
    ['https://docs.google.com/document/d/abc/export', 'https://drive.google.com/', 'google-drive'],
    ['https://onedrive.live.com/download?cid=abc', 'https://onedrive.live.com/', 'onedrive'],
    ['https://1drv.ms/u/s!abc', 'https://onedrive.live.com/', 'onedrive'],
    ['https://contoso.sharepoint.com/sites/a/doc.docx', 'https://onedrive.live.com/', 'onedrive'],
    ['https://pan.baidu.com/s/abc', 'https://pan.baidu.com/', 'baidu-pan'],
    ['https://pcs.baidu.com/rest/2.0/pcs/file', 'https://pan.baidu.com/', 'baidu-pan'],
    ['https://myqcloud.com/abc.zip', 'https://cloud.tencent.com/', 'tencent-cos'],
    ['https://bucket-1250000000.cos.ap-guangzhou.myqcloud.com/a.zip', 'https://cloud.tencent.com/', 'tencent-cos'],
    ['https://bucket.oss-cn-hangzhou.aliyuncs.com/a.zip', 'https://www.aliyun.com/', 'aliyun-oss'],
    ['https://cdn.qiniudn.com/a.zip', 'https://www.qiniu.com/', 'qiniu'],
    ['https://download.123pan.com/a.zip', 'https://www.123pan.com/', '123pan'],
    ['https://www.lanzoux.com/iabc', 'https://www.lanzou.com/', 'lanzou'],
    ['https://lanzouq.com/iabc', 'https://www.lanzou.com/', 'lanzou'],
    ['https://pixeldrain.com/api/file/abc', 'https://pixeldrain.com/', 'pixeldrain'],
    ['https://www.mediafire.com/file/abc/a.zip', 'https://www.mediafire.com/', 'mediafire'],
    ['https://mega.nz/file/abc', 'https://mega.nz/', 'mega'],
    ['https://upos-sz-mirror.bilivideo.com/a.m4s', 'https://www.bilibili.com/', 'bilibili'],
    ['https://i0.hdslb.com/bfs/archive/a.jpg', 'https://www.bilibili.com/', 'bilibili'],
    ['https://huggingface.co/model/resolve/main/a.bin', 'https://huggingface.co/', 'huggingface'],
    ['https://cdn-lfs.huggingface.co/repos/abc', 'https://huggingface.co/', 'huggingface'],
    ['https://cdn-lfs.hf.co/repos/abc', 'https://huggingface.co/', 'huggingface'],
    ['https://steamcontent.com/depot/1/chunk/abc', 'https://steamcommunity.com/', 'steam'],
    ['https://cdn.discordapp.com/attachments/1/2/a.png', 'https://discord.com/', 'discord'],
    ['https://pbs.twimg.com/media/abc.jpg', 'https://x.com/', 'twitter'],
    ['https://www.patreon.com/file?h=1&i=2', 'https://www.patreon.com/', 'patreon'],
  ]
  for (const [url, referer, site] of cases) {
    assert.deepEqual(presetReferer(url), { referer, site }, url)
  }
})

test('presetReferer 未命中返回 null，非法 URL 也返回 null', () => {
  assert.equal(presetReferer('https://example.com/a.zip'), null)
  assert.equal(presetReferer('https://notgithub.com/a.zip'), null)
  assert.equal(presetReferer('https://github.com.evil.com/a.zip'), null)
  assert.equal(presetReferer('https://badexample.com/'), null)
  assert.equal(presetReferer('not a url'), null)
  assert.equal(presetReferer(''), null)
  assert.equal(presetReferer(undefined), null)
})

test('ModelScope 的 aliyuncs 域名命中 modelscope，而不是阿里云 OSS', () => {
  assert.deepEqual(
    presetReferer('https://modelscope.oss-cn-beijing.aliyuncs.com/models/a.bin'),
    { referer: 'https://modelscope.cn/', site: 'modelscope' },
  )
  assert.deepEqual(
    presetReferer('https://modelscope.cn/api/v1/models/a'),
    { referer: 'https://modelscope.cn/', site: 'modelscope' },
  )
  // 普通 OSS 仍走阿里云。
  assert.deepEqual(
    presetReferer('https://bucket.oss-cn-beijing.aliyuncs.com/a.bin'),
    { referer: 'https://www.aliyun.com/', site: 'aliyun-oss' },
  )
})

test('withPresetReferer 命中时返回新对象且不修改入参', () => {
  const headers = { 'User-Agent': 'dsh' }
  const merged = withPresetReferer(headers, 'https://github.com/a/b')
  assert.deepEqual(merged, { 'User-Agent': 'dsh', Referer: 'https://github.com/' })
  assert.deepEqual(headers, { 'User-Agent': 'dsh' })
  assert.notEqual(merged, headers)

  const fromUndefined = withPresetReferer(undefined, 'https://pan.baidu.com/s/1')
  assert.deepEqual(fromUndefined, { Referer: 'https://pan.baidu.com/' })
  assert.equal(withPresetReferer(undefined, 'https://example.com/a'), undefined)
})

test('withPresetReferer 已有任意大小写 referer 时原样返回', () => {
  const variants = [
    { Referer: 'https://custom.example/' },
    { referer: 'https://custom.example/' },
    { REFERER: 'https://custom.example/' },
  ]
  for (const headers of variants) {
    assert.equal(withPresetReferer(headers, 'https://github.com/a/b'), headers)
  }
  // 未命中时也原样返回，不产生副本。
  const plain = { Accept: '*/*' }
  assert.equal(withPresetReferer(plain, 'https://example.com/a'), plain)
})

test('预设表结构完整且顺序稳定', () => {
  assert.ok(Array.isArray(REFERER_PRESETS) && REFERER_PRESETS.length >= 15)
  for (const preset of REFERER_PRESETS) {
    assert.ok(Array.isArray(preset.hostSuffixes) && preset.hostSuffixes.length > 0)
    assert.match(preset.referer, /^https:\/\//)
    assert.equal(typeof preset.note, 'string')
  }
  // modelscope 必须排在 aliyuncs 之前，保证同名后缀长度时也优先命中。
  const modelscope = REFERER_PRESETS.findIndex((preset) => preset.hostSuffixes.includes('modelscope.oss-cn-beijing.aliyuncs.com'))
  const aliyun = REFERER_PRESETS.findIndex((preset) => preset.hostSuffixes.includes('aliyuncs.com'))
  assert.ok(modelscope >= 0 && aliyun > modelscope)
})
