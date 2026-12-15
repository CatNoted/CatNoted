export interface VFSNode {
  path: string;
  content: string;
  type: 'file' | 'directory';
  updatedAt: number;
}

export interface BrowserVFSOptions {
  dbName?: string;
  storeName?: string;
  seedDefaults?: boolean;
  onError?: (error: Error) => void;
}

const DEFAULT_DB_NAME = 'catnoted_vfs';
const DEFAULT_STORE_NAME = 'nodes';
const DB_VERSION = 1;

function isValidNode(value: unknown): value is VFSNode {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.path === 'string' &&
    typeof candidate.content === 'string' &&
    (candidate.type === 'file' || candidate.type === 'directory') &&
    typeof candidate.updatedAt === 'number'
  );
}

function isQuotaError(err: unknown): boolean {
  if (!err || typeof err !== 'object') {
    return typeof err === 'string' && /quota/i.test(err);
  }
  const e = err as { name?: string; code?: number; message?: string };
  return (
    e.name === 'QuotaExceededError' ||
    e.code === 22 ||
    e.code === 1014 ||
    (typeof e.message === 'string' && /quota/i.test(e.message))
  );
}

function normalizePersistenceError(err: unknown): Error {
  if (isQuotaError(err)) {
    const quotaErr = new Error(
      err instanceof Error && err.message
        ? err.message
        : 'VFS storage quota exceeded'
    );
    quotaErr.name = 'QuotaExceededError';
    return quotaErr;
  }
  return err instanceof Error ? err : new Error(String(err || 'VFS persistence error'));
}

export class BrowserVFS {
  private readonly dbName: string;
  private readonly storeName: string;
  private readonly seedDefaults: boolean;
  private readonly onError?: (error: Error) => void;

  private nodes = new Map<string, VFSNode>();
  private dirtyPaths = new Set<string>();
  private deletedPaths = new Set<string>();
  private clearedBeforeHydration = false;

  private db: IDBDatabase | null = null;
  private storageMode: 'indexeddb' | 'memory' = 'memory';
  private lastError: Error | null = null;
  private dbQueue: Promise<void> = Promise.resolve();

  public readonly ready: Promise<void>;

  constructor(options: BrowserVFSOptions = {}) {
    this.dbName = options.dbName ?? DEFAULT_DB_NAME;
    this.storeName = options.storeName ?? DEFAULT_STORE_NAME;
    this.seedDefaults = options.seedDefaults ?? true;
    this.onError = options.onError;

    if (this.seedDefaults) {
      this.seedDefaultNodes();
    }

    this.ready = this.initIndexedDB();
    this.dbQueue = this.ready;
  }

  private seedDefaultNodes(): void {
    const now = Date.now();
    this.nodes.set('skills', {
      path: 'skills',
      content: '',
      type: 'directory',
      updatedAt: now
    });
    this.nodes.set('skills/widget_maker.md', {
      path: 'skills/widget_maker.md',
      content: '# Widget Maker Skill\nAgent can generate HTML widgets.',
      type: 'file',
      updatedAt: now
    });
  }

  public getStorageMode(): 'indexeddb' | 'memory' {
    return this.storageMode;
  }

  public getLastError(): Error | null {
    return this.lastError;
  }

  public clearLastError(): void {
    this.lastError = null;
  }

  private recordError(err: unknown): void {
    const normalized = normalizePersistenceError(err);
    this.lastError = normalized;
    try {
      this.onError?.(normalized);
    } catch {
      // Never let user error handlers crash VFS queue
    }
    console.warn('[BrowserVFS] Storage persistence error:', normalized.message);
  }

