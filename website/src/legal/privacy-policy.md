# CloudCut privacy policy

CloudCut is a desktop media editor derived from LosslessCut. Local editing runs on your computer. Cloud features are optional and require your authorization. CloudCut is maintained at [hctty27/cloudcut](https://github.com/hctty27/cloudcut).

## Google Drive

When you connect Google Drive, CloudCut requests access through Google's OAuth consent screen. It uses the account identity, file and folder metadata, and video contents to browse, preview, download, cache, and edit the files you choose. If you separately enable upload permission, CloudCut uses that access to create new video files in a destination you confirm. It does not intentionally overwrite or delete existing Drive files as part of this workflow.

OAuth credentials and resumable upload session records are stored locally using Electron safeStorage backed by the operating system. The app uses the Google Drive API directly; the current desktop implementation does not relay your Drive files or credentials through a CloudCut-operated server. Local caches, exports and upload history remain on your computer until you remove them. Clearing a local upload queue does not delete cloud files.

Disconnecting Drive removes the app's locally stored authorization credentials. You can also revoke access in your [Google Account connections](https://myaccount.google.com/connections). Revoking access does not automatically remove local copies or exported videos.

CloudCut's use and transfer of information received from Google APIs to any other app will adhere to the [Google API Services User Data Policy](https://developers.google.com/terms/api-services-user-data-policy), including the Limited Use requirements. CloudCut uses Drive data to provide the file operations you request, not for advertising, sale of user data, or training generalized AI models.

## Local data

CloudCut stores settings, editing projects, diagnostic logs, media cache, exports and transfer records locally. Cached videos and completed exports are ordinary media files, not encrypted vaults. Protect your Windows account and storage appropriately. Use the application's cache controls and operating system file management to remove unwanted local data. Review logs before sharing them in a support request.

## Network requests

Google handles authentication and Drive requests under its [privacy policy](https://policies.google.com/privacy). GitHub handles update checks, release downloads and repository visits under its [privacy statement](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement). You may disable update checks in Settings. The inherited `--disable-networking` option disables supported application networking; it is not a system firewall.

Inherited optional map functionality may request map tiles from OpenStreetMap. Electron and Chromium may make their own network requests, for example for spell-check dictionaries. External links open in your browser and are governed by the destination's policies.

## Website and contact

The project website and its hosting providers may process ordinary web request information. This policy does not assert that a not-yet-deployed website has specific logging or analytics settings.

For privacy questions or requests, use the project's [GitHub issues](https://github.com/hctty27/cloudcut/issues). Do not post credentials, private file names, or personal information in public issues. A dedicated private contact channel must be established before public distribution.

Last updated: December 8, 2026.
