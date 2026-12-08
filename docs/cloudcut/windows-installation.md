# Windows x64 安装与更新

截至 2026-12-08：版本 `1.0.0`，Tag `cloudcut-v1.0.0` 固定于 `1e039dc751a4bcdc32de2d5a68d4e7d620a1b39e`；[Windows 正式打包](https://github.com/hctty27/cloudcut/actions/runs/48024057327) 已触发，最后核查时仍在运行。工作流成功后仅创建维护者可见的 Release 草稿，尚未公开发行。

Windows x64 安装版和便携版仅供维护者个人使用。

### v1.0.1 开发候选：快速启动 ZIP 版

计划增加 `CloudCut-ZIP-1.0.1-x64.zip`。下载并校验 SHA256 后，将整个 ZIP 解压到独立目录，直接双击其中的 `CloudCut.exe`。请保留同目录的 DLL、resources 和其他文件，不要单独移动 EXE。ZIP 只需首次解压；单文件 Portable.exe 每次启动可能释放资源到临时目录，因此更慢。两者都保留用户配置，未签名版本继续手动更新。候选版本必须通过 Windows CI 和实际启动测试后才可发行。


| 文件 | 说明 |
|---|---|
| CloudCut-Setup-1.0.0-x64.exe | NSIS 安装版，默认按用户安装，可选择目录 |
| CloudCut-Portable-1.0.0-x64.exe | 便携版，无需安装；设置及凭据仍保存在系统用户配置中 |
| SHA256SUMS.txt | 发布文件的 SHA256 校验清单 |
| LICENSE / licenses.txt / FFmpeg-LICENSE.txt | 项目及第三方许可说明、Windows FFmpeg 原始 GPL v3 文本 |

构建完成后，维护者登录 GitHub，从 [Release 草稿](https://github.com/hctty27/cloudcut/releases) 或 [本次 Actions](https://github.com/hctty27/cloudcut/actions/runs/48024057327) 下载产物。草稿不是公开下载渠道。校验示例：

```powershell
Get-FileHash .\CloudCut-Setup-1.0.0-x64.exe -Algorithm SHA256
Get-FileHash .\CloudCut-Portable-1.0.0-x64.exe -Algorithm SHA256
Get-Content .\SHA256SUMS.txt
```

将计算结果逐一与对应文件的清单值核对。校验和可以检测文件变化，但不能替代数字签名。

首版不签名，Windows 可能提示未知发布者。不要关闭 Defender、SmartScreen 或修改系统安全策略；如来源、哈希或安全提示存在疑问，请停止安装并核实。便携版和未签名版手动更新，不承诺自动安装。签名版自动更新尚未进行端到端验收。

升级前完成上传、保存编辑项目，并保留需要的设置和本地文件。不要把便携版理解为完全不写入用户目录。当前维护者已报告候选版功能测试正常，CI 已验证安装、卸载、重新安装和重复启动便携版；真实环境的安装升级及签名更新不能据此视为已验证。