  private async initIndexedDB(): Promise<void> {
    if (typeof indexedDB === 'undefined') {
      this.storageMode = 'memory';
      return;
    }

    try {
      const db = await this.openDatabase();
      this.db = db;
      this.storageMode = 'indexeddb';

      const persisted = await this.readAllFromDB(db);
      const validPersisted = persisted.filter(isValidNode);

      if (this.clearedBeforeHydration) {
        await this.clearDB(db);
        if (this.dirtyPaths.size > 0) {
          const toSave = Array.from(this.dirtyPaths)
            .map((p) => this.nodes.get(p))
            .filter((n): n is VFSNode => Boolean(n));
          if (toSave.length > 0) {
            await this.putNodesToDB(db, toSave);
          }
        }
        return;
      }

      if (validPersisted.length > 0) {
        // Remove initial un-dirtied seed placeholders so persisted state wins
        for (const [key] of Array.from(this.nodes.entries())) {
          if (!this.dirtyPaths.has(key) && !this.deletedPaths.has(key)) {
            this.nodes.delete(key);
          }
        }

        for (const node of validPersisted) {
          try {
            const norm = this.normalizePath(node.path, node.type === 'directory');
            if (!this.dirtyPaths.has(norm) && !this.deletedPaths.has(norm)) {
              this.nodes.set(norm, { ...node, path: norm });
            }
          } catch {
            // Skip invalid persisted paths
          }
        }
      } else if (this.nodes.size > 0) {
        const seedNodes = Array.from(this.nodes.values());
        await this.putNodesToDB(db, seedNodes);
      }
    } catch (err) {
      this.storageMode = 'memory';
      this.db = null;
      this.recordError(err);
    }
  }

