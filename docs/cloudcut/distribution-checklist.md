# v1.0.0 公开分发检查清单

截至 2026-12-08：版本 `1.0.0`，Tag `cloudcut-v1.0.0` 固定于 `1e039dc751a4bcdc32de2d5a68d4e7d620a1b39e`；[Windows 正式打包](https://github.com/hctty27/cloudcut/actions/runs/48024057327) 已触发，最后核查时仍在运行。工作流成功后仅创建维护者可见的 Release 草稿，尚未公开发行。

状态：仅个人使用，未批准公开发布。保留核心代码冻结及 LosslessCut 历史 Tag。

## 当前验收记录

- [master Test](https://github.com/hctty27/cloudcut/actions/runs/48021081470) 与 [FFmpeg 9.1 候选 Windows CI](https://github.com/hctty27/cloudcut/actions/runs/48017946778) 已通过，PR #8 已合并。
- 最终 Tag 打包和草稿附件仍需核对。

## 历史候选验收记录（FFmpeg 9.0）

- 已通过 CI 的候选代码树：`76e2fcceee68ff16c9701656d67f0f621d7572ee`（master 08184ca 与 PR 4a1e7f5）。
- [Windows CI](https://github.com/hctty27/cloudcut/actions/runs/48006982471) 与 [master CI](https://github.com/hctty27/cloudcut/actions/runs/48008008115) 通过。
- [维护者报告的功能验收](https://github.com/hctty27/cloudcut/pull/6#issuecomment-7509491458) 通过；不等同于真实安装升级及签名更新验收。
- 首版计划未签名，需在下载页和发布说明明确提示。

## FFmpeg 对应源码（历史 9.0 溯源）

已查明的来源（不是完整源码包）：

| 项目 | 记录 |
|---|---|
| 二进制镜像 | [mifi/ffmpeg-builds 9.0-2](https://github.com/mifi/ffmpeg-builds/releases/tag/9.0-2) |
| Windows x64 GPL shared archive | ffmpeg-n9.0-latest-win64-gpl-shared-9.0.zip |
| 镜像资产 SHA256（已下载验证） | 5098ba222eb35d2efd1a7a527f67428abff221b1a9805c1757b0691099312ddb |
| FFmpeg 源码 | [ae19868753c5bcc2044e331d7a64187e58dde619](https://github.com/FFmpeg/FFmpeg/tree/ae19868753c5bcc2044e331d7a64187e58dde619) |
| 候选构建脚本版本 | [b4a2b1d7cc241786eb8e2b588a7ade40cad48bbd](https://github.com/FFmpeg-Builds/FFmpeg-Builds/tree/b4a2b1d7cc241786eb8e2b588a7ade40cad48bbd) |

候选构建脚本与实际二进制的完整对应关系尚未证实，历史 CI 附件不可用。不要使用上述链接代替完整对应源码。

- [x] 下载并独立校验镜像资产；从二进制提取版本、configure 参数与 DLL 清单（未在 Linux 上直接运行 Windows 二进制）。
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

- [x] 确认 Tag 对应 master Test CI 和 FFmpeg 9.1 候选 Windows CI 通过。
- [x] 创建独立 Tag `cloudcut-v1.0.0`。
- [x] 触发 CloudCut Windows package 工作流（draft_version=1.0.0）。
- [ ] 确认最终打包成功并生成草稿。
- [ ] 核对安装版、便携版、更新元数据、源码归档、许可证、校验和和发布说明。
- [ ] 所有阻塞项完成后再公开发布。

官方说明：[GitHub 发布管理](https://docs.github.com/en/repositories/releasing-projects-on-github/managing-releases-in-a-repository)。本清单不表示合规认证，也不自动创建 Tag 或 Release。

## 2026-12-08 原始二进制核验

原始 Windows x64 压缩包已实际下载并通过 SHA256 校验。主源码归档 SHA256 `39c24f438fafbcfcb505c35cc92d2e2d1e3ce9b1cba6bbacf448314ddd717b37`；候选构建脚本归档 SHA256 `e250ee310b7a033fe28781f569015183ae320937ffe5722c34226e27ee12c892`。从 avutil-61.dll 中提取版本及 configure 参数，确认 `--enable-gpl --enable-version3 --enable-shared --disable-static`，原始 LICENSE.txt 是 GNU GPL v3；原始许可证 SHA256 `8ceb4b9ee5adedde47b31e975c1d90c73ad27b6b165a1dcd80c7c545eb65b903`。FFmpeg 与 CloudCut 自身许可证分别标识。Windows x64 下载脚本固定原始压缩包哈希，保留原始许可证进入资源目录及发布附件，发布验证检查许可证哈希。二进制版本未更换。

仍需完整第三方源码缓存、候选构建脚本对应关系以及许可证兼容性审查；上游 download.sh 可按固定脚本归档依赖，但历史缓存已过期，必须核实每项来源是否固定且可恢复，不能用重下载结果冒充原历史缓存。当前未批准公开发布。

## FFmpeg 9.1 — Windows x64 个人使用版已合并，未批准公开分发

The prior historical build's original logs and source cache have expired. The merged Windows x64 configuration uses a fresh binary from the immutable [2026-12-07 release](https://github.com/FFmpeg-Builds/FFmpeg-Builds/releases/tag/autobuild-2026-12-07-13-42). Other platforms retain their existing binaries. Archive SHA256 `e4ef450ba028007f3d688ebe7af327ba60d2e9904519a33654e811f3e00fc27a` independently verified. FFmpeg source `79619c55e3882426a7e511c5e41186c4ba3b2e12`, build scripts `451e14d68f79cb7aa7916ff7f50961fc306ffb1f`, original GPLv3 license unchanged. Main source and scripts downloaded and hashed. Original [download-cache artifact 16059010960](https://github.com/FFmpeg-Builds/FFmpeg-Builds/actions/runs/47817122517/artifacts/16059010960) is 2257452027 bytes; connector's 512 MiB download limit prevents retrieval, and the storage host is not authenticated. The maintainer reported downloading the original cache and successful functional testing. Its complete contents and correspondence have not been independently verified. Windows candidate CI passed and PR #8 merged for personal use only; public binary distribution remains blocked until provenance and other distribution gates are satisfied.
