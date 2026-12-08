# CloudCut

**CloudCut** 是基于 [LosslessCut](https://github.com/mifi/lossless-cut) 的 Windows 桌面视频编辑器，提供 Google Drive 素材浏览与本地无损剪辑工作流。

> 当前：v1.0.0 个人使用版，代码已合并，Tag 已创建，正式打包已启动。尚未公开发行。

## 已实现的功能

- 本地视频、音频的无损裁剪、分段、合并、封装转换与轨道管理。
- Google Drive OAuth 授权、目录浏览、搜索、视频预览和本地缓存。
- 本地 FFmpeg / FFprobe 编辑、导出；源视频默认保持不变。
- 可选的云盘上传、明确的上传确认、队列恢复及历史记录。
- Windows x64 安装版、便携版；新配置默认简体中文。
- v1.0.1 开发候选增加 ZIP 解压即用版，避免每次启动自解压；候选构建和验收完成前不代表已发布。
- GitHub 稳定版本检查；未签名及便携版使用手动下载更新。

服务器处理（P4）、批量自动化（P5）和其他云盘平台暂缓，不属于 v1.0.0。

## 下载与使用

截至 2026-12-08：版本 `1.0.0`，Tag `cloudcut-v1.0.0` 固定于 `1e039dc751a4bcdc32de2d5a68d4e7d620a1b39e`；[Windows 正式打包](https://github.com/hctty27/cloudcut/actions/runs/48024057327) 已触发，最后核查时仍在运行。工作流成功后仅创建维护者可见的 Release 草稿，尚未公开发行。

维护者登录 GitHub 后可查看 [Release 草稿](https://github.com/hctty27/cloudcut/releases) 或 Actions 产物（成功生成后）。Windows x64 使用固定 FFmpeg 9.1；首版未签名，手动更新。公开分发仍需完成合规核查。

- [Windows 安装与校验说明](docs/cloudcut/windows-installation.md)
- [Google Drive 授权配置教程](docs/cloudcut/google-drive-setup.md)
- [v1.0.0 发布说明](docs/cloudcut/v1.0.0-release-notes.md)
- [第三方源码与发布门槛](docs/cloudcut/distribution-checklist.md)

## 技术栈

Electron、React、TypeScript、FFmpeg、FFprobe、Google Drive API v3、GitHub Actions。当前处理全部在本地，不需要部署服务器。

## 本地开发

使用 Node.js 22 和仓库锁定的 Yarn 版本。

```powershell
git clone https://github.com/hctty27/cloudcut.git
cd cloudcut
corepack enable
yarn install --immutable
yarn download-ffmpeg-win32-x64
yarn dev
```

完整检查：`yarn check`。Windows 打包：`yarn pack-win`。开发构建不代表公开分发授权。

## 上游与许可证

CloudCut 是 LosslessCut 的独立 Fork，不是官方 LosslessCut 产品。保留原作者版权与 [GPL-2.0-only](LICENSE) 声明。FFmpeg 及其他第三方组件遵循各自许可证。公开分发二进制前，须落实完整对应源码、构建脚本及许可证的提供义务；详见分发清单。

上游同步仅通过 PR；保留原有 Tag，CloudCut 使用 `cloudcut-v<version>`。