  private openDatabase(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
      try {
        const req = indexedDB.open(this.dbName, DB_VERSION);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(this.storeName)) {
            db.createObjectStore(this.storeName, { keyPath: 'path' });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error ?? new Error('Failed to open VFS IndexedDB'));
        req.onblocked = () => reject(new Error('VFS IndexedDB open blocked'));
      } catch (err) {
        reject(err);
      }
    });
  }

  private readAllFromDB(db: IDBDatabase): Promise<unknown[]> {
    return new Promise((resolve, reject) => {
      try {
        const tx = db.transaction(this.storeName, 'readonly');
        const store = tx.objectStore(this.storeName);
        const req = store.getAll();
        req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
        req.onerror = () => reject(req.error ?? new Error('Failed to read VFS nodes from IndexedDB'));
        tx.onerror = () => reject(tx.error ?? new Error('VFS IndexedDB read transaction error'));
      } catch (err) {
        reject(err);
      }
    });
  }

  private putNodesToDB(db: IDBDatabase, nodes: VFSNode[]): Promise<void> {
    if (nodes.length === 0) return Promise.resolve();
    return new Promise((resolve, reject) => {
      try {
        const tx = db.transaction(this.storeName, 'readwrite');
        const store = tx.objectStore(this.storeName);
        for (const node of nodes) {
          store.put(node);
        }
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error('Failed to persist VFS nodes to IndexedDB'));
        tx.onabort = () => reject(tx.error ?? new Error('VFS IndexedDB write transaction aborted'));
      } catch (err) {
        reject(err);
      }
    });
  }

  private deletePathsFromDB(db: IDBDatabase, paths: string[]): Promise<void> {
    if (paths.length === 0) return Promise.resolve();
    return new Promise((resolve, reject) => {
      try {
        const tx = db.transaction(this.storeName, 'readwrite');
        const store = tx.objectStore(this.storeName);
        for (const p of paths) {
          store.delete(p);
        }
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error('Failed to delete VFS nodes from IndexedDB'));
        tx.onabort = () => reject(tx.error ?? new Error('VFS IndexedDB delete transaction aborted'));
      } catch (err) {
        reject(err);
      }
    });
  }

  private clearDB(db: IDBDatabase): Promise<void> {
    return new Promise((resolve, reject) => {
      try {
        const tx = db.transaction(this.storeName, 'readwrite');
        const store = tx.objectStore(this.storeName);
        store.clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error('Failed to clear VFS IndexedDB store'));
        tx.onabort = () => reject(tx.error ?? new Error('VFS IndexedDB clear transaction aborted'));
      } catch (err) {
        reject(err);
      }
    });
  }

  private enqueuePersist(task: () => Promise<void>): Promise<void> {
    const next = this.dbQueue.then(async () => {
      try {
        await task();
      } catch (err) {
        this.recordError(err);
      }
    });
    this.dbQueue = next;
    return next;
  }

  public normalizePath(rawPath: string, allowTrailingSlash = false): string {
    if (typeof rawPath !== 'string') {
      throw new Error('Invalid VFS path: path must be a string');
    }
    const trimmed = rawPath.trim();
    if (!trimmed) {
      throw new Error('Invalid VFS path: path cannot be empty');
    }
    if (trimmed.includes('\0')) {
      throw new Error('Invalid VFS path: null bytes are not allowed');
    }
    if (trimmed.startsWith('/') || trimmed.startsWith('\\')) {
      throw new Error('Invalid VFS path: leading slashes are not allowed');
    }
    if (/^[a-zA-Z]:/.test(trimmed)) {
      throw new Error('Invalid VFS path: drive prefixes are not allowed');
    }

    let normalized = trimmed.replace(/\\/g, '/');
    if (normalized.endsWith('/')) {
      if (!allowTrailingSlash) {
        throw new Error('Invalid VFS path: file path cannot end with a slash');
      }
      normalized = normalized.replace(/\/+$/, '');
      if (!normalized) {
        throw new Error('Invalid VFS path: path cannot be empty');
      }
    }

    const rawSegments = normalized.split('/');
    const cleanSegments: string[] = [];

    for (const seg of rawSegments) {
      if (seg === '..') {
        throw new Error('Path traversal detected');
      }
      if (seg === '' || seg === '.') {
        continue;
      }
      cleanSegments.push(seg);
    }

    if (cleanSegments.length === 0) {
      throw new Error('Invalid VFS path: path cannot be empty');
    }

    return cleanSegments.join('/');
  }

  private ensureParentDirectories(normalizedPath: string, now: number): VFSNode[] {
    const segments = normalizedPath.split('/');
    const created: VFSNode[] = [];
    for (let i = 1; i < segments.length; i++) {
      const dirPath = segments.slice(0, i).join('/');
      const existing = this.nodes.get(dirPath);
      if (existing) {
        if (existing.type !== 'directory') {
          throw new Error(`Cannot create directory "${dirPath}": a file already exists at this path`);
        }
        continue;
      }
      const dirNode: VFSNode = {
        path: dirPath,
        content: '',
        type: 'directory',
        updatedAt: now
      };
      this.nodes.set(dirPath, dirNode);
      this.dirtyPaths.add(dirPath);
      this.deletedPaths.delete(dirPath);
      created.push(dirNode);
    }
    return created;
  }

  public mkdir(path: string): void {
    const normalized = this.normalizePath(path, true);
    const now = Date.now();
    const createdDirs = this.ensureParentDirectories(normalized, now);

    const existing = this.nodes.get(normalized);
    if (existing) {
      if (existing.type !== 'directory') {
        throw new Error(`Cannot create directory "${normalized}": a file already exists at this path`);
      }
      return;
    }

    const dirNode: VFSNode = {
      path: normalized,
      content: '',
      type: 'directory',
      updatedAt: now
    };
    this.nodes.set(normalized, dirNode);
    this.dirtyPaths.add(normalized);
    this.deletedPaths.delete(normalized);

    const toPersist = [...createdDirs, dirNode];
    void this.enqueuePersist(async () => {
      if (this.db) {
        await this.putNodesToDB(this.db, toPersist);
      }
    });
  }

  public async mkdirAsync(path: string): Promise<void> {
    await this.ready;
    this.mkdir(path);
    await this.flush();
  }

  public write(path: string, content: string): void {
    const normalized = this.normalizePath(path, false);
    const existing = this.nodes.get(normalized);
    if (existing?.type === 'directory') {
      throw new Error(`Cannot overwrite directory "${normalized}" with a file`);
    }

    const now = Date.now();
    const createdDirs = this.ensureParentDirectories(normalized, now);
    const node: VFSNode = {
      path: normalized,
      content: String(content),
      type: 'file',
      updatedAt: now
    };
    this.nodes.set(normalized, node);
    this.dirtyPaths.add(normalized);
    this.deletedPaths.delete(normalized);

    const toPersist = [...createdDirs, node];
    void this.enqueuePersist(async () => {
      if (this.db) {
        await this.putNodesToDB(this.db, toPersist);
      }
    });
  }

  public async writeAsync(path: string, content: string): Promise<void> {
    await this.ready;
    this.write(path, content);
    await this.flush();
  }

  public read(path: string): string | null {
    const normalized = this.normalizePath(path, false);
    const node = this.nodes.get(normalized);
    if (!node || node.type !== 'file') {
      return null;
    }
    return node.content;
  }

  public async readAsync(path: string): Promise<string | null> {
    await this.ready;
    return this.read(path);
  }

  public stat(path: string): VFSNode | null {
    const normalized = this.normalizePath(path, true);
    const node = this.nodes.get(normalized);
    return node ? { ...node } : null;
  }

  public exists(path: string): boolean {
    const normalized = this.normalizePath(path, true);
    return this.nodes.has(normalized);
  }

  public delete(path: string, options?: { recursive?: boolean }): void {
    const normalized = this.normalizePath(path, true);
    const existing = this.nodes.get(normalized);
    if (!existing) {
      return;
    }

    const pathsToDelete: string[] = [];
    if (existing.type === 'directory') {
      const childPrefix = `${normalized}/`;
      const descendants = Array.from(this.nodes.keys()).filter((p) => p.startsWith(childPrefix));
      if (descendants.length > 0 && !options?.recursive) {
        throw new Error(`Directory is not empty: ${normalized}`);
      }
      pathsToDelete.push(...descendants, normalized);
    } else {
      pathsToDelete.push(normalized);
    }

    for (const p of pathsToDelete) {
      this.nodes.delete(p);
      this.dirtyPaths.delete(p);
      this.deletedPaths.add(p);
    }

    void this.enqueuePersist(async () => {
      if (this.db) {
        await this.deletePathsFromDB(this.db, pathsToDelete);
      }
    });
  }

  public async deleteAsync(path: string, options?: { recursive?: boolean }): Promise<void> {
    await this.ready;
    this.delete(path, options);
    await this.flush();
  }

  public list(prefix?: string): VFSNode[] {
    if (prefix !== undefined) {
      const normalizedPrefix = this.normalizePath(prefix, true);
      const childPrefix = `${normalizedPrefix}/`;
      return Array.from(this.nodes.values())
        .filter((node) => node.path.startsWith(childPrefix))
        .map((node) => ({ ...node }))
        .sort((a, b) => a.path.localeCompare(b.path));
    }

    return Array.from(this.nodes.values())
      .map((node) => ({ ...node }))
      .sort((a, b) => a.path.localeCompare(b.path));
  }

  public async listAsync(prefix?: string): Promise<VFSNode[]> {
    await this.ready;
    return this.list(prefix);
  }

  public clear(): void {
    this.nodes.clear();
    this.dirtyPaths.clear();
    this.deletedPaths.clear();
    this.clearedBeforeHydration = true;

    void this.enqueuePersist(async () => {
      if (this.db) {
        await this.clearDB(this.db);
      }
    });
  }

  public async clearAsync(): Promise<void> {
    await this.ready;
    this.clear();
    await this.flush();
  }

  public async flush(): Promise<void> {
    await this.ready;
    await this.dbQueue;
  }

  public close(): void {
    if (this.db) {
      this.db.close();
      this.db = null;
    }
  }
}

