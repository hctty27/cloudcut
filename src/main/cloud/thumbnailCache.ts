import { lstat, mkdir, readdir, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';

const ttl = 24 * 60 * 60 * 1000;
const memoryLimit = 32 * 1024 ** 2;
const diskLimit = 128 * 1024 ** 2;
const maxEntry = 1024 ** 2;

function validImage(data: string) {
  return data.length <= maxEntry && /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(data);
}

async function safeRoot(root: string) {
  await mkdir(root, { recursive: true, mode: 0o700 });
  const info = await lstat(root);
  return info.isDirectory() && !info.isSymbolicLink();
}

async function prune(root: string) {
  const names = await readdir(root);
  const entries: { path: string, size: number, time: number }[] = [];
  for (const name of names) {
    if (!/^[a-f0-9]{64}\.thumb$/.test(name)) continue;
    const path = join(root, name);
    try {
      const info = await lstat(path);
      if (!info.isFile() || info.isSymbolicLink()) continue;
      if (Date.now() - info.mtimeMs > ttl || info.size > maxEntry) await unlink(path);
      else entries.push({ path, size: info.size, time: info.mtimeMs });
    } catch {
      // Concurrent eviction or unavailable entry.
    }
  }
  let total = entries.reduce((sum, entry) => sum + entry.size, 0);
  const oldestFirst = entries.toSorted((a, b) => a.time - b.time);
  for (const entry of oldestFirst) {
    if (total <= diskLimit) break;
    await unlink(entry.path).catch(() => undefined);
    total -= entry.size;
  }
}

export default class ThumbnailCache {
  private readonly memory = new Map<string, { data: string, expires: number }>();

  private bytes = 0;

  private pending: Promise<void> = Promise.resolve();

  private remember(key: string, data: string, expires: number) {
    const old = this.memory.get(key);
    if (old) this.bytes -= old.data.length;
    this.memory.delete(key);
    this.memory.set(key, { data, expires });
    this.bytes += data.length;
    while (this.bytes > memoryLimit) {
      const oldest = this.memory.entries().next().value;
      if (!oldest) break;
      const [id, entry] = oldest;
      this.memory.delete(id);
      this.bytes -= entry.data.length;
    }
  }

  clearMemory() {
    this.memory.clear();
    this.bytes = 0;
  }

  async get(root: string, key: string, decrypt: (bytes: Buffer) => Promise<string>) {
    const old = this.memory.get(key);
    if (old && old.expires > Date.now()) {
      this.remember(key, old.data, old.expires);
      return old.data;
    }
    if (old) {
      this.memory.delete(key);
      this.bytes -= old.data.length;
    }
    try {
      if (!/^[a-f0-9]{64}$/.test(key) || !(await safeRoot(root))) return undefined;
      const path = join(root, `${key}.thumb`);
      const info = await lstat(path);
      const expires = info.mtimeMs + ttl;
      if (!info.isFile() || info.isSymbolicLink() || info.size > maxEntry || expires <= Date.now()) return undefined;
      const data = await decrypt(await readFile(path));
      if (!validImage(data)) return undefined;
      this.remember(key, data, expires);
      return data;
    } catch {
      return undefined;
    }
  }

  async put(root: string, key: string, data: string, encrypt: (data: string) => Promise<Buffer>) {
    if (!/^[a-f0-9]{64}$/.test(key) || !validImage(data)) return;
    this.remember(key, data, Date.now() + ttl);
    const write = async () => {
      if (!(await safeRoot(root))) return;
      const bytes = await encrypt(data);
      if (bytes.length > maxEntry) return;
      const path = join(root, `${key}.thumb`);
      const temporary = join(root, `${key}-${randomBytes(8).toString('hex')}.tmp`);
      try {
        await writeFile(temporary, bytes, { flag: 'wx', mode: 0o600 });
        await rename(temporary, path);
      } finally {
        await unlink(temporary).catch(() => undefined);
      }
      await prune(root);
    };
    this.pending = this.pending.then(write).catch(() => undefined);
    await this.pending;
  }
}
