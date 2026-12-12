import { useEffect, useRef, useState } from 'react';
import { FaFile, FaImage, FaMusic, FaVideo } from 'react-icons/fa';

import { getCloudPreviewKind } from '../../../common/cloud/googleDrive.js';
import mainApi from '../mainApi.js';

interface ThumbnailTask { id: string, cancelled: boolean, receive: (data: string | undefined) => void }

export class ThumbnailQueue {
  private active = 0;

  private readonly waiting: ThumbnailTask[] = [];

  private drain() {
    while (this.active < 4 && this.waiting.length > 0) {
      const task = this.waiting.shift()!;
      if (task.cancelled) continue;
      this.active += 1;
      (async () => {
        try {
          const data = await mainApi.getGoogleDriveThumbnail(task.id);
          if (!task.cancelled) task.receive(data);
        } catch {
          if (!task.cancelled) task.receive(undefined);
        } finally {
          this.active -= 1;
          this.drain();
        }
      })().catch(() => undefined);
    }
  }

  request(id: string, receive: ThumbnailTask['receive']) {
    const task: ThumbnailTask = { id, cancelled: false, receive };
    this.waiting.push(task);
    this.drain();
    return () => { task.cancelled = true; };
  }
}

const placeholderByKind = { video: FaVideo, image: FaImage, audio: FaMusic };

function CloudThumbnail({ fileId, mimeType, queue }: { fileId: string, mimeType: string, queue: ThumbnailQueue }) {
  const kind = getCloudPreviewKind(mimeType);
  const Placeholder = kind ? placeholderByKind[kind] : FaFile;
  const ref = useRef<HTMLDivElement>(null);
  const [data, setData] = useState<string>();
  useEffect(() => {
    const element = ref.current;
    if (!element) return undefined;
    let cancel: (() => void) | undefined;
    const observer = new IntersectionObserver((entries) => {
      const visible = entries.some((entry) => entry.isIntersecting);
      if (visible && !cancel) cancel = queue.request(fileId, setData);
      if (!visible && cancel) {
        cancel();
        cancel = undefined;
        setData(undefined);
      }
    }, { rootMargin: '100px' });
    observer.observe(element);
    return () => { observer.disconnect(); cancel?.(); };
  }, [fileId, queue]);
  return (
    <div ref={ref} style={{ aspectRatio: '16 / 9', background: 'var(--gray-4)', borderRadius: 4, overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      {data ? <img src={data} alt="" style={{ width: '100%', height: '100%', objectFit: 'contain' }} onError={() => setData(undefined)} /> : <Placeholder aria-hidden="true" />}
    </div>
  );
}

export default CloudThumbnail;
