# CloudCut

**CloudCut** 是一个基于 [LosslessCut](https://github.com/mifi/lossless-cut) 的桌面视频处理项目，目标是在保留成熟的本地视频剪辑体验的基础上，增加云盘素材管理和本机 / 远程双处理模式。

> **当前状态：工程基础阶段。** 当前仓库刚完成 Fork、项目身份调整和开发规范建设。Google Drive 集成、云端预览、远程 Worker 等功能仍在规划中，尚未实现；目前可用的剪辑能力来自上游 LosslessCut。

## 项目目标

- 保留 LosslessCut 的播放器、时间轴、无损裁剪和 FFmpeg 工作流。
- 第一阶段接入 Google Drive：授权、目录浏览、视频选择、元数据和任务输出。
- 支持两种处理后端：
  - **本机模式**：Windows 客户端在本地缓存素材并调用本机 FFmpeg。
  - **服务器模式**：Go API 将任务交给服务器 Worker，Worker 在服务器临时目录处理并回传结果。
- 统一存储接口，为后续 Cloudflare R2、S3 及其他 S3 兼容存储预留扩展点。
- 批量处理、按百分比抽帧、自动归档、上传重试和任务恢复。

## 当前继承的能力

- 视频 / 音频无损裁剪和分段。
- 相同编码流的无损合并与封装格式转换。
- 音轨、字幕轨及其他流的提取和管理。
- FFmpeg / FFprobe 媒体分析、截图和帧导出。
- Electron 桌面应用及 Windows 打包基础。

以上是上游已有能力，不代表 CloudCut 的云盘功能已经完成。

## 技术栈

| 层级 | 技术 |
|---|---|
| 桌面端 | Electron、React、TypeScript |
| 视频处理 | FFmpeg、FFprobe |
| 本机任务 | Electron Main Process |
| 远程 API / Worker | Go |
| 任务与配置数据 | PostgreSQL（服务器模式） |
| 第一阶段存储 | Google Drive API v3 |
| 后续存储 | Cloudflare R2、S3 |
| CI | GitHub Actions |

## 开发状态

| 阶段 | 内容 | 状态 |
|---|---|---|
| P0 | Fork、上游审计、许可证和构建流程核查 | 已完成初步审计 |
| P1 | CloudCut 项目身份、开发文档、上游同步和 CI 基础 | 进行中 |
| P2 | Google OAuth、云盘浏览和元数据 | 未开始 |
| P3 | 本机缓存与本机处理后端 | 未开始 |
| P4 | Go API、服务器 Worker 和任务状态 | 未开始 |
| P5 | 批量处理、抽帧、上传和恢复 | 未开始 |
| P6 | 完整测试、Windows 安装包和 Release | 未开始 |

详细设计见 [CloudCut 技术文档](docs/cloudcut/README.md)。

## 本地开发

上游当前使用 Yarn 4。建议使用 Node.js 22 LTS，并按仓库锁定的 Yarn 版本安装依赖。

```powershell
git clone https://github.com/hctty27/cloudcut.git
cd cloudcut
node .yarn/releases/yarn-4.18.0.cjs install --immutable
node .yarn/releases/yarn-4.18.0.cjs dev
```

完整检查：

```powershell
node .yarn/releases/yarn-4.18.0.cjs check
```

开发环境需要可用的 FFmpeg / FFprobe。打包所需的各平台 FFmpeg 下载脚本位于 `package.json` 的 `download-ffmpeg-*` 命令中。

## 上游与许可证

CloudCut 是对 LosslessCut 的公开 Fork，不是 LosslessCut 官方产品。

- 上游项目：[mifi/lossless-cut](https://github.com/mifi/lossless-cut)
- CloudCut 仓库：[hctty27/cloudcut](https://github.com/hctty27/cloudcut)
- 上游许可证：GNU GPL-2.0-only
- CloudCut 对上游衍生部分继续遵守 GPL-2.0，并保留原作者版权与许可证声明。

分发修改后的桌面程序时，必须同时遵守 GPL-2.0 对对应源代码、许可证和修改声明的要求。详见 [LICENSE](LICENSE)。

## 重要说明

- 目前不提供正式安装包或服务器部署。
- 不要把 Google Drive、R2、S3 或服务器处理视为已经可用的功能。
- 默认不修改或覆盖源视频；所有输出写入用户明确选择的目标目录。
- 上游同步只通过 Pull Request 进行，不自动合并。
