# 发布清单

## 已就绪

- 1.0.1：CI 全绿，发布目标 registry.npmjs.org

- 包名 `dsh-multithread-downloader`（npm 公共 registry 当前可用）
- LICENSE (MIT)、CHANGELOG、SECURITY、PUBLISHING
- `engines.dsh >=0.2.1-rc.2`，`peerDependencies.@deepseek-ai/dsh`
- 单元/集成测试 121 项通过；CI 覆盖 Linux/Windows/macOS × Node 22/24
- `npm pack` 产物已验证可解包、入口可解析
- 明确非目标：FTP/SFTP、BT、浏览器接管、代理、HLS/DASH
- 1.7.0 起包内不再包含任何原生二进制（`bin/` 整个移除，目录选择交给 DSH）

## npm

已发布 `dsh-multithread-downloader@1.1.0` 到 registry.npmjs.org（2026-11-08）：DoH 解析与 GitHub 模式。

已发布 `dsh-multithread-downloader@1.3.0`（2026-11-23），同时发布 GitHub Release `v1.3.0`：
续传指纹校验（旁证 + ETag/Last-Modified 复核 + `If-Range`）、自动分片数 4/6/8、多算法校验
（SHA-256 / SHA-512 / SHA-1 / MD5 / CRC32）、`forceDisplay` 速度曲线。

- npm：`npm view dsh-multithread-downloader dist-tags` → `latest: 1.3.0`
- Release 附件：`dsh-multithread-downloader-1.3.0.tgz`（与 npm tarball 同一份）

已发布 `dsh-multithread-downloader@1.5.0`（2026-11-27），同时发布 GitHub Release `v1.5.0`：
运行中并发爬升（起步 1.2s / 之后 3s 复核，最多 8 条连接，收尾保持满并发）、面板线程数改为真实并发，
并带上此前未单独发布的 1.4.2 修复（内存缓存误判压并发、单次采样尖峰触发收缩、无 Range 任务永远下不完、
Range 回 200 时先比对指纹、重定向后复用最终地址）。

- npm：`npm view dsh-multithread-downloader dist-tags` → `latest: 1.5.0`
- Release：<https://github.com/NONON01/dsh-multithread-downloader/releases/tag/v1.5.0>
- Release 附件：`dsh-multithread-downloader-1.5.0.tgz`（与 npm tarball 同一份）
- 注意：本次是用「绕过 2FA 的 granular token」发布的，npm 会先把版本放进处理队列
  （`PUT` 返回 202、公开元数据短暂 404、重发报 `409 Cannot publish over previously staged version`）。
  遇到 E409 不要重复发布，等传播完成再 `npm view` 观测；tarball 可能比元数据晚几分钟到几十分钟上线
- 目录收录：`awesome-dsh-plugin/awesome-dsh-plugin#19140`、`0xsline/awesome-deepseek-harness#889`

已发布 `dsh-multithread-downloader@2.0.0`（2026-12-05），同时发布 GitHub Release `v2.0.0`：
一次补齐 1.7.0 / 1.8.0 / 1.9.0 三段未单独发布的内容（主页面 UI 与三种查看方式、移除 `bin/` 原生
目录选择器、并发上限 128、主流平台预设 Referer、Cookie 管理面板与 `cookies` 工具、扩展桥免配对、
Firefox 直接读取），并按 semver 走大版本——这批含删功能与 Cookie schema 14 → 15。

- 版本：`package.json` 1.9.0 → **2.0.0**；`CHANGELOG` 顶部为 2.0.0（2026-12-05），1.7.0 / 1.8.0 标成「含在 2.0.0 中」
- Release：<https://github.com/NONON01/dsh-multithread-downloader/releases/tag/v2.0.0>（非 draft，附件 `dsh-multithread-downloader-2.0.0.tgz`，与 npm tarball 同一份，196362 字节 / sha256 `2a86dc2122e184f0ac8c95f4d589556f67f6d0f432afd3d48814eec3c3f525bc`）
- 测试：179 项全绿（`npm test`）；`npm run doc:check` 通过
- 注意：npm 发布仍是「绕过 2FA 的 granular token」路径（`PUT` 202 → 公开元数据短暂 404，
  不要重发，等传播完成再 `npm view`）
- 本机到 GitHub 的网络：DNS 把 `github.com` 投毒到 `127.0.0.1`（`api/codeload/uploads` 正常），
  推送与上传是经一个本机 TCP 中继（`127.0.0.1:443` → 远端真实 IP，TLS 原样透传、证书照常校验）
  完成的；没有改 hosts（非管理员写不进 `C:\Windows\System32\drivers\etc\hosts`）


## GitHub 仓库设置（About / Topics）

这些是仓库页面上的字段，改一次就长期生效，也是 GitHub 站内搜索的入口。**需要用户确认后再改**。

About（英文，一行，控制在 120 字符内）：

```
Native HTTP/HTTPS multi-thread downloader for DeepSeek Harness: agent tool + live panel, resume, checksum, adaptive limits.
```

Topics（点齿轮逐个添加，或走 API）：

```
dsh-plugin, dsh, deepseek-harness, downloader, multithread-downloader,
http-downloader, resumable-download, agent-tool, typescript, nodejs
```

用 API 一次性写入（需要带 `repo` 权限的 token，执行前先确认）：

```bash
curl -X PUT https://api.github.com/repos/NONON01/dsh-multithread-downloader/topics \
  -H "Authorization: Bearer $GH_TOKEN" \
  -H "Accept: application/vnd.github+json" \
  -d '{"names":["dsh-plugin","dsh","deepseek-harness","downloader","multithread-downloader","http-downloader","resumable-download","agent-tool"]}'

curl -X PATCH https://api.github.com/repos/NONON01/dsh-multithread-downloader \
  -H "Authorization: Bearer $GH_TOKEN" \
  -H "Accept: application/vnd.github+json" \
  -d '{"description":"Native HTTP/HTTPS multi-thread downloader for DeepSeek Harness: agent tool + live panel, resume, checksum, adaptive limits.","homepage":"https://www.npmjs.com/package/dsh-multithread-downloader"}'
```

## 发布前仍需人工完成

1. ~~仓库地址~~ 已补 `NONON01/dsh-multithread-downloader`
2. ~~作者~~ 已填 `NONON01`
3. ~~市场分类/权限说明~~ 见 `MARKETPLACE.md`；截图待补
4. ~~目标 registry~~ 已固定 `registry.npmjs.org`
5. ~~npm 打包校验~~ `npm publish --dry-run` 通过
6. **npm 登录/令牌**：发布前必须 `npm login --registry=https://registry.npmjs.org` 或提供 `NODE_AUTH_TOKEN`
7. Windows 助手签名证书（可选，未签名会触发 SmartScreen）
8. 在干净 profile 中安装 `npm pack` 产物并验证升级
9. 市场截图

## 打包检查

```bash
npm test
npm pack --dry-run
```

## 当前本地验证

- 已以 `dsh-multithread-downloader` 重新 link 安装，工具与 `/api/mtd/state` 正常
- 旧 `@local/multithread-downloader` 依赖已从 profile 移除
