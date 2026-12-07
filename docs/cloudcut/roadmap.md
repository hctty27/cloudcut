# CloudCut 路线图

## P0：Fork 与上游审计

- [x] 创建公开 Fork `hctty27/cloudcut`。
- [x] 确认 Fork parent 为 `mifi/lossless-cut`。
- [x] 核对默认分支、许可证、依赖、构建脚本和 CI。
- [x] 核对 Electron Main / Preload / Renderer 的边界。
- [x] 在本机克隆仓库并配置 `upstream` remote。

## P1：项目基础

- [x] 建立 CloudCut 产品名、包名和独立应用标识。
- [x] 更新仓库 README 与开发文档。
- [x] 将上游发布 / 商店 / 网站部署工作流限制在上游仓库。
- [x] 建立 CloudCut 自己的 CI 触发分支。
- [x] 建立定期上游同步 PR 工作流。
- [x] 本机依赖安装、类型检查、Lint、150 项单元测试、前端构建、许可证检查和完整 `yarn check` 通过。
- [x] Windows x64 7z 便携包本机生成成功（未签名，仅作开发验证）。
- [ ] GitHub Actions 检查通过并完成 PR 审查。

## P2：Google Drive 基础

- OAuth 2.0 + PKCE / 服务端授权。
- Scope 验证与授权说明。
- 我的云端硬盘 / 共享云端硬盘目录浏览。
- 文件搜索、分页、元数据和多选。
- 授权断开与 Token 安全存储。

## P3：本机处理

- 本机缓存管理和磁盘配额。
- FFprobe 元数据读取。
- 本机 FFmpeg 处理。
- 上传结果与失败重试。
- 缓存清理和源文件保护。

## P4：服务器处理

- Go API 与设备认证。
- PostgreSQL 任务表和状态机。
- Go Worker 与临时目录隔离。
- 服务器 OAuth Token Vault。
- 任务进度、取消、重试和恢复。

## P5：批量自动化

- 批量裁剪 / 合并。
- 按百分比间隔抽帧。
- 按源目录结构归档输出。
- Google Drive Resumable Upload。
- 断点续传、幂等和任务审计。

## P6：发布与部署

- Windows x64 安装包和便携版。
- 完整 CI、许可证和安全检查。
- 用户验收。
- 单独批准后部署 `cloudcut.hcsi.cc` 和服务器 Worker。

当前没有执行 P6，也没有部署任何服务器服务。
