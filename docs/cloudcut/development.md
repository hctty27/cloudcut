# 开发与测试

## 环境

- Windows 10 / 11 x64。
- Node.js 22 LTS（跟随上游 CI）。
- Yarn 4.18.0（仓库内置 `.yarn/releases/yarn-4.18.0.cjs`）。
- Git。
- FFmpeg / FFprobe；开发模式可使用 PATH 中的版本，打包时按上游脚本下载对应平台版本。

## 安装与启动

```powershell
git clone https://github.com/hctty27/cloudcut.git
cd cloudcut
node .yarn/releases/yarn-4.18.0.cjs install --immutable
node .yarn/releases/yarn-4.18.0.cjs dev
```

## 本地检查

```powershell
node .yarn/releases/yarn-4.18.0.cjs tsc
node .yarn/releases/yarn-4.18.0.cjs lint
node .yarn/releases/yarn-4.18.0.cjs test run
node .yarn/releases/yarn-4.18.0.cjs build
node .yarn/releases/yarn-4.18.0.cjs check-licenses
```

最终质量门禁以 `yarn check` 为准。CI 使用 Node.js 22，并在 Ubuntu 和 Windows 上运行测试。

## 分支约定

- `master`：稳定基线。
- `cloudcut/*`：功能开发。
- `automation/upstream-sync`：自动上游同步 PR。
- 每个功能分支通过 Pull Request 合并；不直接向 master 推送功能代码。

## Pull Request 要求

- 说明用户可见变化、实现范围和不做的内容。
- 附上测试命令和测试结果。
- 涉及 UI 时提供截图或录屏。
- 涉及 OAuth / 存储时说明 scope、Token 保存位置和失败恢复策略。
- 不提交真实 Token、视频样本、缓存、构建产物或个人云盘数据。
- 修改上游已有用户可见行为时，遵循仓库 `AGENTS.md` 的 Changelog 约定。

## 打包范围

第一阶段 Windows 只启用 7z 便携包目标。AppX / Microsoft Store 与 macOS App Store 打包暂时关闭，因为上游配置中的发布者身份和签名资料不属于 CloudCut。只有在 CloudCut 建立自己的发布者身份、证书和 package family 配置后，才能重新启用对应目标。

## 部署边界

功能必须在 GitHub CI 通过后才可合并。服务器部署是独立阶段，必须在用户明确确认后执行；当前阶段不部署服务器。
