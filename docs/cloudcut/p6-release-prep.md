# CloudCut v1.0.0 release preparation

## Current status (2026-12-08)

截至 2026-12-08：版本 `1.0.0`，Tag `cloudcut-v1.0.0` 固定于 `1e039dc751a4bcdc32de2d5a68d4e7d620a1b39e`；[Windows 正式打包](https://github.com/hctty27/cloudcut/actions/runs/48024057327) 已触发，最后核查时仍在运行。工作流成功后仅创建维护者可见的 Release 草稿，尚未公开发行。

[master Test](https://github.com/hctty27/cloudcut/actions/runs/48021081470) 与 [FFmpeg 9.1 候选 Windows CI](https://github.com/hctty27/cloudcut/actions/runs/48017946778) passed. PRs #3–#8 are merged. Windows x64 uses FFmpeg 9.1 for personal use; public distribution remains blocked. Historical records below describe earlier stages, not current status.

## Scope

P4 remote processing and P5 batch cutting/frame extraction are deferred, not required for v1.0.0. CloudCut remains a Windows-first, local LosslessCut-derived cloud media editor. No server deployment.

P3 PR #3 has merged after the maintainer reported that preview and editing work. Local download, cancel, edit/export, D-drive locations, write consent, upload and restart/resume have been user-tested. Do not label any missing acceptance as passed.

## Windows packaging

- Build on Windows x64: `yarn install --immutable`, `yarn download-ffmpeg-win32-x64`, `yarn check`, `yarn pack-win`.
- NSIS installer: CloudCut-Setup-VERSION-x64.exe, per-user by default, installation directory selectable; uninstall preserves app data.
- Portable executable: CloudCut-Portable-VERSION-x64.exe. No installation required; configuration and credentials remain in the OS profile, not the portable executable. Portable updates are manual.
- Windows packaging builds test artifacts with update metadata, blockmap, licenses and SHA256SUMS. The build job has read-only repository permission. A separate manual draft job requires an existing stable-version tag pointing to the exact master commit and matching package version. It creates a draft only, never a public release or tag. The tag exists and the workflow was dispatched; draft generation is not yet verified.
- Verify the FFmpeg/FFprobe binaries via afterPack, run offline launch and a local export smoke test. Test installation, removal, portable launch, and Windows Defender/SmartScreen behavior. Never test against an existing working profile without consent.

## Updates

Startup update checks directly query CloudCut's public GitHub Releases API. Ignore missing releases, malformed tags, and prereleases; bound the network timeout. The menu opens the exact release page for unsigned, portable, and non-Windows builds. Signed packaged Windows installer builds can use the new in-app update flow.

NSIS update integration pins electron-updater 6.8.12, uses the public hctty27/cloudcut GitHub provider, disables prereleases, downgrades, web installers and install-on-quit, and requires separate download and restart consent. Valid Authenticode signatures with the same certificate thumbprint as the current executable are required for the installer, including a recheck immediately before installation. Unsigned builds fall back to the release page. Active cloud transfers block restart. Certificate rotation requires a manual verified reinstall. Windows signing credentials, signed update metadata, real upgrade/rollback acceptance and automated updater-specific tests remain pending. Portable distribution remains manual.

## Security and public-release gate

- Main-frame sender checks now cover legacy IPC events and file reveal/trash handlers as well as the RPC bridge. This does not prevent a compromised main renderer from abusing its inherited privileges.
- Decision (2026-12-08): full Electron isolation and removal of @electron/remote are deferred to preserve upstream compatibility. The inherited renderer retains Node integration and is not sandboxed. A compromised renderer can access local resources; do not claim full isolation. Maintain sender validation, navigation restrictions, permission checks, credential protection and packaged Electron fuses. Reassess residual risk before public distribution.
- Treat CSP and renderer migrations as separate compatibility-tested changes, not v1.0.0 prerequisites.
- Keep OAuth and resumable upload credentials in OS-protected storage. Do not package personal OAuth credentials or configuration.
- Before distribution, confirm Google OAuth restricted-scope verification requirements, privacy policy, and GPL/FFmpeg source obligations. Secure-store behavior and real playback still require acceptance.
- Publish only after code/signing/update/acceptance gates, release notes approval and version/tag verification. Prepare a GitHub draft release, verify installer, portable, checksums, licenses and update metadata; then publish separately after approval.

The package version is 1.0.0. The tag exists and the draft build is in progress. No server deployment or public release.

The CloudCut privacy policy has been rewritten to document optional Drive access, uploads and local data; private contact channel, deployment and OAuth verification still require review. A release verifier checks asset existence and the installer SHA512 in latest.yml. FFmpeg corresponding-source obligations must still be checked before distribution.

## Historical record: 2026-12-08 release acceptance update

- Production dependency audit identified three Windows command/argument injection advisories in cross-spawn 7.0.6 through execa. Resolved and deduplicated to 7.1.2. Reaudit reported only the lodash.isequal deprecation from electron-updater, not a clean audit exit; retain monitoring. No wholesale upstream architecture changes.
- Fresh configurations default to zh-CN; existing saved language preferences remain unchanged. Version and signer comparison rules now have focused regression tests. Update installation additionally respects the existing quit-confirmation state, but this is not an exhaustive guard for all editor work.
- Hosted Windows CI now attempts silent NSIS install, renderer-ready startup with an isolated profile, uninstall, reinstall, and portable launch. This must succeed before a draft release is created. The smoke test checks default language and clean exit; it does not prove real Google Drive authorization retention or interactive installation UX.
- Local latest unpacked Windows build succeeded and bundled FFmpeg/FFprobe ran. On work-win, packaged launch aborted before renderer-ready: Chromium GPU process launch error 57, including when requested software rendering. Root cause not established. Do not disable sandbox protections to bypass this. Compare fresh hosted CI and interactive Windows launch; keep this as a release blocker until resolved. Existing development client and user profiles were not changed.
- Real Drive streaming/seek, public OAuth verification, signing credentials, signed update acceptance, and actual release approval remain pending.

## Hosted Windows acceptance and local startup follow-up

- CI run [47994005635](https://github.com/hctty27/cloudcut/actions/runs/47994005635) for commit 847780e completed successfully. The job log confirms first install, renderer readiness, zh-CN default, normal exit, uninstall/reinstall, and portable launch; release asset verification also passed. The unsigned test artifact is CloudCut-Windows-x64-test. The draft job was skipped as intended.
- work-win reports Windows 11 build 26300 with OrayIddDriver Device, GameViewer Virtual Display Adapter (15.6.5.199), and Intel UHD Graphics 770. Electron [#54552](https://github.com/electron/electron/issues/54552) reports GPU crashes on systems with virtual display adapters including this GameViewer driver; GitHub Desktop [#22306](https://github.com/desktop/desktop/issues/22306) reports similar symptoms on Windows build 26300. The observed CloudCut launch error 57 is not identical to those reports, so the cause is not confirmed. The inspected executable directory ACL had no obvious orphaned AppContainer entries at the inspected paths. Do not reset ACLs, remove display drivers, disable sandboxing, or change system policies on the user's machine to make a test pass.
- Next acceptance: run the verified packaged executable directly in the interactive Windows desktop using a new profile, offline, with normal sandbox settings. If it still fails, compare on a standard Windows desktop without virtual display adapters; retain work-win compatibility as an open issue. The hosted smoke test is passed, but does not prove compatibility on this machine or real cloud playback.
- P3 remaining manual acceptance: use an already-authorized account and a supported H.264 MP4, open cloud preview, play/pause, seek to middle and near end, close, and reopen another file. Do not upload or modify cloud files for this test. Record the outcome before merging PR #3, then retarget PR #4 to master and review its diff/CI. No tag, merge or public release yet.

## Portable resource lifetime regression (2026-12-08)

User's running portable build launched successfully but logged two subsequent single-instance exits. Its temporary resources directory retained app.asar while ffmpeg.exe and ffprobe.exe were absent. The affected DJI MP4 (HEVC Main 10) was successfully probed by both development and unpacked binaries. This strongly matches electron-builder issues #5382 and #7870: shared portable unpack directory can be cleaned by a second launcher. Set portable.unpackDirName=false for independent launch directories. Extend hosted CI to open the same portable executable twice and test media binaries in the first instance after the duplicate exits, including synthetic video generation and probing. New package CI and interactive re-test remain pending. The HTML video preview error is separate and HEVC browser playback compatibility is not yet established. No user files, drivers or settings were changed.

### Follow-up: P3 acceptance and portable option discrepancy

User confirmed preview and editing work after restarting the client. P3 PR #3 merged into master at b4c9d2b; P6 PR #4 retargeted to master. CI run 48001630671 on 30c2ccb passed installed and reinstalled media-tool checks, but duplicate portable launch still removed ffmpeg.exe. Inspection of pinned app-builder-lib 26.16.1 NsisTarget.js shows `if (typeof unpackDirName === "string" || !unpackDirName)` sets UNPACK_DIR_NAME; the NSIS template uses per-launch PLUGINSDIR only when that define is absent. Therefore set unpackDirName=true for this pinned version, despite the documentation describing false. Reassess on dependency upgrades and require the actual duplicate-launch regression test to pass. P6 remains unmerged pending new CI. No public release.

## v1.0.0 candidate preparation

P6 PR #4 merged into master at a517227 after Windows packaging run 48002625796 and Windows/Linux Test run 48002626078 succeeded for 8ca75cf. The duplicate portable launch regression is covered by the latest successful package smoke test. Prepare package version 1.0.0 in a separate PR; this is not a tag or public release. Interactive final candidate acceptance, signing/update validation, OAuth public distribution compliance and corresponding-source obligations remain open. Do not bypass them or claim they passed. Existing users may encounter unsigned installer warnings. The release remains Windows x64 first; P4/P5 and full renderer isolation are deferred.

## Release tag namespace

CloudCut v1.0.0 uses `cloudcut-v1.0.0` while package semver remains `1.0.0`. Preserve inherited LosslessCut tags. The draft workflow validates the namespaced tag and exact master SHA; startup checks reject upstream tags, links use the namespace, and the pinned updater uses `tagNamePrefix`. Signed end-to-end update acceptance remains pending. The first release notes are curated; when no CloudCut release tag exists, the changelog script requires an explicit starting ref.
