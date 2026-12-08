# Windows x64 安装与更新

v1.0.0 计划提供安装版和便携版。正式 Release 尚未发布。

| 文件 | 说明 |
|---|---|
| CloudCut-Setup-1.0.0-x64.exe | NSIS 安装版，默认按用户安装，可选择目录 |
| CloudCut-Portable-1.0.0-x64.exe | 便携版，无需安装；设置及凭据仍保存在系统用户配置中 |
| SHA256SUMS.txt | 发布文件的 SHA256 校验清单 |
| LICENSE / licenses.txt / FFmpeg-LICENSE.txt | 项目及第三方许可说明、Windows FFmpeg 原始 GPL v3 文本 |

下载仅使用项目的 [Releases 页面](https://github.com/hctty27/cloudcut/releases) 或维护者明确指定的 GitHub Actions 候选产物。校验示例：

```powershell
Get-FileHash .\CloudCut-Setup-1.0.0-x64.exe -Algorithm SHA256
Get-FileHash .\CloudCut-Portable-1.0.0-x64.exe -Algorithm SHA256
Get-Content .\SHA256SUMS.txt
```

将计算结果逐一与对应文件的清单值核对。校验和可以检测文件变化，但不能替代数字签名。

首版计划不签名，Windows 可能提示未知发布者。不要关闭 Defender、SmartScreen 或修改系统安全策略；如来源、哈希或安全提示存在疑问，请停止安装并核实。便携版和未签名版手动更新，不承诺自动安装。签名版自动更新尚未进行端到端验收。

升级前完成上传、保存编辑项目，并保留需要的设置和本地文件。不要把便携版理解为完全不写入用户目录。当前维护者已报告候选版功能测试正常，CI 已验证安装、卸载、重新安装和重复启动便携版；真实环境的安装升级及签名更新不能据此视为已验证。
