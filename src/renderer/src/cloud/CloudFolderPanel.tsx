import { useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import type { Ref } from 'react';
import { useTranslation } from 'react-i18next';

import type { GoogleDriveFile } from '../../../common/cloud/googleDrive.js';
import Button from '../components/Button';
import mainApi from '../mainApi.js';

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
  const activeRef = useRef(false);
  const [resolvedPaths, setResolvedPaths] = useState<Record<string, string>>({});
  const currentIndex = folder.files.findIndex((file) => file.id === selectedId);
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

  const jump = useCallback((direction: number, alsoOpen: boolean) => {
    if (disabled || activeRef.current) return;
    const file = folder.files[currentIndex === -1 ? 0 : currentIndex + direction];
    if (!file) return;
    setSelectedId(file.id);
    if (alsoOpen) openFile(file).catch(() => undefined);
  }, [currentIndex, disabled, folder.files, openFile]);

  const openSelected = useCallback(() => {
    const file = folder.files[currentIndex];
    if (file) openFile(file).catch(() => undefined);
  }, [currentIndex, folder.files, openFile]);

  useImperativeHandle(navigationRef, () => ({ jump, openSelected }), [jump, openSelected]);

  return (
    <aside style={{ width: '100%', boxSizing: 'border-box', flexShrink: 0, overflow: 'auto', padding: '.5em', borderRight: '1px solid var(--gray-7)' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '.5em' }}>
        <strong>{t('Cloud folder videos')} ({folder.files.length})</strong>
        <Button disabled={Boolean(activeId)} onClick={onClose}>{t('Close')}</Button>
      </div>
      <div style={{ overflowWrap: 'anywhere', margin: '.5em 0' }}>{folder.name}</div>
      <div style={{ display: 'flex', gap: '.4em', marginBottom: '.5em' }}>
        <Button disabled={disabled || Boolean(activeId) || currentIndex <= 0} onClick={() => jump(-1, true)}>{t('Previous cloud video')}</Button>
        <Button disabled={disabled || Boolean(activeId) || currentIndex >= folder.files.length - 1} onClick={() => jump(1, true)}>{t('Next cloud video')}</Button>
      </div>
      {activeId && (
        <div role="status">
          <progress aria-label={t('Download progress')} max={progress.total || 1} value={progress.received} style={{ width: '100%' }} />
          <Button onClick={() => mainApi.cancelGoogleDriveDownload().catch((cancelError: unknown) => setError(String(cancelError)))}>{t('Cancel download')}</Button>
        </div>
      )}
      {error && <p role="alert" style={{ overflowWrap: 'anywhere', color: 'var(--red-11)' }}>{error}</p>}
      {folder.files.map((file) => {
        const isCurrent = currentPath != null && resolvedPaths[file.id] === currentPath;
        const isSelected = file.id === selectedId;
        let label = t('Cloud video not checked');
        if (file.cacheCandidate) label = t('Cloud cache candidate');
        if (resolvedPaths[file.id]) label = t('Cloud video cached this session');
        if (isCurrent) label = t('Cloud video editing');
        if (activeId === file.id) label = t('Loading…');
        return (
          <button key={file.id} type="button" disabled={disabled || Boolean(activeId)} onClick={() => openFile(file).catch(() => undefined)} title={file.name} style={{ display: 'block', width: '100%', border: 0, background: isCurrent || isSelected ? 'var(--accent-a3)' : 'transparent', color: 'var(--gray-12)', textAlign: 'left', padding: '.5em', cursor: 'pointer', overflow: 'hidden' }}>
            <div style={{ textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap' }}>{file.name}</div>
            <div style={{ fontSize: '.8em', color: 'var(--gray-11)' }}>{label}</div>
          </button>
        );
      })}
    </aside>
  );
}

export default CloudFolderPanel;
