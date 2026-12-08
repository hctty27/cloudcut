# P3 local processing

- Open a downloadable Google Drive video from the cloud browser. The main process fetches fresh metadata, streams the original bytes into a unique cache directory, validates size and MD5 when supplied, and passes the completed path to the existing editor.
- Only folders and video MIME types are shown by default; all files can be shown by toggling the filter. Cloud controls have Simplified Chinese translations.
- The preview button uses Electron's private streaming protocol and a random capability URL. Only a single active preview is allowed; closing it revokes the URL and aborts active streams. Requests forward one byte range to Drive, accept 206/416 responses, and never send the OAuth token to the renderer. Native Chromium codec support determines playback compatibility. Actual Windows player/seek acceptance remains pending.
- Cache root is `cloudcut-media-cache` beside the application config. A 10 GiB admission budget and 1 GiB free-space reserve apply to downloads; one download per process is allowed. No successful files or exports are automatically removed. Failed transfers remove their own temporary directory. Close media before manually freeing cache space; copy desired exports outside the cache first.
- Editing downloads the whole original file. Live transfer progress/cancellation, cache reuse and managed eviction are not implemented yet. Native editing reuses upstream LosslessCut; a real media open/export acceptance test is required.
- Existing Google Drive read-only authorization remains unchanged. Upload requires separate write consent, output destination validation, resumable upload, and recovery/idempotency tests. No upload occurs in this slice.
- No server changes or deployment.
