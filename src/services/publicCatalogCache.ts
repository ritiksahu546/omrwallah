/**
 * Browser persistent cache strictly for PUBLIC published CMS catalog data
 * (categories, exams, slim paper/mock lists, individual full papers, public question bank, settings).
 *
 * Uses IndexedDB as the primary store (handles large paper payloads without hitting
 * localStorage's ~5 MB limit) with graceful localStorage/no-op fallback.
 *
 * NEVER store private student records (results, saved sheets, attempts, bookmarks, profiles) here.
 */

const IDB_NAME = 'omrwallah_public_catalog_v1';
const IDB_STORE = 'entries';
const IDB_VERSION = 1;

export interface PublicCacheRecord<T = unknown> {
  key: string;
  value: T;
  version: number;
  syncedAt: number;
}

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openPublicCacheDB(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase | null>((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE, { keyPath: 'key' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });

  return dbPromise;
}

export async function readPublicCacheEntry<T>(key: string): Promise<PublicCacheRecord<T> | null> {
  const db = await openPublicCacheDB();
  if (db) {
    try {
      return await new Promise<PublicCacheRecord<T> | null>((resolve) => {
        const tx = db.transaction(IDB_STORE, 'readonly');
        const store = tx.objectStore(IDB_STORE);
        const req = store.get(key);
        req.onsuccess = () => resolve((req.result as PublicCacheRecord<T>) || null);
        req.onerror = () => resolve(null);
      });
    } catch {
      // Fall through to localStorage fallback
    }
  }

  if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
    try {
      const raw = localStorage.getItem(`ow_pubcache_${key}`);
      if (!raw) return null;
      return JSON.parse(raw) as PublicCacheRecord<T>;
    } catch {
      return null;
    }
  }

  return null;
}

export async function writePublicCacheEntry<T>(
  key: string,
  value: T,
  version: number,
  syncedAt = Date.now()
): Promise<boolean> {
  const record: PublicCacheRecord<T> = { key, value, version, syncedAt };
  const db = await openPublicCacheDB();
  if (db) {
    try {
      const saved = await new Promise<boolean>((resolve) => {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        const store = tx.objectStore(IDB_STORE);
        const req = store.put(record);
        req.onsuccess = () => resolve(true);
        req.onerror = () => resolve(false);
      });
      if (saved) return true;
    } catch {
      // Fall through to localStorage fallback
    }
  }

  if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(`ow_pubcache_${key}`, JSON.stringify(record));
      return true;
    } catch {
      return false;
    }
  }

  return false;
}

export async function deletePublicCacheEntry(key: string): Promise<void> {
  const db = await openPublicCacheDB();
  if (db) {
    try {
      await new Promise<void>((resolve) => {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        const store = tx.objectStore(IDB_STORE);
        const req = store.delete(key);
        req.onsuccess = () => resolve();
        req.onerror = () => resolve();
      });
    } catch {
      // Ignore cleanup errors
    }
  }
  if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
    try {
      localStorage.removeItem(`ow_pubcache_${key}`);
    } catch {
      // Ignore
    }
  }
}

export async function clearAllPublicCacheEntries(): Promise<void> {
  const db = await openPublicCacheDB();
  if (db) {
    try {
      await new Promise<void>((resolve) => {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        const store = tx.objectStore(IDB_STORE);
        const req = store.clear();
        req.onsuccess = () => resolve();
        req.onerror = () => resolve();
      });
    } catch {
      // Ignore cleanup errors
    }
  }
  if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
    try {
      const toRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith('ow_pubcache_')) toRemove.push(k);
      }
      toRemove.forEach((k) => localStorage.removeItem(k));
    } catch {
      // Ignore
    }
  }
}
