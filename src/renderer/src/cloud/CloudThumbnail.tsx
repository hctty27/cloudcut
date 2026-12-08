import { useEffect, useRef, useState } from 'react';
import { FaVideo } from 'react-icons/fa';

import mainApi from '../mainApi.js';

type ThumbnailTask = { id: string, cancelled: boolean, receive: (data: string | undefined) => void };

export class ThumbnailQueue {
  private active = 0;

  private readonly waiting: ThumbnailTask[] = [];

  private readonly cache = new Map<string, string>();

  private drain() {
    while (this.active < 4 && this.waiting.length > 0) {
      const task = this.waiting.shift()!;
      if (task.cancelled) continue;
      this.active += 1;
      (async () => {
        try {
          const data = await mainApi.getGoogleDriveThumbnail(task.id);
          if (!task.cancelled && data) {
            this.cache.set(task.id, data);
            if (this.cache.size > 64) {
              const oldest = this.cache.keys().next().value;
              if (oldest != null) this.cache.delete(oldest);
            }
          }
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
    const cached = this.cache.get(id);
    if (cached) {
      receive(cached);
      return () => undefined;
    }
    const task: ThumbnailTask = { id, cancelled: false, receive };
    this.waiting.push(task);
    this.drain();
    return () => { task.cancelled = true; };
  }
}

function CloudThumbnail({ fileId, queue }: { fileId: string, queue: ThumbnailQueue }) {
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
      {data ? <img src={data} alt="" style={{ width: '100%', height: '100%', objectFit: 'contain' }} onError={() => setData(undefined)} /> : <FaVideo aria-hidden="true" />}
    </div>
  );
}

export default CloudThumbnail;
