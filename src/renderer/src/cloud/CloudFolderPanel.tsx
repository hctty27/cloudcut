import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { GoogleDriveFile } from '../../../common/cloud/googleDrive.js';
import Button from '../components/Button';
import mainApi from '../mainApi.js';

function CloudFolderPanel({ folder, onClose, onOpenFile }: {
  folder: { name: string, files: GoogleDriveFile[] };
  onClose: () => void;
  onOpenFile: (path: string) => Promise<void>;
}) {
  const { t } = useTranslation();
  const [activeId, setActiveId] = useState<string>();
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
    setActiveId(file.id);
    setError(undefined);
    setProgress({ received: 0, total: 0 });
    try {
      const path = await mainApi.downloadGoogleDriveVideo(file.id);
      if (path != null) await onOpenFile(path);
    } catch (downloadError) {
      setError(downloadError instanceof Error ? downloadError.message : String(downloadError));
    } finally {
      setActiveId(undefined);
    }
  }, [onOpenFile]);

  return (
    <aside style={{ width: '16em', flexShrink: 0, overflow: 'auto', padding: '.5em', borderRight: '1px solid var(--gray-7)' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '.5em' }}>
        <strong>{t('Cloud folder videos')} ({folder.files.length})</strong>
        <Button disabled={Boolean(activeId)} onClick={onClose}>{t('Close')}</Button>
      </div>
      <div style={{ overflowWrap: 'anywhere', margin: '.5em 0' }}>{folder.name}</div>
      {activeId && (
        <div role="status">
          <progress aria-label={t('Download progress')} max={progress.total || 1} value={progress.received} style={{ width: '100%' }} />
          <Button onClick={() => mainApi.cancelGoogleDriveDownload().catch((cancelError: unknown) => setError(String(cancelError)))}>{t('Cancel download')}</Button>
        </div>
      )}
      {error && <p role="alert" style={{ overflowWrap: 'anywhere', color: 'var(--red-11)' }}>{error}</p>}
      {folder.files.map((file) => (
        <button key={file.id} type="button" disabled={Boolean(activeId)} onClick={() => openFile(file).catch(() => undefined)} title={file.name} style={{ display: 'block', width: '100%', border: 0, background: 'transparent', color: 'var(--gray-12)', textAlign: 'left', padding: '.5em', cursor: 'pointer', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {file.name}
        </button>
      ))}
    </aside>
  );
}

export default CloudFolderPanel;
