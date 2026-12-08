# CloudCut 路线图

截至 2026-12-08：版本 `1.0.0`，Tag `cloudcut-v1.0.0` 固定于 `1e039dc751a4bcdc32de2d5a68d4e7d620a1b39e`；[Windows 正式打包](https://github.com/hctty27/cloudcut/actions/runs/48024057327) 已触发，最后核查时仍在运行。工作流成功后仅创建维护者可见的 Release 草稿，尚未公开发行。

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
- [x] GitHub Actions 检查通过，PR #1 已合并。

## P2：Google Drive 基础

- [x] 桌面端 OAuth 2.0 Authorization Code + PKCE，使用 127.0.0.1 随机端口回调和 state 校验。
- [x] Refresh Token 使用 Electron safeStorage 加密保存；提供连接状态、断开与撤销入口。
- [x] Google Drive API v3 只读访问、文件元数据、目录分页和共享云端硬盘列表。
- [x] 空白编辑器中提供云盘浏览器、当前目录搜索、面包屑导航和文件选择。
- [ ] 创建 CloudCut 专用 Google Cloud 项目 / Desktop OAuth Client，并完成真实账号授权验收。
- [ ] 根据 Google OAuth 验证要求准备隐私政策与公开分发验证材料。

说明：P2 目前完成代码与本地质量门禁；真实 Google OAuth 端到端验证需要 CloudCut 自己的 Desktop Client ID。

## P3：本机处理（PR #3 已合并）

- [x] 本机缓存管理和磁盘配额。
- [x] FFprobe 元数据读取。
- [x] 本机 FFmpeg 处理。
- [x] 上传结果与失败重试。
- [x] 缓存清理和源文件保护。

## P4：服务器处理（暂缓）

不作为 v1.0.0 前置条件，按需恢复。

## P5：批量自动化（暂缓）

不作为 v1.0.0 前置条件，按需恢复。

## P6：Windows 正式发布（优先）

- [x] 用户确认预览及编辑正常，PR #3 已合并。
- [x] Windows x64 NSIS 安装包与便携版构建、托管 CI 冒烟测试，PR #4 已合并。
- [ ] 最终 v1.0.0 真机安装、升级、便携版重复启动验收。
- [ ] GitHub 更新检查、签名及自动更新验证。
- [x] 必要安全加固、中文默认配置与自动化 CI；完整 Electron 隔离及 Remote API 重构暂缓，保留上游兼容性并记录剩余风险。
- [ ] OAuth 公开分发合规、许可证及发布材料。
- [x] 版本 1.0.0、独立 Tag、FFmpeg 9.1 个人使用配置合并（PR #5–#8）。
- [x] 已触发正式 Windows 草稿打包。
- [ ] 核对最终打包及草稿附件。
- [ ] 如未来需要公开发行，完成分发合规并单独批准。

详见 [P6 release preparation](p6-release-prep.md)。不部署服务器。
