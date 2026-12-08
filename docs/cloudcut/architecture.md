# CloudCut 总体架构

## 1. 设计目标

CloudCut 以 LosslessCut 的 Electron 桌面端和 FFmpeg 工作流为基础，增加云存储入口与可切换的处理后端。

核心边界：

1. **Storage Provider** 负责列举、读取、下载和上传文件，不负责视频剪辑。
2. **Processing Backend** 负责执行媒体任务，不关心文件来自哪个云存储。
3. **Job Service** 负责任务状态、取消、重试、进度和结果。
4. 桌面 Renderer 负责 UI；OAuth 凭据、文件系统、FFmpeg 和远程服务凭据由主进程或服务器管理。

## 2. 逻辑架构

```mermaid
flowchart TD
  UI["Electron Renderer / React"] --> IPC["Typed Main-process API"]
  IPC --> CLOUD["Cloud Workspace"]
  CLOUD --> STORAGE["Storage Provider"]
  CLOUD --> JOBS["Job Service"]
  JOBS --> LOCAL["Local Processing Backend"]
  JOBS --> REMOTE["Remote Processing Backend"]
  STORAGE --> DRIVE["Google Drive Provider"]
  STORAGE -. future .-> R2["Cloudflare R2 Provider"]
  STORAGE -. future .-> S3["S3 Provider"]
  LOCAL --> LOCALCACHE["Windows Cache"]
  LOCAL --> LOCALFF["Local FFmpeg / FFprobe"]
  REMOTE --> API["Go API"]
  API --> QUEUE["PostgreSQL Job Store"]
  QUEUE --> WORKER["Go Worker"]
  WORKER --> TMP["Server Temp Workspace"]
  WORKER --> FFMPEG["Server FFmpeg"]
  DRIVE --> GDRIVE["Google Drive API v3"]
  WORKER --> GDRIVE
```

## 3. 桌面端

沿用 Electron + React + TypeScript，不重写现有播放器和时间轴。

新增模块建议放在独立目录，避免把云盘逻辑散落到剪辑核心：

- `src/main/cloud/`：主进程服务、OAuth、缓存、任务和存储适配器。
- `src/renderer/src/cloud/`：云盘浏览器、连接状态和任务 UI。
- `src/common/cloud/`：跨进程共享的数据结构与 Zod Schema。

现有上游使用 Electron IPC 和 `@electron/remote`。新增云功能不得把 Google Refresh Token 放入 Renderer；所有跨进程参数必须经过 schema 校验。后续可单独评估迁移到 `contextBridge` / `contextIsolation`，不要在云功能中扩大 Node.js 直接访问面。

## 4. 存储接口

TypeScript 端的概念接口：

```ts
export interface StorageProvider {
  readonly id: string;
  list(parentId: string, cursor?: string): Promise<StoragePage>;
  stat(fileId: string): Promise<StorageFile>;
  downloadTo(fileId: string, destination: string, signal?: AbortSignal): Promise<void>;
  uploadFrom(parentId: string, source: string, options?: UploadOptions): Promise<StorageFile>;
  createFolder(parentId: string, name: string): Promise<StorageFile>;
}
```

第一阶段只实现 Google Drive Provider。未来 R2 / S3 通过同一接口接入，不允许把 Google Drive 的 fileId、OAuth token 或 API 细节泄漏到剪辑核心。

### Google Drive 读取策略

- P2 桌面端采用 OAuth 2.0 Authorization Code + PKCE，系统浏览器授权，127.0.0.1 随机端口 loopback 回调；校验随机 `state`，不使用嵌入式 WebView。
- CloudCut 当前申请 `drive.readonly`，用于完整浏览 My Drive、共享云端硬盘、目录、搜索和视频元数据；该 scope 属于 Restricted Scope，公开分发前需按 Google 要求完成验证。
- `drive.file` 只覆盖应用创建或用户明确选择并授权给应用的文件，不满足完整 Drive 目录浏览目标。
- `drive.readonly` 不提供上传权限。P3 实现上传时必须单独评估最小写权限和重新授权流程；Google Installed App 不支持 Incremental Authorization。
- 列举共享云端硬盘时使用 Drive API v3 的 `supportsAllDrives`、`includeItemsFromAllDrives` 和 `corpora=drive`。
- 预览可以研究 HTTP Range / 分段读取；但不能假设所有容器和编码都能可靠随机访问。

## 5. 本机处理模式

初始实现优先保证兼容性：

1. 用户在 Google Drive 浏览器中选择视频。
2. 主进程把视频下载到受配额约束的本机缓存。
3. FFprobe 读取元数据，LosslessCut / FFmpeg 使用本地可寻址文件。
4. 输出写入独立任务目录。
5. 上传成功后清理缓存；用户可配置保留输出副本。

这意味着本机模式仍会传输视频数据到 Windows，只是不要求用户手动下载和管理文件。后续可以评估 Range Proxy 与分段缓存，减少预览和部分任务的完整下载量；不要在第一版承诺“完全不落地”。

## 6. 服务器处理模式

服务器模式由独立 Go 服务承担：

- Go API：身份认证、任务创建、查询、取消和结果信息。
- PostgreSQL：任务元数据、状态、重试次数和审计记录。
- Worker：获取 Google Drive 输入、在服务器临时目录执行 FFmpeg、上传输出。
- 临时目录：有容量上限、任务隔离和 TTL 清理。
- API 与 Worker 分离，后续可水平扩展 Worker。

V1 先按单用户自托管设计，不建设复杂的多租户账号系统。服务器需要单独完成 Google OAuth 连接，并加密保存 Refresh Token；不把桌面端长期凭据直接复制到 Worker。

## 7. 任务状态

建议状态机：

```
queued
  -> preparing
  -> downloading
  -> processing
  -> uploading
  -> completed

任意非终态 -> cancel_requested -> canceled
任意执行阶段 -> retry_wait -> queued
不可恢复错误 -> failed
```

每个任务保存：

- jobId、storageProvider、sourceFileId、sourceVersion / modifiedTime。
- processingMode、operation、参数和输出目录。
- 当前阶段、进度、开始 / 结束时间、错误代码。
- 上传目标 fileId、结果大小和校验信息。

任务必须具备幂等标识，重试不得重复创建多个不可追踪的输出文件。

## 8. 第一批媒体工作流

- 无损裁剪、分割和合并：复用 LosslessCut / FFmpeg 现有能力。
- 抽帧：支持按百分比间隔生成帧图片，例如 5% 间隔；按源目录层级归档。
- 批量任务：限制并发，显示每个文件和整体进度。
- 上传：Google Drive Resumable Upload，支持分块、重试和恢复。
- 源文件默认只读；不覆盖原文件。

## 9. 远期扩展

第二阶段存储：

- Cloudflare R2
- S3 兼容存储

增加 Provider 不应要求修改剪辑 UI、任务状态机或 FFmpeg 命令构造。
