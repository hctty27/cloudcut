# P3 local processing

## Initial slice

- Open a downloadable Google Drive video from the cloud browser. The main process fetches fresh metadata, streams the original bytes into a unique cache directory, validates size and MD5 when supplied, and passes the completed path to the existing editor.
- Only folders and video MIME types are shown by default; all files can be shown by toggling the filter. New cloud controls have Simplified Chinese translations.
- Cache root is `cloudcut-media-cache` beside the application config. A 10 GiB admission budget and 1 GiB free-space reserve apply to downloads; one download per process is allowed. No successful files or exports are automatically removed. Failed transfers remove their own temporary directory. Close the media before manually freeing cache space; copy any desired exports outside the cache first.
- This initial slice downloads the whole file. Range streaming preview, live transfer progress/cancellation, cache reuse and managed eviction are not implemented yet. Native editing reuses upstream LosslessCut; a real media open/export acceptance test is required.
- Existing Google Drive read-only authorization remains unchanged. Upload requires a separately designed write-consent flow, output destination validation, resumable upload, and recovery/idempotency tests. No upload occurs in this slice.
- No server changes or deployment.
