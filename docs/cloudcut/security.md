# CloudCut 安全设计

## 1. OAuth 与凭据

- Windows 本机 OAuth 使用 Authorization Code + PKCE、随机 state 和系统浏览器回调。
- Refresh Token 只保存在 Electron 主进程可访问的安全存储中；使用 Electron `safeStorage` 加密独立 Token Vault，无法使用系统加密时拒绝明文降级。
- 服务器模式使用服务器自己的 OAuth 回调和 Token Vault；凭据加密后存储，密钥通过部署环境注入，不提交仓库。
- OAuth Client ID 是公开标识，保存在应用配置中；Refresh Token 和 Access Token 只保存在主进程加密 Token Vault。Access Token 只在需要时短暂使用；禁止写入日志、错误报告、任务参数或前端状态。
- 提供断开连接和撤销授权的入口。
- OAuth scope 遵循最小权限。完整 Drive 浏览可能需要比 Picker 文件访问更广的权限；在确定 scope 前先做 Google OAuth 验证评估。

## 2. Renderer / Main 边界

- Renderer 不持有 Refresh Token、服务器长期 API Token 或云存储密钥。
- 新增 IPC 方法使用显式方法名、参数 schema、长度和类型限制。
- 不接受任意文件系统路径作为服务端输出目标；本机输出路径需由主进程选择器或受控工作区确认。
- 不把 Renderer 输入直接拼接成 shell 命令。
- 不扩大现有 Node Integration / remote API 权限。新增云模块优先在 Main Process 实现。

## 3. FFmpeg 执行

- 使用参数数组启动 FFmpeg / FFprobe，不通过 shell 拼接命令。
- 对输入文件、输出目录、时长、帧数、并发和文件大小设置上限。
- 默认禁止覆盖源文件；输出文件名冲突时生成新名称或要求用户确认。
- Worker 运行时使用非 root 用户和独立任务目录；限制临时磁盘配额、CPU / 内存和执行时长。
- 取消任务时终止对应进程组并清理任务临时文件。

## 4. 远程 API

- 只通过 HTTPS 暴露。
- 每台桌面设备使用独立、可撤销的设备凭据；服务端验证权限和任务归属。
- Cloudflare Access 可作为额外访问层，但不能替代应用自身的 API 身份验证和授权。
- 限制请求体大小、速率、任务并发和上传目标。
- 对跨用户 / 跨任务的 fileId、jobId 做服务端授权校验，不能只依赖客户端传入的 ID。

## 5. 数据与日志

- 任务日志只记录 fileId 的脱敏标识、处理阶段和错误码，不记录 OAuth header、Token、完整私有分享链接。
- 默认不保存视频内容；临时输入和输出按 TTL 清理。
- 数据库只保存完成任务所需的元数据。
- 提供“清除本地缓存”和“清除服务器临时文件”功能。

## 6. 发布前安全门禁

- Secret scanning 和依赖漏洞扫描。
- 检查依赖许可证与 FFmpeg 构建许可证。
- 测试 Token 不出现在日志、崩溃报告和前端 DevTools。
- 测试越权访问、路径穿越、符号链接、重复任务和断点续传。
- 默认不提供匿名远程处理 API。
