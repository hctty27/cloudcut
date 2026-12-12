// eslint-disable-next-line import-js/no-extraneous-dependencies
import { app, dialog, safeStorage, shell } from 'electron';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { createServer } from 'node:http';
import { lstat, mkdir, readFile, realpath, rename, unlink, writeFile } from 'node:fs/promises';
import { basename, dirname, extname, join } from 'node:path';
import { z } from 'zod';
import { t } from 'i18next';

import * as configStore from '../configStore.js';
import cacheMedia, { getCacheCandidateIds, isUserDownloadCancellation } from './mediaCache.js';
import uploadDriveFile from './driveUpload.js';
import { readUploadLedger, saveUploadLedger } from './pendingUpload.js';
import { completeUpload } from './uploadLedger.js';
import type { UploadLedger } from './uploadLedger.js';
import { getCloudCacheRoot, getManagedCloudExportDirectory } from './mediaLocations.js';
import MediaPreview from './mediaPreview.js';
import { fetchDriveThumbnail, resolveDriveThumbnail } from './thumbnail.js';
import ThumbnailCache from './thumbnailCache.js';
import { throwIfDisabledNetworking } from '../networking.js';
import {
  GOOGLE_DRIVE_READONLY_SCOPE,
  GOOGLE_DRIVE_FILE_SCOPE,
  hasGoogleDriveWriteScope,
  isDriveRegularFile,
  getCloudPreviewKind,
  buildGoogleDriveFilesQuery,
  googleDriveClientIdSchema,
  googleDriveClientSecretSchema,
  googleDriveListFilesInputSchema,
} from '../../common/cloud/googleDrive.js';
import type {
  GoogleDriveFile,
  GoogleDriveFilePage,
  GoogleDriveStatus,
  GoogleDriveUser,
  GoogleSharedDrive,
} from '../../common/cloud/googleDrive.js';

const tokenSetSchema = z.object({
  clientSecret: googleDriveClientSecretSchema,
  accessToken: z.string().min(1),
  refreshToken: z.string().min(1),
  expiresAt: z.number().int().positive(),
  scope: z.string().min(1),
});

type TokenSet = z.infer<typeof tokenSetSchema>;

const tokenResponseSchema = z.object({
  access_token: z.string().min(1),
  expires_in: z.number().int().positive(),
  refresh_token: z.string().optional(),
  scope: z.string().optional(),
  token_type: z.string().optional(),
  error: z.string().optional(),
  error_description: z.string().optional(),
}).loose();

const driveFileSchema = z.object({
  id: z.string(),
  name: z.string(),
  mimeType: z.string(),
  size: z.string().optional(),
  md5Checksum: z.string().optional(),
  modifiedTime: z.string().optional(),
  webViewLink: z.string().optional(),
  thumbnailLink: z.string().optional(),
  parents: z.array(z.string()).optional(),
  driveId: z.string().optional(),
  videoMediaMetadata: z.object({
    durationMillis: z.string().optional(),
    width: z.number().optional(),
    height: z.number().optional(),
  }).optional(),
}).loose();

const driveListResponseSchema = z.object({
  files: z.array(driveFileSchema).default([]),
  nextPageToken: z.string().optional(),
  incompleteSearch: z.boolean().default(false),
}).loose();

const sharedDrivesResponseSchema = z.object({
  drives: z.array(z.object({ id: z.string(), name: z.string() })).default([]),
  nextPageToken: z.string().optional(),
}).loose();

const aboutResponseSchema = z.object({
  user: z.object({
    displayName: z.string().optional(),
    emailAddress: z.string().optional(),
    permissionId: z.string().optional(),
    photoLink: z.string().optional(),
  }).optional(),
}).loose();

const TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token';
const REVOKE_ENDPOINT = 'https://oauth2.googleapis.com/revoke';
const DRIVE_API = 'https://www.googleapis.com/drive/v3';
const AUTH_ENDPOINT = 'https://accounts.google.com/o/oauth2/v2/auth';
const AUTH_TIMEOUT_MS = 5 * 60 * 1000;

function isMissingFileError(error: unknown) {
  return error instanceof Error && 'code' in error && error.code === 'ENOENT';
}

function safeGoogleError(payload: unknown) {
  if (payload && typeof payload === 'object') {
    const { error, error_description: errorDescription } = payload as Record<string, unknown>;
    if (typeof errorDescription === 'string') return errorDescription.slice(0, 240);
    if (error && typeof error === 'object' && 'message' in error && typeof error.message === 'string') {
      return error.message.slice(0, 240);
    }
    if (typeof error === 'string') return error.slice(0, 120);
  }
  return 'Google returned an unexpected response';
}

function constantTimeEquals(left: string, right: string) {
  const leftBytes = Buffer.from(left);
  const rightBytes = Buffer.from(right);
  return leftBytes.length === rightBytes.length && timingSafeEqual(leftBytes, rightBytes);
}

