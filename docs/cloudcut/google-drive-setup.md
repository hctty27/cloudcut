# Google Drive 配置（个人自用或经授权的测试）

CloudCut 本地编辑无需 Google 账号。Google Drive 功能需要用户自己的 OAuth Desktop Client ID 和客户端密钥；CloudCut 不提供共享 OAuth 凭据。

## 创建凭据

1. 登录 [Google Cloud Console](https://console.cloud.google.com/)，创建专用于本应用的项目。
2. 在 API 库启用 Google Drive API。
3. 在 Google Auth Platform 配置应用信息、受众和数据访问权限。仅个人使用时，若控制台提供 Personal 模式且满足条件，可按官方指引配置。测试模式按实际需要添加测试用户；组织账号还可能受管理员策略限制。
4. 在 Clients（客户端）创建 OAuth 客户端，应用类型选择 Desktop app（桌面应用）。
5. 在 CloudCut 的“浏览 Google 云端硬盘”入口填写 Google OAuth 桌面客户端 ID 和客户端密钥，使用系统浏览器完成授权。不要在聊天、截图、公共 Issue 或仓库中分享凭据。
6. 浏览文件并选择视频。需要回传导出结果时，再按程序提示启用可选上传权限。

桌面 OAuth 使用本机回环地址及 PKCE，无需为此部署远程回调服务器。不要关闭安全检查或将凭据提交到 Git。

## 权限与数据

- `drive.readonly`：浏览与读取云盘文件，属于受限权限。
- `drive.file`：可选上传功能使用的文件级权限，属于非敏感权限；CloudCut 当前的上传工作流仅创建新文件。
- OAuth 授权与上传恢复记录通过 OS 保护的本地存储保存；视频缓存和导出不是加密保险库。
- 断开连接或撤销授权不会自动删除本地文件。可在 [Google 账号连接](https://myaccount.google.com/connections) 中撤销访问。

## 验证与故障处理

自用不等于所有公开分发均自动豁免。受限权限的公开应用必须根据实际使用模式核实 Google 验证和政策要求；用户自备客户端不是规避验证的方式。若账号或组织策略拒绝授权，请按官方流程处理，不绕过提示或限制。

测试模式可能限制账号数量及授权有效期；请参照控制台显示的当前政策。遇到授权失效时重新授权，并保持原客户端及账号以恢复待处理上传。

官方参考：[桌面 OAuth](https://developers.google.com/identity/protocols/oauth2/native-app) · [配置授权](https://developers.google.com/workspace/guides/configure-oauth-consent) · [Drive 权限](https://developers.google.com/workspace/drive/api/guides/api-specific-auth) · [受限权限验证](https://developers.google.com/identity/protocols/oauth2/production-readiness/restricted-scope-verification)。
