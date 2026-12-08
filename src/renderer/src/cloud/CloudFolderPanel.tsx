import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import type { Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { FaPlay, FaVideo } from 'react-icons/fa';

import type { GoogleDriveFile } from '../../../common/cloud/googleDrive.js';
import Button from '../components/Button';
import mainApi from '../mainApi.js';
import * as Dialog from '../components/Dialog';
import CloudThumbnail, { ThumbnailQueue } from './CloudThumbnail';
import { formatCloudSize, formatCloudDuration, filterCloudVideos } from '../../../common/cloud/sidebarMedia.js';

export interface CloudFolderNavigation {
  jump: (direction: number, alsoOpen: boolean) => void;
  openSelected: () => void;
}

function CloudFolderPanel({ folder, currentPath, disabled, navigationRef, onBusyChange, onClose, onOpenFile }: {
  navigationRef: Ref<CloudFolderNavigation>;
  currentPath: string | undefined;
  disabled: boolean;
  onBusyChange: (busy: boolean) => void;
  folder: { name: string, files: GoogleDriveFile[] };
  onClose: () => void;
  onOpenFile: (path: string) => Promise<void>;
}) {
  const { t } = useTranslation();
  const [activeId, setActiveId] = useState<string>();
  const [selectedId, setSelectedId] = useState<string>();
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<'name' | 'size' | 'duration'>('name');
  const [showThumbnails, setShowThumbnails] = useState(true);
  const [preview, setPreview] = useState<{ name: string, url: string }>();
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState(false);
  const thumbnailQueue = useMemo(() => new ThumbnailQueue(), []);
  const visibleFiles = useMemo(() => filterCloudVideos(folder.files, query, sort), [folder.files, query, sort]);
  const activeRef = useRef(false);
  const [resolvedPaths, setResolvedPaths] = useState<Record<string, string>>({});
  const currentIndex = visibleFiles.findIndex((file) => file.id === selectedId);
  const [error, setError] = useState<string>();
  const [progress, setProgress] = useState({ received: 0, total: 0 });

  useEffect(() => {
    if (!activeId) return undefined;
    let disposed = false;
    const timer = window.setInterval(() => {
      mainApi.getGoogleDriveDownloadProgress().then((value) => {
        if (!disposed) setProgress(value);
        return value;
      }).catch(() => undefined);
    }, 300);
    return () => { disposed = true; window.clearInterval(timer); };
  }, [activeId]);

  const openFile = useCallback(async (file: GoogleDriveFile) => {
    if (disabled || activeRef.current) return;
    activeRef.current = true;
    onBusyChange(true);
    setSelectedId(file.id);
    setActiveId(file.id);
    setError(undefined);
    setProgress({ received: 0, total: 0 });
    try {
      const path = await mainApi.downloadGoogleDriveVideo(file.id);
      if (path != null) {
        setResolvedPaths((previous) => ({ ...previous, [file.id]: path }));
        await onOpenFile(path);
      }
    } catch (downloadError) {
      setError(downloadError instanceof Error ? downloadError.message : String(downloadError));
    } finally {
      setActiveId(undefined);
      activeRef.current = false;
      onBusyChange(false);
    }
  }, [disabled, onBusyChange, onOpenFile]);

  const previewFile = useCallback(async (file: GoogleDriveFile) => {
    if (disabled || activeRef.current) return;
    activeRef.current = true;
    onBusyChange(true);
    setSelectedId(file.id);
    setPreviewLoading(true);
    setPreviewError(false);
    setError(undefined);
    try {
      const url = await mainApi.openGoogleDrivePreview(file.id);
      setPreview({ name: file.name, url });
    } catch (previewOpenError) {
      setError(previewOpenError instanceof Error ? previewOpenError.message : String(previewOpenError));
      activeRef.current = false;
      onBusyChange(false);
    } finally {
      setPreviewLoading(false);
    }
  }, [disabled, onBusyChange]);

  const closePreview = useCallback(async () => {
    try {
      await mainApi.closeGoogleDrivePreview();
    } catch (closeError) {
      setError(closeError instanceof Error ? closeError.message : String(closeError));
    } finally {
      setPreview(undefined);
      activeRef.current = false;
      onBusyChange(false);
    }
  }, [onBusyChange]);

  const jump = useCallback((direction: number, alsoOpen: boolean) => {
    if (disabled || activeRef.current) return;
    const file = visibleFiles[currentIndex === -1 ? 0 : currentIndex + direction];
    if (!file) return;
    setSelectedId(file.id);
    if (alsoOpen) openFile(file).catch(() => undefined);
  }, [currentIndex, disabled, visibleFiles, openFile]);

  const openSelected = useCallback(() => {
    const file = visibleFiles[currentIndex];
    if (file) openFile(file).catch(() => undefined);
  }, [currentIndex, visibleFiles, openFile]);

  useImperativeHandle(navigationRef, () => ({ jump, openSelected }), [jump, openSelected]);

  return (
    <aside style={{ width: '100%', boxSizing: 'border-box', flexShrink: 0, overflow: 'auto', padding: '.5em', borderRight: '1px solid var(--gray-7)' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '.5em' }}>
        <strong>{t('Cloud folder videos')} ({folder.files.length})</strong>
        <Button disabled={Boolean(activeId) || previewLoading || preview != null} onClick={onClose}>{t('Close')}</Button>
      </div>
      <div style={{ overflowWrap: 'anywhere', margin: '.5em 0' }}>{folder.name}</div>
      <input aria-label={t('Search cloud videos')} placeholder={t('Search cloud videos')} value={query} onChange={(event) => setQuery(event.target.value)} style={{ width: '100%', boxSizing: 'border-box', marginBottom: '.5em' }} />
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '.5em', marginBottom: '.5em' }}>
        <select aria-label={t('Sort items')} value={sort} onChange={(event) => { const { value } = event.target; if (value === 'name' || value === 'size' || value === 'duration') setSort(value); }}>
          <option value="name">{t('Cloud sort name')}</option>
          <option value="size">{t('Cloud sort size')}</option>
          <option value="duration">{t('Cloud sort duration')}</option>
        </select>
        <label htmlFor="cloud-sidebar-thumbnails"><input id="cloud-sidebar-thumbnails" type="checkbox" checked={showThumbnails} onChange={(event) => setShowThumbnails(event.target.checked)} /> {t('Show cloud thumbnails')}</label>
      </div>
      <div style={{ display: 'flex', gap: '.4em', marginBottom: '.5em' }}>
        <Button disabled={disabled || Boolean(activeId) || previewLoading || preview != null || currentIndex <= 0} onClick={() => jump(-1, true)}>{t('Previous cloud video')}</Button>
        <Button disabled={disabled || Boolean(activeId) || previewLoading || preview != null || currentIndex >= visibleFiles.length - 1} onClick={() => jump(1, true)}>{t('Next cloud video')}</Button>
      </div>
      {activeId && (
        <div role="status">
          <progress aria-label={t('Download progress')} max={progress.total || 1} value={progress.received} style={{ width: '100%' }} />
          <Button onClick={() => mainApi.cancelGoogleDriveDownload().catch((cancelError: unknown) => setError(String(cancelError)))}>{t('Cancel download')}</Button>
        </div>
      )}
      {error && <p role="alert" style={{ overflowWrap: 'anywhere', color: 'var(--red-11)' }}>{error}</p>}
      {visibleFiles.map((file) => {
        const isCurrent = currentPath != null && resolvedPaths[file.id] === currentPath;
        const isSelected = file.id === selectedId;
        const duration = formatCloudDuration(file.videoMediaMetadata?.durationMillis);
        const size = formatCloudSize(file.size);
        const unavailable = disabled || Boolean(activeId) || previewLoading || preview != null;
        let label = t('Cloud video not checked');
        if (file.cacheCandidate) label = t('Cloud cache candidate');
        if (resolvedPaths[file.id]) label = t('Cloud video cached this session');
        if (isCurrent) label = t('Cloud video editing');
        if (activeId === file.id) label = t('Loading…');
        return (
          <div key={file.id} style={{ marginBottom: '.35em', padding: '.35em', borderRadius: 5, background: isCurrent || isSelected ? 'var(--accent-a3)' : 'var(--gray-a2)' }}>
            {showThumbnails && (
              <div style={{ position: 'relative' }}>
                <CloudThumbnail fileId={file.id} queue={thumbnailQueue} />
                {duration && <span style={{ position: 'absolute', right: '.3em', bottom: '.3em', padding: '.15em .3em', color: 'white', background: '#000b', borderRadius: 3, fontSize: '.8em' }}>{duration}</span>}
                <button type="button" aria-label={t('Preview cloud video')} title={t('Preview cloud video')} disabled={unavailable} onClick={() => previewFile(file).catch(() => undefined)} style={{ position: 'absolute', inset: 0, margin: 'auto', width: '2.5em', height: '2.5em', borderRadius: '50%', border: 0, background: '#000a', color: 'white', cursor: 'pointer' }}><FaPlay /></button>
              </div>
            )}
            <button type="button" aria-pressed={isSelected} disabled={unavailable} onClick={() => setSelectedId(file.id)} onDoubleClick={() => openFile(file).catch(() => undefined)} title={file.name} style={{ display: 'block', width: '100%', border: 0, background: 'transparent', color: 'var(--gray-12)', textAlign: 'left', padding: '.35em 0', cursor: 'pointer', overflow: 'hidden' }}>
              <div style={{ textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap' }}>{!showThumbnails && <FaVideo />} {file.name}</div>
              <div style={{ fontSize: '.8em', color: 'var(--gray-11)' }}>{[size, duration].filter(Boolean).join(' · ')}</div>
              <div style={{ fontSize: '.8em', color: 'var(--gray-11)' }}>{label}</div>
            </button>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '.3em' }}>
              {!showThumbnails && <Button disabled={unavailable} onClick={() => previewFile(file).catch(() => undefined)}>{t('Preview cloud video')}</Button>}
              <Button disabled={unavailable} onClick={() => openFile(file).catch(() => undefined)}>{t('Open video for editing')}</Button>
            </div>
          </div>
        );
      })}
      {preview && (
        <Dialog.Root open onOpenChange={(open) => { if (!open) closePreview().catch(() => undefined); }}>
          <Dialog.Portal>
            <Dialog.Overlay />
            <Dialog.Content style={{ width: 'min(900px, calc(100vw - 2rem))' }}>
              <Dialog.Title>{preview.name}</Dialog.Title>
              <Dialog.Description>{t('Preview cloud video')}</Dialog.Description>
              <Dialog.CloseButton />
              {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
              <video src={preview.url} controls preload="metadata" style={{ width: '100%', maxHeight: '65vh' }} onError={() => setPreviewError(true)} />
              {previewError && <p role="alert">{t('Preview unavailable. Download the video to edit it instead.')}</p>}
              <Dialog.ButtonRow><Button onClick={() => closePreview().catch(() => undefined)}>{t('Close preview')}</Button></Dialog.ButtonRow>
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
      )}
    </aside>
  );
}

export default CloudFolderPanel;
