# CloudCut 技术文档

截至 2026-12-08：版本 `1.0.0`，Tag `cloudcut-v1.0.0` 固定于 `1e039dc751a4bcdc32de2d5a68d4e7d620a1b39e`；[Windows 正式打包](https://github.com/hctty27/cloudcut/actions/runs/48024057327) 已触发，最后核查时仍在运行。工作流成功后仅创建维护者可见的 Release 草稿，尚未公开发行。

## 使用与发布

- [Windows 安装与更新](windows-installation.md)
- [Google Drive 授权配置](google-drive-setup.md)
- [v1.0.0 发布说明](v1.0.0-release-notes.md)
- [公开分发检查清单](distribution-checklist.md)
- [P6 发布准备与验收记录](p6-release-prep.md)

## 开发与架构

- [总体架构](architecture.md)：桌面端、存储适配器、本机 / 远程处理、任务状态。
- [安全设计](security.md)：Google OAuth、Token 管理、IPC、FFmpeg 执行与临时文件。
- [上游同步策略](upstream-sync.md)：跟踪 LosslessCut master，自动创建同步 PR，不自动合并。
- [开发与测试](development.md)：本机开发环境、质量门禁和验收要求。
- [路线图](roadmap.md)：P0–P6 阶段目标和交付标准。

这些文档描述目标设计。标记为“未实现”的能力不能当作当前版本已经提供的功能。
