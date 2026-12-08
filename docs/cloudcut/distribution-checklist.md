# v1.0.0 公开分发检查清单

状态：未批准公开发布。保留核心代码冻结。发布 Tag 使用 `cloudcut-v1.0.0`，不移动 LosslessCut 历史 Tag。

## 候选验收记录

- 已通过 CI 的候选代码树：`76e2fcceee68ff16c9701656d67f0f621d7572ee`（master 08184ca 与 PR 4a1e7f5）。
- [Windows CI](https://github.com/hctty27/cloudcut/actions/runs/48006982471) 与 [master CI](https://github.com/hctty27/cloudcut/actions/runs/48008008115) 通过。
- [维护者报告的功能验收](https://github.com/hctty27/cloudcut/pull/6#issuecomment-7509491458) 通过；不等同于真实安装升级及签名更新验收。
- 首版计划未签名，需在下载页和发布说明明确提示。

## FFmpeg 对应源码

已查明的来源（不是完整源码包）：

| 项目 | 记录 |
|---|---|
| 二进制镜像 | [mifi/ffmpeg-builds 9.0-2](https://github.com/mifi/ffmpeg-builds/releases/tag/9.0-2) |
| Windows x64 GPL shared archive | ffmpeg-n9.0-latest-win64-gpl-shared-9.0.zip |
| 镜像资产 SHA256 元数据 | 5098ba222eb35d2efd1a7a527f67428abff221b1a9805c1757b0691099312ddb |
| FFmpeg 源码 | [ae19868753c5bcc2044e331d7a64187e58dde619](https://github.com/FFmpeg/FFmpeg/tree/ae19868753c5bcc2044e331d7a64187e58dde619) |
| 候选构建脚本版本 | [b4a2b1d7cc241786eb8e2b588a7ade40cad48bbd](https://github.com/FFmpeg-Builds/FFmpeg-Builds/tree/b4a2b1d7cc241786eb8e2b588a7ade40cad48bbd) |

候选构建脚本与实际二进制的完整对应关系尚未证实，历史 CI 附件不可用。不要使用上述链接代替完整对应源码。

- [ ] 下载并独立校验镜像资产；记录 ffmpeg/ffprobe -version、-buildconf 与 DLL 清单。
- [ ] 核实构建所使用的全部相应第三方库源码、版本、补丁、配置及构建安装脚本。
- [ ] 归档完整对应源码、适用许可证与校验清单，确保二进制下载用户获得相应源码。
- [ ] 若无法可靠重建溯源，改用受控构建，固定源码与依赖版本并归档，重新运行媒体兼容性和打包测试。不得通过更换一个版本号声称已合规。
- [ ] 核查 CloudCut 本身的对应源码、修改声明及第三方依赖分发义务。

参考：[FFmpeg legal](https://ffmpeg.org/legal.html)、[GPL-2.0](https://www.gnu.org/licenses/old-licenses/gpl-2.0.html)。

## OAuth 与隐私

- [x] 编写个人 OAuth 配置与权限说明。
- [ ] 核实公开分发模式、受限权限的实际验证要求及适用例外；自备客户端不构成自动豁免。
- [ ] 建立真实可用的私密隐私联系渠道，审核隐私政策及公开网页。
- [ ] 确认不包含维护者私有 OAuth 凭据。
- [ ] 记录最终签名/更新策略和 Electron 继承权限风险。

## Tag 和 Release

- [ ] 审核最终代码及文档，确认最新 CI。
- [ ] 创建指向批准 master 的独立 Tag `cloudcut-v1.0.0`。
- [ ] 使用 CloudCut Windows package 工作流（手动输入 draft_version=1.0.0）生成草稿。
- [ ] 核对安装版、便携版、更新元数据、源码归档、许可证、校验和和发布说明。
- [ ] 所有阻塞项完成后再公开发布。

官方说明：[GitHub 发布管理](https://docs.github.com/en/repositories/releasing-projects-on-github/managing-releases-in-a-repository)。本清单不表示合规认证，也不自动创建 Tag 或 Release。