function callbackHtml(message: string) {
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>CloudCut</title></head><body style="font:16px system-ui;padding:3rem;max-width:36rem;margin:auto"><h2>CloudCut</h2><p>${message}</p><p>You can close this tab and return to CloudCut.</p></body></html>`;
}

export default class GoogleDriveService {
  private static getTokenFilePath() {
    return join(dirname(configStore.getConfigPath()), 'cloudcut-google-drive-token.bin');
  }

  private static getClientId() {
    const clientId = configStore.get('googleDriveClientId');
    if (!clientId) throw new Error('Set a Google OAuth Desktop client ID before connecting Google Drive.');
    return googleDriveClientIdSchema.parse(clientId);
  }

  private static async thumbnailAuthorization() {
    throwIfDisabledNetworking();
    const tokens = await this.readTokenVault();
    if (!tokens) throw new Error('Connect Google Drive before browsing files.');
    const scope = createHash('sha256').update(JSON.stringify([this.getClientId(), tokens.refreshToken])).digest('hex');
    return { scope, accessToken: await this.getAccessToken(tokens) };
  }

  private static async ensureSecureStorage() {
    if (!(await safeStorage.isAsyncEncryptionAvailable()) || (process.platform === 'linux' && safeStorage.getSelectedStorageBackend() === 'basic_text')) {
      throw new Error('Secure token storage is unavailable on this device. CloudCut will not store Google credentials in plain text.');
    }
  }

  private connectionPromise: Promise<GoogleDriveStatus> | undefined;

  private downloadController: AbortController | undefined;

  private downloadProgress = { received: 0, total: 0, startedAt: 0 };

  private readonly preview = new MediaPreview();

  private readonly thumbnailCache = new ThumbnailCache();

  private readonly thumbnailHints = new Map<string, { link?: string | undefined, version: string }>();

  private uploadController: AbortController | undefined;

  private uploadProgress = { uploaded: 0, total: 0 };

  private exportUpload = false;

  private async runUploadQueue(ledger: UploadLedger, controller: AbortController) {
    const request = async (url: string, init: RequestInit) => {
      throwIfDisabledNetworking();
      const token = await this.requireAccessToken();
      const headers = new Headers(init.headers);
      headers.set('Authorization', `Bearer ${token}`);
      return fetch(url, { ...init, headers });
    };
    let current = ledger;
    const checkpoint = async (update: { size: number, mtimeMs: number, md5: string, session?: string }) => {
      const [first] = current.pending;
      if (!first) throw new Error('Missing upload checkpoint target.');
      Object.assign(first, update);
      await saveUploadLedger(current);
    };
    const results = [];
    for (;;) {
      const [job] = current.pending;
      if (!job) break;
      controller.signal.throwIfAborted();
      const info = await lstat(job.path);
      if (!info.isFile() || info.isSymbolicLink()) throw new Error('The local upload file changed.');
      const result = await uploadDriveFile({
        ...job,
        parentId: job.parentId === 'root' ? undefined : job.parentId,
        resume: job,
        onPrepared: checkpoint,
        onSession: checkpoint,
        reconcileExpired: async () => GoogleDriveService.driveRequest(`/files/${job.fileId}?fields=id,name,size,md5Checksum`, await this.requireAccessToken()),
        request,
        signal: controller.signal,
        onProgress: (uploaded, total) => { this.uploadProgress = { uploaded, total }; },
      });
      current = completeUpload(current, job.fileId, Date.now());
      await saveUploadLedger(current);
      results.push(result);
    }
    return results;
  }

  private async uploadVideos(paths: string[], parentId: string, exportFollowup = false) {
    if (this.uploadController || this.downloadController || this.connectionPromise) throw new Error('Finish the active cloud operation first.');
    if (configStore.get('allowMultipleInstances')) throw new Error('Disable multiple instances to use durable cloud uploads.');
    const controller = new AbortController();
    this.uploadController = controller;
    this.exportUpload = exportFollowup;
    this.uploadProgress = { uploaded: 0, total: 0 };
    try {
      throwIfDisabledNetworking();
      const ledger = await readUploadLedger();
      if (ledger.pending.length > 0) throw new Error('Resume or discard the pending upload first.');
      const tokens = await GoogleDriveService.readTokenVault();
      if (!tokens || !hasGoogleDriveWriteScope(tokens.scope)) throw new Error('Enable Google Drive upload permission first.');
      const mimeTypes: Record<string, string> = { '.mp4': 'video/mp4', '.mov': 'video/quicktime', '.mkv': 'video/x-matroska', '.webm': 'video/webm', '.avi': 'video/x-msvideo', '.m4v': 'video/x-m4v', '.ts': 'video/mp2t', '.m2ts': 'video/mp2t' };
      const files = paths.map((path) => {
        const name = basename(path);
        const mimeType = mimeTypes[extname(name).toLowerCase()];
        if (!mimeType) throw new Error('Choose a supported video file.');
        return { path, name, mimeType };
      });
      const accessToken = await this.requireAccessToken();
      const account = await GoogleDriveService.getAbout(accessToken);
      const accountId = account?.permissionId;
      if (!accountId) throw new Error('Could not verify the Google Drive account.');
      const clientId = GoogleDriveService.getClientId();
      let folderName = t('My Drive (root)');
      if (parentId !== 'root') {
        const folder = z.object({ name: z.string(), mimeType: z.string(), isAppAuthorized: z.boolean().optional(), driveId: z.string().optional(), capabilities: z.object({ canAddChildren: z.boolean() }) }).parse(await GoogleDriveService.driveRequest(`/files/${parentId}?fields=name,mimeType,isAppAuthorized,driveId,capabilities(canAddChildren)&supportsAllDrives=true`, accessToken));
        if (folder.mimeType !== 'application/vnd.google-apps.folder' || !folder.isAppAuthorized || !folder.capabilities.canAddChildren || folder.driveId) throw new Error('This folder is not authorized for upload. Choose My Drive root or an app-authorized folder.');
        folderName = folder.name;
      }
      const confirmed = await dialog.showMessageBox({ type: 'question', buttons: [t('Upload'), t('Cancel')], defaultId: 1, cancelId: 1, message: files.map((file) => file.name).join('\n'), detail: t('Account: {{account}}\nDestination: {{folder}}\nCreates new files only. Local exports remain unchanged.', { account: account?.emailAddress ?? account?.displayName ?? 'Google Drive', folder: folderName, interpolation: { escapeValue: false } }) });
      if (confirmed.response !== 0) return undefined;
      const generated = z.object({ ids: z.array(z.string()).length(files.length) }).parse(await GoogleDriveService.driveRequest(`/files/generateIds?count=${files.length}&space=drive`, accessToken));
      const pending = await Promise.all(files.map(async (file, index) => {
        const fileId = generated.ids[index];
        if (!fileId) throw new Error('Google Drive did not allocate a file ID.');
        const info = await lstat(file.path);
        if (!info.isFile() || info.isSymbolicLink() || !Number.isSafeInteger(info.size) || info.size <= 0) throw new Error('Invalid upload file.');
        return { ...file, fileId, accountId, clientId, parentId, size: info.size, mtimeMs: info.mtimeMs };
      }));
      controller.signal.throwIfAborted();
      const next = { ...ledger, pending };
      await saveUploadLedger(next);
      return await this.runUploadQueue(next, controller);
    } finally {
      this.exportUpload = false;
      this.uploadController = undefined;
    }
  }

  // eslint-disable-next-line eslint/class-methods-use-this -- Public instance API for upload recovery.
  async getPendingUpload() {
    const ledger = await readUploadLedger();
    const [pending] = ledger.pending;
    return { pending: pending && { name: pending.name, size: pending.size, parentId: pending.parentId }, count: ledger.pending.length, history: ledger.history.map(({ fileId, name, size, completedAt }) => ({ fileId, name, size, completedAt })) };
  }

  async resumePendingUpload() {
    if (this.uploadController || this.downloadController || this.connectionPromise) throw new Error('Finish the active cloud operation first.');
    if (configStore.get('allowMultipleInstances')) throw new Error('Disable multiple instances to resume uploads.');
    const controller = new AbortController();
    this.uploadController = controller;
    this.uploadProgress = { uploaded: 0, total: 0 };
    try {
      throwIfDisabledNetworking();
      const ledger = await readUploadLedger();
      const [pending] = ledger.pending;
      if (!pending) return undefined;
      const tokens = await GoogleDriveService.readTokenVault();
      if (!tokens || !hasGoogleDriveWriteScope(tokens.scope)) throw new Error('Enable Google Drive upload permission first.');
      const account = await GoogleDriveService.getAbout(await this.requireAccessToken());
      if (ledger.pending.some((job) => account?.permissionId !== job.accountId || GoogleDriveService.getClientId() !== job.clientId)) throw new Error('Reconnect the original Google Drive account and OAuth client to resume.');
      const confirmed = await dialog.showMessageBox({ type: 'question', buttons: [t('Resume upload'), t('Cancel')], defaultId: 1, cancelId: 1, message: ledger.pending.map((job) => job.name).join('\n'), detail: t('Continue the pending upload queue using the original local files and Google Drive account.') });
      if (confirmed.response !== 0) return undefined;
      const results = await this.runUploadQueue(ledger, controller);
      return results.at(-1);
    } finally {
      this.uploadController = undefined;
    }
  }

  async discardPendingUpload() {
    if (this.uploadController || this.downloadController || this.connectionPromise) throw new Error('Finish the active cloud operation first.');
    if (configStore.get('allowMultipleInstances')) throw new Error('Disable multiple instances to discard uploads.');
    const controller = new AbortController();
    this.uploadController = controller;
    try {
      const ledger = await readUploadLedger();
      if (ledger.pending.length === 0) return;
      const confirmed = await dialog.showMessageBox({ type: 'warning', buttons: [t('Forget pending upload queue'), t('Cancel')], defaultId: 1, cancelId: 1, message: t('Forget the pending upload queue?'), detail: t('This only removes local recovery records for all remaining files. Any completed cloud files remain. Check Drive before uploading the same files again.') });
      if (confirmed.response === 0) await saveUploadLedger({ ...ledger, pending: [] });
    } finally {
      this.uploadController = undefined;
    }
  }

  async setClientId(value: unknown) {
    if (this.connectionPromise || this.uploadController) throw new Error('Finish the active cloud operation first.');
    const clientId = googleDriveClientIdSchema.parse(value);
    const current = configStore.get('googleDriveClientId');
    if (current !== clientId) {
      await (current ? this.disconnect() : GoogleDriveService.clearTokenVault());
    }
    configStore.set('googleDriveClientId', clientId);
    return { configured: true };
  }

  // Check only the encrypted local vault: no token refresh or Drive API request.
  // eslint-disable-next-line eslint/class-methods-use-this -- Public instance API for the connection lifecycle.
  async hasLocalConnection() {
    return Boolean(configStore.get('googleDriveClientId') && await GoogleDriveService.readTokenVault());
  }

  // eslint-disable-next-line eslint/class-methods-use-this -- Public instance API for the connection lifecycle.
  async getStatus(): Promise<GoogleDriveStatus> {
    const clientId = configStore.get('googleDriveClientId');
    const configured = Boolean(clientId);
    const tokens = await GoogleDriveService.readTokenVault();
    if (!tokens) return { configured, ...(clientId && { clientId }), connected: false };

    const accessToken = await GoogleDriveService.getAccessToken(tokens);
    const user = await GoogleDriveService.getAbout(accessToken);
    return { configured, ...(clientId && { clientId }), connected: true, canUpload: hasGoogleDriveWriteScope(tokens.scope), ...(user && { user }) };
  }

  connect(value: unknown): Promise<GoogleDriveStatus> {
    if (this.uploadController || this.downloadController) throw new Error('Finish the active cloud operation first.');
    if (this.connectionPromise) return this.connectionPromise;
    const clientSecret = googleDriveClientSecretSchema.parse(value);
    this.connectionPromise = this.startOAuthFlow(clientSecret)
      .then(async () => this.getStatus())
      .finally(() => { this.connectionPromise = undefined; });
    return this.connectionPromise;
  }

  async enableUpload(): Promise<GoogleDriveStatus> {
    if (this.connectionPromise || this.downloadController || this.uploadController) throw new Error('Finish the active cloud operation first.');
    const tokens = await GoogleDriveService.readTokenVault();
    if (!tokens) throw new Error('Connect Google Drive first.');
    if (hasGoogleDriveWriteScope(tokens.scope)) return this.getStatus();
    this.connectionPromise = this.startOAuthFlow(tokens.clientSecret, true)
      .then(async () => this.getStatus())
      .finally(() => { this.connectionPromise = undefined; });
    return this.connectionPromise;
  }

  async disconnect() {
    if (this.uploadController) throw new Error('Cancel the active upload before disconnecting.');
    this.preview.close();
    if (this.downloadController) throw new Error('Cancel the active download before disconnecting.');
    if (this.connectionPromise) throw new Error('Wait for Google Drive authorization to finish before disconnecting.');
    let tokens: TokenSet | undefined;
    try {
      tokens = await GoogleDriveService.readTokenVault();
    } catch {
      await GoogleDriveService.clearTokenVault();
    }
    if (tokens) {
      try {
        throwIfDisabledNetworking();
        await fetch(REVOKE_ENDPOINT, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({ token: tokens.refreshToken }),
          signal: AbortSignal.timeout(5000),
        });
      } catch {
        // Local credentials are still removed if Google is unreachable.
      }
    }
    await GoogleDriveService.clearTokenVault();
    this.thumbnailHints.clear();
    this.thumbnailCache.clearMemory();
    const clientId = configStore.get('googleDriveClientId');
    return { configured: Boolean(clientId), ...(clientId && { clientId }), connected: false };
  }

  getUploadProgress() {
    return { ...this.uploadProgress, active: Boolean(this.uploadController) };
  }

  getExportUploadProgress() {
    return { ...this.uploadProgress, active: this.exportUpload };
  }

  cancelExportUpload() {
    if (this.exportUpload) this.cancelUpload();
  }

  cancelUpload() {
    this.uploadController?.abort();
  }

  async chooseAndUploadVideo(value: unknown) {
    const parentId = z.string().regex(/^[a-zA-Z0-9_-]{1,1024}$/).parse(value);
    const selected = await dialog.showOpenDialog({ properties: ['openFile'], filters: [{ name: 'Video', extensions: ['mp4', 'mov', 'mkv', 'webm', 'avi', 'm4v', 'ts', 'm2ts'] }] });
    const [path] = selected.filePaths;
    if (selected.canceled || !path) return undefined;
    return (await this.uploadVideos([path], parentId))?.[0];
  }

  async offerExportUpload(value: unknown) {
    if (!configStore.get('cloudOfferExportUpload')) return;
    const { sourcePath, paths } = z.object({ sourcePath: z.string(), paths: z.array(z.string()).min(1).max(100) }).strict().parse(value);
    const exportDirectory = getManagedCloudExportDirectory(sourcePath);
    if (!exportDirectory) return;
    const canonicalDirectory = await realpath(exportDirectory);
    if (canonicalDirectory !== exportDirectory) throw new Error('Unexpected cloud export directory.');
    for (const path of paths) {
      const info = await lstat(path);
      if (!info.isFile() || info.isSymbolicLink() || dirname(await realpath(path)) !== canonicalDirectory) throw new Error('Only managed cloud exports can be offered for upload.');
    }
    await this.uploadVideos(paths, configStore.get('cloudExportParentId'), true);
  }

  async getThumbnail(value: unknown) {
    const id = z.string().regex(/^[a-zA-Z0-9_-]{1,1024}$/).parse(value);
    const { scope, accessToken } = await GoogleDriveService.thumbnailAuthorization();
    const hintKey = `${scope}:${id}`;
    const hint = this.thumbnailHints.get(hintKey);
    const cacheRoot = join(app.getPath('userData'), 'CloudThumbnails');
    let version = hint?.version;
    const cacheKey = () => createHash('sha256').update(JSON.stringify([scope, id, version])).digest('hex');
    if (version) {
      const cached = await this.thumbnailCache.get(cacheRoot, cacheKey(), async (bytes) => (await safeStorage.decryptStringAsync(bytes)).result);
      if (cached) return cached;
    }
    const data = await resolveDriveThumbnail(hint?.link, async (link) => fetchDriveThumbnail(link, accessToken), async () => {
      const metadata = z.object({ mimeType: z.string(), thumbnailLink: z.string().optional(), modifiedTime: z.string().optional(), md5Checksum: z.string().optional() }).parse(await GoogleDriveService.driveRequest(`/files/${id}?fields=mimeType,thumbnailLink,modifiedTime,md5Checksum&supportsAllDrives=true`, accessToken));
      if (metadata.mimeType.startsWith('application/vnd.google-apps.')) return undefined;
      version = metadata.md5Checksum || metadata.modifiedTime;
      this.thumbnailHints.set(hintKey, { link: metadata.thumbnailLink, version: version ?? '' });
      return metadata.thumbnailLink;
    });
    if (data && version) await this.thumbnailCache.put(cacheRoot, cacheKey(), data, async (text) => safeStorage.encryptStringAsync(text));
    return data;
  }

  async openPreview(value: unknown) {
    const id = z.string().regex(/^[a-zA-Z0-9_-]{1,1024}$/).parse(value);
    const accessToken = await this.requireAccessToken();
    const metadata = z.object({ mimeType: z.string(), capabilities: z.object({ canDownload: z.boolean() }) }).parse(await GoogleDriveService.driveRequest(`/files/${id}?fields=mimeType,capabilities(canDownload)&supportsAllDrives=true`, accessToken));
    if (!getCloudPreviewKind(metadata.mimeType) || !metadata.capabilities.canDownload) throw new Error('Only downloadable supported media can be previewed.');
    return this.preview.open(id, metadata.mimeType);
  }

  closePreview() {
    this.preview.close();
  }

  handlePreview(request: Request): Promise<Response> {
    return this.preview.handle(request, async (id, range, signal) => {
      const accessToken = await this.requireAccessToken();
      return fetch(`${DRIVE_API}/files/${id}?alt=media&supportsAllDrives=true`, {
        headers: { Authorization: `Bearer ${accessToken}`, Range: range },
        signal: AbortSignal.any([signal, AbortSignal.timeout(60 * 60 * 1000)]),
      });
    });
  }

  getDownloadProgress() {
    return { ...this.downloadProgress, elapsedMs: Math.max(0, Date.now() - this.downloadProgress.startedAt), active: Boolean(this.downloadController) };
  }

  cancelDownload() {
    this.downloadController?.abort();
  }

  async downloadVideo(value: unknown) {
    const id = z.string().regex(/^[a-zA-Z0-9_-]{1,1024}$/).parse(value);
    if (this.downloadController || this.uploadController || this.connectionPromise) throw new Error('Finish the active cloud operation first.');
    const controller = new AbortController();
    this.downloadController = controller;
    this.downloadProgress = { received: 0, total: 0, startedAt: Date.now() };
    try {
      const accessToken = await this.requireAccessToken();
      const path = `/files/${encodeURIComponent(id)}`;
      const params = new URLSearchParams({ fields: 'id,name,mimeType,size,md5Checksum,capabilities(canDownload)', supportsAllDrives: 'true' });
      const metadata = z.object({ name: z.string(), mimeType: z.string(), size: z.string(), md5Checksum: z.string().optional(), capabilities: z.object({ canDownload: z.boolean() }) }).parse(await GoogleDriveService.driveRequest(`${path}?${params.toString()}`, accessToken));
      if (!isDriveRegularFile(metadata) || !metadata.capabilities.canDownload) throw new Error('Only downloadable regular files can be opened.');
      const cachedPath = await cacheMedia({
        root: getCloudCacheRoot(),
        fileId: id,
        limitBytes: configStore.get('cloudCacheLimitGiB') * 1024 ** 3,
        name: metadata.name,
        size: Number(metadata.size),
        md5: metadata.md5Checksum,
        signal: controller.signal,
        onProgress: (received, total) => { this.downloadProgress = { ...this.downloadProgress, received, total }; },
        response: async () => fetch(`${DRIVE_API}${path}?alt=media&supportsAllDrives=true`, { headers: { Authorization: `Bearer ${accessToken}` }, signal: AbortSignal.any([controller.signal, AbortSignal.timeout(60 * 60 * 1000)]) }),
      });
      const exportDirectory = getManagedCloudExportDirectory(cachedPath);
      if (!exportDirectory) throw new Error('Invalid managed cloud source path.');
      await mkdir(exportDirectory, { recursive: true });
      controller.signal.throwIfAborted();
      return cachedPath;
    } catch (error) {
      if (isUserDownloadCancellation(error, controller.signal)) return undefined;
      throw error;
    } finally {
      this.downloadController = undefined;
    }
  }

  async listSharedDrives(): Promise<GoogleSharedDrive[]> {
    const accessToken = await this.requireAccessToken();
    const drives: GoogleSharedDrive[] = [];
    let pageToken: string | undefined;

    for (let page = 0; page < 20; page += 1) {
      const params = new URLSearchParams({
        pageSize: '100',
        fields: 'nextPageToken,drives(id,name)',
      });
      if (pageToken) params.set('pageToken', pageToken);
      const payload = await GoogleDriveService.driveRequest(`/drives?${params.toString()}`, accessToken);
      const parsed = sharedDrivesResponseSchema.parse(payload);
      drives.push(...parsed.drives);
      pageToken = parsed.nextPageToken;
      if (!pageToken) break;
    }

    return drives;
  }

  async listFiles(input: unknown): Promise<GoogleDriveFilePage> {
    const parsedInput = googleDriveListFilesInputSchema.parse(input);
    const { scope, accessToken } = await GoogleDriveService.thumbnailAuthorization();
    const params = new URLSearchParams({
      q: buildGoogleDriveFilesQuery(parsedInput.parentId, parsedInput.query),
      pageSize: '100',
      orderBy: 'name',
      spaces: 'drive',
      includeItemsFromAllDrives: 'true',
      supportsAllDrives: 'true',
      fields: 'nextPageToken,incompleteSearch,files(id,name,mimeType,size,md5Checksum,modifiedTime,webViewLink,thumbnailLink,parents,driveId,videoMediaMetadata(durationMillis,width,height))',
    });
    if (parsedInput.pageToken) params.set('pageToken', parsedInput.pageToken);
    if (parsedInput.driveId) {
      params.set('corpora', 'drive');
      params.set('driveId', parsedInput.driveId);
    } else {
      params.set('corpora', 'user');
    }

    const payload = await GoogleDriveService.driveRequest(`/files?${params.toString()}`, accessToken);
    const parsed = driveListResponseSchema.parse(payload);
    for (const file of parsed.files) {
      if (!isDriveRegularFile(file)) continue;
      this.thumbnailHints.set(`${scope}:${file.id}`, { link: file.thumbnailLink, version: file.md5Checksum || file.modifiedTime || '' });
    }
    const candidates = await getCacheCandidateIds(getCloudCacheRoot(), parsed.files);
    const files = parsed.files.map((file) => ({ ...file, cacheCandidate: candidates.has(file.id) })) as GoogleDriveFile[];
    return {
      files,
      ...(parsed.nextPageToken && { nextPageToken: parsed.nextPageToken }),
      incompleteSearch: parsed.incompleteSearch,
    };
  }

  // eslint-disable-next-line unicorn-js/consistent-class-member-order, eslint/class-methods-use-this -- Keep OAuth beside its instance connection lifecycle.
  private async startOAuthFlow(clientSecret: string, writeAccess = false) {
    throwIfDisabledNetworking();
    const clientId = GoogleDriveService.getClientId();
    await GoogleDriveService.ensureSecureStorage();

    const codeVerifier = randomBytes(32).toString('base64url');
    const codeChallenge = createHash('sha256').update(codeVerifier).digest('base64url');
    const state = randomBytes(32).toString('base64url');
    const server = createServer();

    let timeoutHandle: NodeJS.Timeout | undefined;
    let redirectUri = '';

    const callbackPromise = new Promise<TokenSet>((resolve, reject) => {
      let callbackHandled = false;
      server.on('request', (request, response) => {
        (async () => {
          const requestUrl = new URL(request.url ?? '/', redirectUri || 'http://127.0.0.1');
          if (requestUrl.pathname !== '/') {
            response.writeHead(404).end('Not found');
            return;
          }

          if (callbackHandled) {
            response.writeHead(410).end('OAuth callback already handled.');
            return;
          }
          const returnedState = requestUrl.searchParams.get('state') ?? '';
          if (!constantTimeEquals(returnedState, state)) {
            response.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' }).end('Invalid OAuth state.');
            return;
          }
          callbackHandled = true;

          const oauthError = requestUrl.searchParams.get('error');
          if (oauthError) {
            response.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
            response.end(callbackHtml('Google Drive authorization was cancelled or denied.'));
            reject(new Error(`Google authorization failed: ${oauthError}`));
            return;
          }

          const code = requestUrl.searchParams.get('code');
          if (!code) {
            response.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' }).end('Missing authorization code.');
            reject(new Error('Google did not return an authorization code.'));
            return;
          }

          try {
            const tokens = await GoogleDriveService.exchangeCode({ clientId, clientSecret, code, codeVerifier, redirectUri, writeAccess });
            response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
            response.end(callbackHtml('Google Drive is connected to CloudCut.'));
            resolve(tokens);
          } catch (error) {
            response.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
            response.end(callbackHtml('CloudCut could not complete authorization. Return to the app for details.'));
            reject(error instanceof Error ? error : new Error(String(error)));
          }
        })().catch((error: unknown) => reject(error instanceof Error ? error : new Error(String(error))));
      });
    });

    try {
      await new Promise<void>((resolve, reject) => {
        server.once('error', reject);
        server.listen(0, '127.0.0.1', resolve);
      });
      const address = server.address();
      if (!address || typeof address === 'string') throw new Error('Could not allocate a local OAuth callback port.');
      redirectUri = `http://127.0.0.1:${address.port}`;

      const authUrl = new URL(AUTH_ENDPOINT);
      authUrl.search = new URLSearchParams({
        client_id: clientId,
        redirect_uri: redirectUri,
        response_type: 'code',
        scope: writeAccess ? `${GOOGLE_DRIVE_READONLY_SCOPE} ${GOOGLE_DRIVE_FILE_SCOPE}` : GOOGLE_DRIVE_READONLY_SCOPE,
        access_type: 'offline',
        prompt: 'consent',
        code_challenge: codeChallenge,
        code_challenge_method: 'S256',
        state,
      }).toString();

      await shell.openExternal(authUrl.href);
      const timeoutPromise = new Promise<never>((_resolve, reject) => {
        timeoutHandle = setTimeout(() => reject(new Error('Google Drive authorization timed out after 5 minutes.')), AUTH_TIMEOUT_MS);
      });
      await Promise.race([callbackPromise, timeoutPromise]);
    } finally {
      if (timeoutHandle) clearTimeout(timeoutHandle);
      if (server.listening) {
        await new Promise<void>((resolve) => server.close(() => resolve()));
      }
    }
  }

  private static async exchangeCode({ clientId, clientSecret, code, codeVerifier, redirectUri, writeAccess }: {
    clientId: string,
    clientSecret: string,
    code: string,
    codeVerifier: string,
    redirectUri: string,
    writeAccess: boolean,
  }): Promise<TokenSet> {
    throwIfDisabledNetworking();
    const response = await fetch(TOKEN_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        code,
        code_verifier: codeVerifier,
        grant_type: 'authorization_code',
        redirect_uri: redirectUri,
      }),
      signal: AbortSignal.timeout(20_000),
    });
    const payload: unknown = await response.json().catch(() => undefined);
    if (!response.ok) throw new Error(`Google OAuth token exchange failed (${response.status}): ${safeGoogleError(payload)}`);

    const parsed = tokenResponseSchema.parse(payload);
    if (!parsed.refresh_token) throw new Error('Google did not return a refresh token. Disconnect CloudCut from your Google Account and try again.');
    const grantedScopes = (parsed.scope ?? '').split(' ');
    if (!grantedScopes.includes(GOOGLE_DRIVE_READONLY_SCOPE)) {
      throw new Error('Google Drive read-only permission was not granted.');
    }

    if (writeAccess && !grantedScopes.includes(GOOGLE_DRIVE_FILE_SCOPE)) throw new Error('Google Drive upload permission was not granted.');
    const tokens = tokenSetSchema.parse({
      clientSecret,
      accessToken: parsed.access_token,
      refreshToken: parsed.refresh_token,
      expiresAt: Date.now() + parsed.expires_in * 1000,
      scope: parsed.scope,
    });
    await this.writeTokenVault(tokens);
    return tokens;
  }

  private static async readTokenVault(): Promise<TokenSet | undefined> {
    let encrypted: Buffer;
    try {
      encrypted = await readFile(this.getTokenFilePath());
    } catch (error) {
      if (isMissingFileError(error)) return undefined;
      throw new Error('CloudCut could not read its encrypted Google Drive credentials. Reconnect Google Drive to continue.', { cause: error });
    }
    await this.ensureSecureStorage();
    try {
      const decrypted = await safeStorage.decryptStringAsync(encrypted);
      const tokens = tokenSetSchema.parse(JSON.parse(decrypted.result) as unknown);
      if (decrypted.shouldReEncrypt) await this.writeTokenVault(tokens);
      return tokens;
    } catch (error) {
      throw new Error('CloudCut could not read its encrypted Google Drive credentials. Reconnect Google Drive to continue.', { cause: error });
    }
  }

  private static async writeTokenVault(tokens: TokenSet) {
    await this.ensureSecureStorage();
    const path = this.getTokenFilePath();
    const directory = dirname(path);
    const temporaryPath = `${path}.tmp-${randomBytes(8).toString('hex')}`;
    await mkdir(directory, { recursive: true });
    const encrypted = await safeStorage.encryptStringAsync(JSON.stringify(tokenSetSchema.parse(tokens)));
    try {
      await writeFile(temporaryPath, encrypted, { mode: 0o600 });
      await rename(temporaryPath, path);
    } catch (error) {
      await unlink(temporaryPath).catch(() => undefined);
      throw error;
    }
  }

  private static async clearTokenVault() {
    await unlink(this.getTokenFilePath()).catch((error: unknown) => {
      if (!isMissingFileError(error)) throw error;
    });
  }

  // eslint-disable-next-line eslint/class-methods-use-this -- Shared guard for instance file operations.
  private async requireAccessToken() {
    throwIfDisabledNetworking();
    const tokens = await GoogleDriveService.readTokenVault();
    if (!tokens) throw new Error('Connect Google Drive before browsing files.');
    return GoogleDriveService.getAccessToken(tokens);
  }

  private static async getAccessToken(tokens: TokenSet) {
    if (tokens.expiresAt > Date.now() + 60_000) return tokens.accessToken;

    const clientId = this.getClientId();
    throwIfDisabledNetworking();
    const response = await fetch(TOKEN_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: tokens.clientSecret,
        refresh_token: tokens.refreshToken,
        grant_type: 'refresh_token',
      }),
      signal: AbortSignal.timeout(20_000),
    });
    const payload: unknown = await response.json().catch(() => undefined);
    if (!response.ok) {
      if (payload && typeof payload === 'object' && 'error' in payload && payload.error === 'invalid_grant') {
        await this.clearTokenVault();
        throw new Error('Google Drive authorization expired or was revoked. Connect Google Drive again.');
      }
      throw new Error(`Google access token refresh failed (${response.status}): ${safeGoogleError(payload)}`);
    }

    const parsed = tokenResponseSchema.parse(payload);
    const refreshedTokens = tokenSetSchema.parse({
      clientSecret: tokens.clientSecret,
      accessToken: parsed.access_token,
      refreshToken: parsed.refresh_token ?? tokens.refreshToken,
      expiresAt: Date.now() + parsed.expires_in * 1000,
      scope: parsed.scope ?? tokens.scope,
    });
    await this.writeTokenVault(refreshedTokens);
    return refreshedTokens.accessToken;
  }

  private static async getAbout(accessToken: string): Promise<GoogleDriveUser | undefined> {
    const params = new URLSearchParams({ fields: 'user(displayName,emailAddress,photoLink,permissionId)' });
    const payload = await this.driveRequest(`/about?${params.toString()}`, accessToken);
    const { user } = aboutResponseSchema.parse(payload);
    if (!user) return undefined;
    return {
      ...(user.displayName != null && { displayName: user.displayName }),
      ...(user.emailAddress != null && { emailAddress: user.emailAddress }),
      ...(user.permissionId != null && { permissionId: user.permissionId }),
      ...(user.photoLink != null && { photoLink: user.photoLink }),
    };
  }

  private static async driveRequest(path: string, accessToken: string) {
    throwIfDisabledNetworking();
    const response = await fetch(`${DRIVE_API}${path}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(30_000),
    });
    const payload: unknown = await response.json().catch(() => undefined);
    if (!response.ok) throw new Error(`Google Drive API error (${response.status}): ${safeGoogleError(payload)}`);
    return payload;
  }
}
