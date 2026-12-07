# LosslessCut 上游同步策略

## 上游配置

- Upstream：`https://github.com/mifi/lossless-cut.git`
- 上游仓库：`mifi/lossless-cut`
- 上游默认分支：`master`
- CloudCut 仓库：`hctty27/cloudcut`
- CloudCut 稳定分支：`master`

本地仓库应保留两个 remote：

```bash
git remote add upstream https://github.com/mifi/lossless-cut.git
git remote -v
```

## 同步原则

1. 定期从上游 `master` 获取更新。
2. 通过 `automation/upstream-sync` 分支创建同步 PR。
3. **不自动合并 PR**；必须检查差异、CI、依赖变化和行为变更。
4. 如果出现冲突，自动工作流停止，不强制覆盖 CloudCut 代码。
5. 不对共享的 `master` 做 rebase / force-push。
6. CloudCut 功能优先放在独立模块中，减少修改上游核心文件。

## 冲突处理

重点检查：

- `package.json`：上游依赖和 scripts 需要同步，但必须保留 CloudCut 的产品名、版本、appId、仓库地址和构建目标。
- `src/main/index.ts` / preload：检查 Electron IPC 和安全边界变化。
- `src/main/ffmpeg.ts`、`src/renderer/src/App.tsx`、时间轴模块：优先接受上游修复，避免复制旧实现。
- `.github/workflows/`：保留 CloudCut 自己的测试、上游同步和发布门禁。
- `LICENSE`、版权声明和第三方依赖许可证：不得删除或弱化。

## 手动同步步骤

```bash
git fetch upstream
git switch master
git pull --ff-only origin master
git switch -c automation/upstream-sync
git merge --no-ff upstream/master
# 解决冲突并运行完整检查
git push -u origin automation/upstream-sync
```

之后创建 Pull Request 到 CloudCut 的 `master`。审查通过后再手动合并。

## 自动化

GitHub Actions 每周检查一次上游，并尝试创建同步 PR。自动化只负责准备 PR，不负责合并。若上游有冲突，工作流失败并提示人工处理。

## GitHub Actions repository setting

To let the scheduled workflow open a PR with GITHUB_TOKEN, enable **Settings -> Actions -> General -> Workflow permissions -> Allow GitHub Actions to create and approve pull requests**. The workflow only creates or updates a PR; it never merges it.
The scheduled workflow also dispatches the Test workflow explicitly. GitHub suppresses most follow-up workflow runs caused by `GITHUB_TOKEN`, so this explicit `workflow_dispatch` keeps CI running for automated upstream-sync branches. The repository Actions permission must allow the workflow to dispatch actions.
