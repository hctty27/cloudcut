import { useCallback, useEffect, useState } from 'react';
import type { SyntheticEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { FaFile, FaFolder, FaVideo } from 'react-icons/fa';

import type {
  GoogleDriveFile,
  GoogleDriveStatus,
  GoogleSharedDrive,
} from '../../../common/cloud/googleDrive.js';
import Button, { DialogButton } from '../components/Button';
import * as Dialog from '../components/Dialog';
import mainApi from '../mainApi.js';
import { collectCloudFolderVideos } from '../../../common/cloud/folderVideos.js';

interface Breadcrumb {
  id: string;
  name: string;
}

function getErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

function formatSize(value: string | undefined) {
  if (!value) return undefined;
  const bytes = Number(value);
  if (!Number.isFinite(bytes)) return undefined;
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 ** 3) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
}

function formatDuration(value: string | undefined) {
  if (!value) return undefined;
  const milliseconds = Number(value);
  if (!Number.isFinite(milliseconds) || milliseconds < 0) return undefined;
  const seconds = Math.floor(milliseconds / 1000);
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainingSeconds = seconds % 60;
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, '0')}:${String(remainingSeconds).padStart(2, '0')}`
    : `${minutes}:${String(remainingSeconds).padStart(2, '0')}`;
}

function GoogleDriveBrowser({ mode, open, onOpenChange, onOpenCloudFile, onOpenCloudFolder }: {
  mode: 'settings' | 'file' | 'folder';
  onOpenCloudFolder: (folder: { name: string, files: GoogleDriveFile[] }) => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onOpenCloudFile: (path: string) => Promise<void>;
}) {
  const { t } = useTranslation();
  const settingsMode = mode === 'settings';
  const folderMode = mode === 'folder';
  const [status, setStatus] = useState<GoogleDriveStatus>();
  const [clientId, setClientId] = useState('');
  const [clientSecret, setClientSecret] = useState('');
  const [drives, setDrives] = useState<GoogleSharedDrive[]>([]);
  const [selectedDriveId, setSelectedDriveId] = useState('');
  const [breadcrumbs, setBreadcrumbs] = useState<Breadcrumb[]>([{ id: 'root', name: 'My Drive' }]);
  const [currentFolderId, setCurrentFolderId] = useState('root');
  const [query, setQuery] = useState('');
  const [files, setFiles] = useState<GoogleDriveFile[]>([]);
  const [nextPageToken, setNextPageToken] = useState<string>();
  const [focusedFile, setSelectedFile] = useState<GoogleDriveFile>();
  const [selectedVideos, setSelectedVideos] = useState<GoogleDriveFile[]>([]);
  const selectedFile = selectedVideos.length === 1 ? selectedVideos[0] : (focusedFile && !focusedFile.mimeType.startsWith('video/') ? focusedFile : undefined);
  const [includeSubfolders, setIncludeSubfolders] = useState(false);
  const [loading, setLoading] = useState(false);
  const [openingFolder, setOpeningFolder] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [pendingUpload, setPendingUpload] = useState<Awaited<ReturnType<typeof mainApi.getPendingGoogleDriveUpload>>>();
  const [offerExportUpload, setOfferExportUpload] = useState(false);
  const [exportParentId, setExportParentId] = useState('root');
  const [uploadProgress, setUploadProgress] = useState({ uploaded: 0, total: 0, active: false });
  const [uploadNotice, setUploadNotice] = useState<string>();
  const [downloadProgress, setDownloadProgress] = useState({ received: 0, total: 0, startedAt: 0, elapsedMs: 0, active: false });
  const [cancelling, setCancelling] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string>();
  const [previewLoading, setPreviewLoading] = useState(false);
  const [videosOnly, setVideosOnly] = useState(true);
  const [error, setError] = useState<string>();
  const [cacheSettings, setCacheSettings] = useState<Awaited<ReturnType<typeof mainApi.getCloudCacheSettings>>>();
  const [cacheBusy, setCacheBusy] = useState(false);

  const openCacheSettings = useCallback(async () => {
    setCacheBusy(true);
    try {
      setCacheSettings(await mainApi.getCloudCacheSettings());
    } catch (cacheError) {
      setError(getErrorMessage(cacheError));
    } finally {
      setCacheBusy(false);
    }
  }, []);

  const saveCacheSettings = useCallback(async () => {
    if (!cacheSettings) return;
    setCacheBusy(true);
    try {
      const { limitGiB, autoTrim, clearOnLaunch } = cacheSettings;
      await mainApi.setCloudCacheSettings({ limitGiB, autoTrim, clearOnLaunch });
      setCacheSettings(undefined);
    } catch (cacheError) {
      setError(getErrorMessage(cacheError));
    } finally {
      setCacheBusy(false);
    }
  }, [cacheSettings]);

  const stopPreview = useCallback(() => {
    setPreviewUrl(undefined);
    mainApi.closeGoogleDrivePreview().catch(() => undefined);
  }, []);

  const loadFiles = useCallback(async (
    parentId: string,
    driveId: string | undefined,
    searchQuery: string,
    pageToken: string | undefined,
    append: boolean,
  ) => {
    stopPreview();
    setLoading(true);
    setError(undefined);
    try {
      const page = await mainApi.listGoogleDriveFiles({
        parentId,
        ...(driveId && { driveId }),
        ...(searchQuery && { query: searchQuery }),
        ...(pageToken && { pageToken }),
      });
      setFiles((previous) => (append ? [...previous, ...page.files] : page.files));
      setNextPageToken(page.nextPageToken);
      setCurrentFolderId(parentId);
      if (!append) {
        setSelectedFile(undefined);
        setSelectedVideos([]);
      }
    } catch (loadError) {
      setError(getErrorMessage(loadError));
      throw loadError;
    } finally {
      setLoading(false);
    }
  }, [stopPreview]);

  const refreshStatus = useCallback(async () => {
    try {
      const nextStatus = await mainApi.getGoogleDriveStatus();
      setOfferExportUpload(await mainApi.getCloudOfferExportUpload());
      setExportParentId(await mainApi.getCloudExportParentId());
      setPendingUpload(await mainApi.getPendingGoogleDriveUpload());
      setError(undefined);
      setStatus(nextStatus);
      setClientId(nextStatus.clientId ?? '');
      if (nextStatus.connected) {
        setSelectedDriveId('');
        setBreadcrumbs([{ id: 'root', name: 'My Drive' }]);
        setQuery('');
        const sharedDrives = await mainApi.listGoogleSharedDrives();
        setDrives(sharedDrives);
        await loadFiles('root', undefined, '', undefined, false);
      }
    } catch (refreshError) {
      setError(getErrorMessage(refreshError));
    } finally {
      setLoading(false);
    }
  }, [loadFiles]);

  useEffect(() => {
    if (open) {
      // The first state update happens only after the asynchronous main-process status request.
      // eslint-disable-next-line react/set-state-in-effect
      refreshStatus().catch(() => undefined);
    }
  }, [open, refreshStatus]);

  const connect = useCallback(async () => {
    setConnecting(true);
    setError(undefined);
    try {
      await mainApi.setGoogleDriveClientId(clientId);
      const nextStatus = await mainApi.connectGoogleDrive(clientSecret);
      setClientSecret('');
      setStatus(nextStatus);
      setClientId(nextStatus.clientId ?? clientId);
      const sharedDrives = await mainApi.listGoogleSharedDrives();
      setDrives(sharedDrives);
      setSelectedDriveId('');
      setBreadcrumbs([{ id: 'root', name: 'My Drive' }]);
      await loadFiles('root', undefined, '', undefined, false);
    } catch (connectError) {
      setError(getErrorMessage(connectError));
    } finally {
      setConnecting(false);
    }
  }, [clientId, clientSecret, loadFiles]);

  const enableUpload = useCallback(async () => {
    setConnecting(true);
    setError(undefined);
    stopPreview();
    try {
      setStatus(await mainApi.enableGoogleDriveUpload());
      await refreshStatus();
    } catch (authError) {
      setError(getErrorMessage(authError));
    } finally {
      setConnecting(false);
    }
  }, [refreshStatus, stopPreview]);

  const uploadVideo = useCallback(async () => {
    setUploading(true);
    setUploadNotice(undefined);
    setUploadProgress({ uploaded: 0, total: 0, active: false });
    setError(undefined);
    stopPreview();
    try {
      const result = await mainApi.chooseAndUploadGoogleDriveVideo(currentFolderId);
      if (result) setUploadNotice(result.name);
    } catch (uploadError) {
      setError(getErrorMessage(uploadError));
    } finally {
      setUploading(false);
      mainApi.getPendingGoogleDriveUpload().then(setPendingUpload).catch(() => undefined);
    }
  }, [currentFolderId, stopPreview]);

  const recoverUpload = useCallback(async (discard: boolean) => {
    setUploading(true);
    setError(undefined);
    setUploadNotice(undefined);
    setUploadProgress({ uploaded: 0, total: 0, active: false });
    stopPreview();
    try {
      if (discard) await mainApi.discardPendingGoogleDriveUpload();
      else {
        const result = await mainApi.resumePendingGoogleDriveUpload();
        if (result) setUploadNotice(result.name);
      }
    } catch (recoveryError) {
      setError(getErrorMessage(recoveryError));
    } finally {
      setUploading(false);
      mainApi.getPendingGoogleDriveUpload().then(setPendingUpload).catch(() => undefined);
    }
  }, [stopPreview]);

  useEffect(() => {
    if (!uploading) return undefined;
    let disposed = false;
    const timer = window.setInterval(() => {
      (async () => {
        const progress = await mainApi.getGoogleDriveUploadProgress();
        if (!disposed) setUploadProgress(progress);
      })().catch(() => undefined);
    }, 300);
    return () => { disposed = true; window.clearInterval(timer); };
  }, [uploading]);

  const disconnect = useCallback(async () => {
    stopPreview();
    setLoading(true);
    setError(undefined);
    try {
      const nextStatus = await mainApi.disconnectGoogleDrive();
      setStatus(nextStatus);
      setDrives([]);
      setFiles([]);
      setSelectedFile(undefined);
      setSelectedVideos([]);
      setSelectedDriveId('');
      setBreadcrumbs([{ id: 'root', name: 'My Drive' }]);
    } catch (disconnectError) {
      setError(getErrorMessage(disconnectError));
    } finally {
      setLoading(false);
    }
  }, [stopPreview]);

  const selectDrive = useCallback((driveId: string) => {
    setSelectedDriveId(driveId);
    const drive = drives.find((item) => item.id === driveId);
    const root = driveId ? { id: driveId, name: drive?.name ?? t('Shared drive') } : { id: 'root', name: t('My Drive') };
    setBreadcrumbs([root]);
    loadFiles(root.id, driveId || undefined, query, undefined, false).catch(() => undefined);
  }, [drives, loadFiles, query, t]);

  const openFolder = useCallback((file: GoogleDriveFile) => {
    setBreadcrumbs((previous) => [...previous, { id: file.id, name: file.name }]);
    loadFiles(file.id, selectedDriveId || undefined, query, undefined, false).catch(() => undefined);
  }, [loadFiles, query, selectedDriveId]);

  const navigateToBreadcrumb = useCallback((index: number) => {
    const nextBreadcrumbs = breadcrumbs.slice(0, index + 1);
    const folder = nextBreadcrumbs.at(-1);
    if (!folder) return;
    setBreadcrumbs(nextBreadcrumbs);
    loadFiles(folder.id, selectedDriveId || undefined, query, undefined, false).catch(() => undefined);
  }, [breadcrumbs, loadFiles, query, selectedDriveId]);

  const search = useCallback((event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    const folder = breadcrumbs.at(-1);
    if (!folder) return;
    loadFiles(folder.id, selectedDriveId || undefined, query.trim(), undefined, false).catch(() => undefined);
  }, [breadcrumbs, loadFiles, query, selectedDriveId]);

  const loadMore = useCallback(() => {
    if (!nextPageToken) return;
    loadFiles(currentFolderId, selectedDriveId || undefined, query.trim(), nextPageToken, true).catch(() => undefined);
  }, [currentFolderId, loadFiles, nextPageToken, query, selectedDriveId]);

  const previewVideo = useCallback(async (file: GoogleDriveFile) => {
    setPreviewLoading(true);
    setError(undefined);
    try {
      setPreviewUrl(await mainApi.openGoogleDrivePreview(file.id));
    } catch (previewError) {
      setError(getErrorMessage(previewError));
    } finally {
      setPreviewLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!downloading) return undefined;
    let disposed = false;
    const timer = window.setInterval(() => {
      (async () => { const progress = await mainApi.getGoogleDriveDownloadProgress(); if (!disposed) setDownloadProgress(progress); })().catch(() => undefined);
    }, 300);
    return () => { disposed = true; window.clearInterval(timer); };
  }, [downloading]);

  const elapsedSeconds = Math.max(1, downloadProgress.elapsedMs / 1000);
  const downloadSpeed = downloadProgress.received / elapsedSeconds;
  const remainingSeconds = downloadSpeed > 0 ? Math.max(0, (downloadProgress.total - downloadProgress.received) / downloadSpeed) : 0;

  const openVideo = useCallback(async (file: GoogleDriveFile) => {
    stopPreview();
    setDownloadProgress({ received: 0, total: 0, startedAt: 0, elapsedMs: 0, active: false });
    setDownloading(true);
    setCancelling(false);
    setError(undefined);
    try {
      const path = await mainApi.downloadGoogleDriveVideo(file.id);
      if (path == null) return;
      onOpenChange(false);
      await onOpenCloudFile(path);
    } catch (downloadError) {
      setError(getErrorMessage(downloadError));
    } finally {
      setDownloading(false);
      setCancelling(false);
    }
  }, [onOpenChange, onOpenCloudFile, stopPreview]);

  const openCurrentFolder = useCallback(async () => {
    setOpeningFolder(true);
    setError(undefined);
    stopPreview();
    try {
      const result = await collectCloudFolderVideos({
        parentId: currentFolderId,
        driveId: selectedDriveId || undefined,
        recursive: includeSubfolders,
        listFiles: mainApi.listGoogleDriveFiles,
      });
      if (result.length === 0) throw new Error(t('No videos in this cloud folder'));
      onOpenCloudFolder({ name: breadcrumbs.at(-1)?.name ?? t('My Drive'), files: result });
      onOpenChange(false);
    } catch (folderError) {
      setError(folderError instanceof Error && folderError.message === 'Cloud folder listing incomplete' ? t('Cloud folder listing incomplete') : getErrorMessage(folderError));
    } finally {
      setOpeningFolder(false);
    }
  }, [breadcrumbs, currentFolderId, includeSubfolders, onOpenChange, onOpenCloudFolder, selectedDriveId, stopPreview, t]);

  const openSelectedVideos = useCallback(() => {
    if (selectedVideos.length === 0) return;
    stopPreview();
    onOpenCloudFolder({ name: t('Selected cloud videos'), files: selectedVideos });
    onOpenChange(false);
  }, [onOpenChange, onOpenCloudFolder, selectedVideos, stopPreview, t]);

  return (
    <Dialog.Root open={open} onOpenChange={(nextOpen) => { if (!downloading && !previewLoading && !uploading && !connecting && !openingFolder) { if (!nextOpen) stopPreview(); onOpenChange(nextOpen); } }}>
      <Dialog.Portal>
        <Dialog.Overlay />
        <Dialog.Content style={{ width: 'min(900px, calc(100vw - 2rem))', maxHeight: '85vh', overflow: 'auto' }}>
          <Dialog.Title>{t(settingsMode ? 'Cloud storage settings' : (folderMode ? 'Open cloud folder' : 'Open cloud file'))}</Dialog.Title>
          <Dialog.Description>
            {t('Browse your Drive files. Upload access is optional and creates new files only.')}
          </Dialog.Description>
          <Dialog.CloseButton />
          {settingsMode && (
            <div style={{ marginTop: '.8em' }}>
              <Button disabled={cacheBusy || downloading || previewLoading || connecting} onClick={() => openCacheSettings().catch(() => undefined)}>{t('Cloud cache settings')}</Button>
              {cacheSettings && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '.5em', padding: '.7em', marginTop: '.5em', border: '1px solid var(--gray-6)', borderRadius: 6 }}>
                  <span>{t('Cache usage')}: {formatSize(String(cacheSettings.usedBytes))}</span>
                  <span style={{ overflowWrap: 'anywhere' }}>{cacheSettings.cachePath}</span>
                  <label htmlFor="cloud-cache-limit">{t('Cache limit (GiB)')}</label>
                  <input id="cloud-cache-limit" type="number" min={1} max={1024} step={1} value={cacheSettings.limitGiB} onChange={(event) => setCacheSettings({ ...cacheSettings, limitGiB: Number(event.target.value) })} />
                  <label htmlFor="cloud-cache-auto-trim"><input id="cloud-cache-auto-trim" type="checkbox" checked={cacheSettings.autoTrim} onChange={(event) => setCacheSettings({ ...cacheSettings, autoTrim: event.target.checked })} /> {t('Trim cache on next clean launches')}</label>
                  <label htmlFor="cloud-cache-clear"><input id="cloud-cache-clear" type="checkbox" checked={cacheSettings.clearOnLaunch} onChange={(event) => setCacheSettings({ ...cacheSettings, clearOnLaunch: event.target.checked })} /> {t('Clear eligible cache at next clean launch')}</label>
                  <span style={{ fontSize: '.85em', color: 'var(--gray-11)' }}>{t('Cleanup is opt-in and runs only at startup. Cached source paths in saved projects may become unavailable. Exports and legacy cache folders are not deleted.')}</span>
                  <Dialog.ButtonRow>
                    <Button disabled={cacheBusy} onClick={() => setCacheSettings(undefined)}>{t('Cancel')}</Button>
                    <DialogButton primary disabled={cacheBusy || downloading || !Number.isSafeInteger(cacheSettings.limitGiB) || cacheSettings.limitGiB < 1 || cacheSettings.limitGiB > 1024} onClick={() => saveCacheSettings().catch(() => undefined)}>{t('Save')}</DialogButton>
                  </Dialog.ButtonRow>
                </div>
              )}
            </div>
          )}

          {!status?.connected ? (settingsMode ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '.8em', marginTop: '1em' }}>
              <label htmlFor="google-drive-client-id">{t('Google OAuth Desktop client ID')}</label>
              <input
                id="google-drive-client-id"
                value={clientId}
                onChange={(event) => setClientId(event.target.value)}
                placeholder="…apps.googleusercontent.com"
                autoComplete="off"
                spellCheck={false}
                style={{ width: '100%', padding: '.65em', boxSizing: 'border-box' }}
              />
              <label htmlFor="google-drive-client-secret">{t('Google OAuth Desktop client secret')}</label>
              <input
                id="google-drive-client-secret"
                type="password"
                value={clientSecret}
                onChange={(event) => setClientSecret(event.target.value)}
                autoComplete="off"
                spellCheck={false}
                disabled={connecting}
                style={{ width: '100%', padding: '.65em', boxSizing: 'border-box' }}
              />
              <div style={{ color: 'var(--gray-11)', fontSize: '.9em', whiteSpace: 'normal' }}>
                {t('Create a CloudCut-specific Desktop OAuth client in Google Cloud Console. Do not reuse credentials created for another app.')}
              </div>
              <div style={{ color: 'var(--gray-11)', fontSize: '.9em', whiteSpace: 'normal' }}>
                {t('Google Drive read-only access is a restricted OAuth scope and may require app verification before public distribution.')}
              </div>
              <Dialog.ButtonRow>
                <Button onClick={() => mainApi.openExternal('https://console.cloud.google.com/auth/clients')}>
                  {t('Open Google Cloud Console')}
                </Button>
                <DialogButton primary disabled={!clientId.trim() || !clientSecret.trim() || connecting} onClick={() => connect().catch(() => undefined)}>
                  {t(connecting ? 'Connecting…' : 'Save and connect')}
                </DialogButton>
              </Dialog.ButtonRow>
            </div>
          ) : <p>{t('Connect Google Drive in settings first')}</p>) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '.8em', marginTop: '1em' }}>
              {settingsMode && (
                <>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '.7em', flexWrap: 'wrap' }}>
                    <strong>{status.user?.emailAddress ?? t('Google Drive connected')}</strong>
                    <span style={{ flex: 1 }} />
                    {!status.canUpload && <Button disabled={openingFolder || loading || downloading || previewLoading || connecting || uploading} onClick={() => enableUpload().catch(() => undefined)}>{t('Enable upload permission')}</Button>}
                    {status.canUpload && <Button disabled={openingFolder || loading || downloading || previewLoading || connecting || uploading || Boolean(selectedDriveId)} onClick={() => uploadVideo().catch(() => undefined)}>{t('Upload local video to current folder')}</Button>}
                    <Button disabled={openingFolder || loading || downloading || previewLoading || connecting || uploading} onClick={() => disconnect().catch(() => undefined)}>{t('Disconnect')}</Button>
                  </div>

                  {pendingUpload?.pending && (
                    <div style={{ padding: '.6em', border: '1px solid var(--gray-6)', borderRadius: 6 }}>
                      <div>{t('Pending cloud upload')}: {pendingUpload.pending.name} · {formatSize(String(pendingUpload.pending.size))} · {t('Pending files')}: {pendingUpload.count}</div>
                      <Button disabled={uploading || downloading || connecting || previewLoading || !status.canUpload} onClick={() => recoverUpload(false).catch(() => undefined)}>{t('Resume upload')}</Button>
                      <Button disabled={uploading || downloading || connecting || previewLoading} onClick={() => recoverUpload(true).catch(() => undefined)}>{t('Forget pending upload queue')}</Button>
                    </div>
                  )}
                  {status.canUpload && (
                    <label htmlFor="cloud-offer-export-upload">
                      <input
                        id="cloud-offer-export-upload"
                        type="checkbox"
                        checked={offerExportUpload}
                        disabled={uploading || connecting}
                        onChange={(event) => {
                          const value = event.target.checked;
                          (async () => { await mainApi.setCloudOfferExportUpload(value); setOfferExportUpload(value); })().catch((preferenceError: unknown) => setError(getErrorMessage(preferenceError)));
                        }}
                      /> {t('Offer upload after cloud video export')}
                    </label>
                  )}
                  {pendingUpload && pendingUpload.history.length > 0 && (
                    <details>
                      <summary>{t('Upload history')}</summary>
                      <div style={{ maxHeight: '12em', overflow: 'auto' }}>
                        {pendingUpload.history.map((item) => (
                          <div key={item.fileId}>{item.name} · {formatSize(String(item.size))} · {new Date(item.completedAt).toLocaleString()}</div>
                        ))}
                      </div>
                    </details>
                  )}
                  {status.canUpload && offerExportUpload && (
                    <div>
                      <div>{t('Export upload destination')}: {exportParentId === 'root' ? t('My Drive') : exportParentId}</div>
                      <Button disabled={loading || uploading || downloading || connecting || Boolean(selectedDriveId)} onClick={() => { (async () => { await mainApi.setCloudExportParentId(currentFolderId); setExportParentId(currentFolderId); })().catch((destinationError: unknown) => setError(getErrorMessage(destinationError))); }}>{t('Use current folder')}</Button>
                      <Button disabled={uploading || connecting} onClick={() => { (async () => { await mainApi.setCloudExportParentId('root'); setExportParentId('root'); })().catch((destinationError: unknown) => setError(getErrorMessage(destinationError))); }}>{t('Use My Drive root')}</Button>
                      <div style={{ fontSize: '.85em' }}>{t('Destination permission will be checked before upload.')}</div>
                    </div>
                  )}
                  {uploading && (
                    <div role="status" style={{ display: 'flex', flexDirection: 'column', gap: '.4em' }}>
                      <span>{t('Uploading new video to Google Drive')}</span>
                      <progress aria-label={t('Upload progress')} max={uploadProgress.total || 1} value={uploadProgress.uploaded} />
                      <span>{formatSize(String(uploadProgress.uploaded))} / {formatSize(String(uploadProgress.total))}</span>
                      <Button onClick={() => mainApi.cancelGoogleDriveUpload().catch((cancelError: unknown) => setError(getErrorMessage(cancelError)))}>{t('Cancel upload')}</Button>
                    </div>
                  )}
                  {uploadNotice && <p role="status">{t('Upload finished')}: {uploadNotice}</p>}
                </>
              )}
              {(!settingsMode || status.canUpload) && (
                <>
                  <div style={{ display: 'flex', gap: '.6em', flexWrap: 'wrap' }}>
                    <select
                      aria-label={t('Drive')}
                      disabled={openingFolder || loading || downloading || previewLoading || connecting || uploading}
                      value={selectedDriveId}
                      onChange={(event) => selectDrive(event.target.value)}
                      style={{ padding: '.55em', minWidth: '12em' }}
                    >
                      <option value="">{t('My Drive')}</option>
                      {drives.map((drive) => <option key={drive.id} value={drive.id}>{drive.name}</option>)}
                    </select>
                    <form onSubmit={search} style={{ display: 'flex', flex: 1, minWidth: '14em', gap: '.4em' }}>
                      <input
                        aria-label={t('Search current folder')}
                        placeholder={t('Search current folder')}
                        value={query}
                        onChange={(event) => setQuery(event.target.value)}
                        style={{ flex: 1, minWidth: 0, padding: '.55em' }}
                      />
                      <Button type="submit" disabled={openingFolder || loading || downloading || previewLoading || connecting || uploading}>{t('Search')}</Button>
                    </form>
                  </div>

                  <div style={{ display: 'flex', gap: '.35em', alignItems: 'center', flexWrap: 'wrap', fontSize: '.9em' }}>
                    {breadcrumbs.map((crumb, index) => (
                      <span key={crumb.id} style={{ display: 'inline-flex', gap: '.35em', alignItems: 'center' }}>
                        {index > 0 && <span style={{ color: 'var(--gray-9)' }}>/</span>}
                        <Button
                          disabled={openingFolder || loading || index === breadcrumbs.length - 1}
                          onClick={() => navigateToBreadcrumb(index)}
                          style={{ padding: '.2em .35em' }}
                        >
                          {crumb.name}
                        </Button>
                      </span>
                    ))}
                  </div>

                  {folderMode && <label htmlFor="cloud-include-subfolders"><input id="cloud-include-subfolders" type="checkbox" disabled={openingFolder} checked={includeSubfolders} onChange={(event) => setIncludeSubfolders(event.target.checked)} /> {t('Include subfolders')}</label>}
                  {!settingsMode && !folderMode && <div style={{ color: 'var(--gray-11)', fontSize: '.85em' }}>{t('Hold Ctrl or Command to select multiple cloud videos')}</div>}
                  {!settingsMode && !folderMode && <label htmlFor="cloud-videos-only"><input id="cloud-videos-only" type="checkbox" checked={videosOnly} onChange={(event) => setVideosOnly(event.target.checked)} /> {t('Videos only (keep folders)')}</label>}
                  {downloading && (
                    <div role="status" style={{ display: 'flex', flexDirection: 'column', gap: '.4em' }}>
                      <span>{t('Downloading video to local cache. Please keep this window open.')}</span>
                      <progress aria-label={t('Download progress')} max={downloadProgress.total || 1} value={downloadProgress.received} style={{ width: '100%' }} />
                      <span>{downloadProgress.total > 0 ? `${((downloadProgress.received / downloadProgress.total) * 100).toFixed(1)}% · ${formatSize(String(downloadProgress.received))} / ${formatSize(String(downloadProgress.total))}` : t('Loading…')}</span>
                      {downloadSpeed > 0 && <span>{formatSize(String(downloadSpeed))}/s · {t('Estimated time remaining')}: {formatDuration(String(remainingSeconds * 1000))}</span>}
                      <Button disabled={cancelling} onClick={() => { setCancelling(true); mainApi.cancelGoogleDriveDownload().catch((cancelError: unknown) => { setError(getErrorMessage(cancelError)); setCancelling(false); }); }}>{t('Cancel download')}</Button>
                    </div>
                  )}
                  <div style={{ minHeight: '15em', maxHeight: '38vh', overflow: 'auto', border: '1px solid var(--gray-6)', borderRadius: 6 }}>
                    {loading && <div style={{ padding: '1em', color: 'var(--gray-11)' }}>{t('Loading…')}</div>}
                    {!loading && files.length === 0 && <div style={{ padding: '1em', color: 'var(--gray-11)' }}>{t('This folder is empty.')}</div>}
                    {files.filter((file) => file.mimeType === 'application/vnd.google-apps.folder' || (!settingsMode && (folderMode ? file.mimeType.startsWith('video/') : !videosOnly || file.mimeType.startsWith('video/')))).map((file) => {
                      const isFolder = file.mimeType === 'application/vnd.google-apps.folder';
                      const isSelected = selectedFile?.id === file.id || selectedVideos.some((video) => video.id === file.id);
                      let FileIcon = FaFile;
                      if (isFolder) FileIcon = FaFolder;
                      else if (file.mimeType.startsWith('video/')) FileIcon = FaVideo;
                      return (
                        <button
                          key={file.id}
                          type="button"
                          disabled={openingFolder || loading || downloading || previewLoading || connecting || uploading}
                          onClick={(event) => {
                            stopPreview();
                            if (isFolder) openFolder(file);
                            else if (!folderMode && !settingsMode) {
                              setSelectedFile(file);
                              if (file.mimeType.startsWith('video/')) {
                                if (event.ctrlKey || event.metaKey) {
                                  setSelectedVideos((previous) => (previous.some((video) => video.id === file.id) ? previous.filter((video) => video.id !== file.id) : [...previous, file]));
                                } else setSelectedVideos([file]);
                              } else setSelectedVideos([]);
                            }
                          }}
                          style={{
                            display: 'flex',
                            width: '100%',
                            alignItems: 'center',
                            gap: '.7em',
                            padding: '.65em .8em',
                            border: 0,
                            borderBottom: '1px solid var(--gray-4)',
                            background: isSelected ? 'var(--accent-a3)' : 'transparent',
                            color: 'var(--gray-12)',
                            textAlign: 'left',
                            cursor: 'pointer',
                          }}
                        >
                          <span aria-hidden="true"><FileIcon /></span>
                          <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{file.name}</span>
                          <span style={{ color: 'var(--gray-10)', fontSize: '.85em', whiteSpace: 'nowrap' }}>{formatSize(file.size) ?? ''}</span>
                        </button>
                      );
                    })}
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '.5em' }}>
                    {folderMode && <DialogButton primary disabled={loading || openingFolder} onClick={() => openCurrentFolder().catch(() => undefined)}>{t(openingFolder ? 'Loading…' : 'Open current cloud folder')}</DialogButton>}
                    {nextPageToken && <Button disabled={openingFolder || loading || downloading || previewLoading || connecting || uploading} onClick={loadMore}>{t('Load more')}</Button>}
                    <span style={{ flex: 1 }} />
                    {selectedVideos.length > 1 && <DialogButton primary disabled={loading || downloading || previewLoading || openingFolder} onClick={openSelectedVideos}>{t('Open selected cloud videos')} ({selectedVideos.length})</DialogButton>}
                    {selectedFile && selectedVideos.length <= 1 && (
                      <>
                        <span style={{ color: 'var(--gray-11)', fontSize: '.9em', overflow: 'hidden', textOverflow: 'ellipsis' }}>{selectedFile.name}</span>
                        {selectedFile.mimeType.startsWith('video/') && <Button disabled={openingFolder || loading || downloading || previewLoading || connecting || uploading} onClick={() => previewVideo(selectedFile).catch(() => undefined)}>{t('Preview cloud video')}</Button>}
                        {selectedFile.mimeType.startsWith('video/') && <Button disabled={openingFolder || loading || downloading || previewLoading || connecting || uploading} onClick={() => openVideo(selectedFile).catch(() => undefined)}>{t('Open video for editing')}</Button>}
                        {/^[a-zA-Z0-9_-]{1,1024}$/.test(selectedFile.id) && (
                          <Button onClick={() => mainApi.openExternal(`https://drive.google.com/open?id=${encodeURIComponent(selectedFile.id)}`)}>{t('Open in Drive')}</Button>
                        )}
                      </>
                    )}
                  </div>

                  {previewUrl && (
                    <div>
                      {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
                      <video src={previewUrl} controls preload="metadata" style={{ width: '100%', maxHeight: '32vh' }} onError={() => setError(t('Preview unavailable. Download the video to edit it instead.'))} />
                      <Button onClick={stopPreview}>{t('Close preview')}</Button>
                    </div>
                  )}
                  {!settingsMode && !folderMode && selectedFile && (
                    <div style={{ padding: '.8em', background: 'var(--gray-a2)', borderRadius: 6, fontSize: '.9em', overflowWrap: 'anywhere' }}>
                      <strong>{selectedFile.name}</strong>
                      <div>{selectedFile.mimeType}</div>
                      {formatSize(selectedFile.size) && <div>{formatSize(selectedFile.size)}</div>}
                      {formatDuration(selectedFile.videoMediaMetadata?.durationMillis) && <div>{t('Duration')}: {formatDuration(selectedFile.videoMediaMetadata?.durationMillis)}</div>}
                      {selectedFile.modifiedTime && <div>{t('Modified')}: {new Date(selectedFile.modifiedTime).toLocaleString()}</div>}
                      <div style={{ marginTop: '.5em', color: 'var(--gray-11)' }}>
                        {t('Videos are downloaded automatically into a bounded local cache before editing. Source files on Google Drive remain unchanged.')}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {error && (
            <div role="alert" style={{ marginTop: '1em', padding: '.7em', background: 'var(--red-a3)', color: 'var(--red-11)', borderRadius: 6, whiteSpace: 'normal' }}>
              {error}
            </div>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export default GoogleDriveBrowser;
