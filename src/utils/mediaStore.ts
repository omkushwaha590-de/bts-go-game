const DB_NAME = 'army_radar_media_store_v1';
const STORE_NAME = 'media_items';
const DB_VERSION = 1;

const memoryCache = new Map<string, string | Blob>();

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is not supported'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error('Failed to open IndexedDB'));
  });
}

export async function preloadAllMedia(): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.openCursor();
      req.onsuccess = () => {
        const cursor = req.result;
        if (cursor) {
          memoryCache.set(String(cursor.key), cursor.value as string | Blob);
          cursor.continue();
        } else {
          db.close();
          resolve();
        }
      };
      req.onerror = () => {
        db.close();
        resolve();
      };
    });
  } catch {
    // Ignore preload errors in restricted contexts
  }
}

export function getCachedMedia<T = string | Blob>(key: string): T | null {
  return (memoryCache.get(key) as T | undefined) ?? null;
}

export async function saveMedia(key: string, value: string | Blob): Promise<void> {
  memoryCache.set(key, value);
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(value, key);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('Failed to save media'));
    };
  });
}

export async function getMedia<T = string | Blob>(key: string): Promise<T | null> {
  const cached = memoryCache.get(key);
  if (cached !== undefined) {
    return cached as T;
  }

  try {
    const db = await openDb();
    return await new Promise<T | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () => {
        db.close();
        const val = (req.result as T | undefined) ?? null;
        if (val !== null) {
          memoryCache.set(key, val as unknown as string | Blob);
        }
        resolve(val);
      };
      req.onerror = () => {
        db.close();
        reject(req.error);
      };
    });
  } catch {
    return null;
  }
}

export async function deleteMedia(key: string): Promise<void> {
  memoryCache.delete(key);
  try {
    const db = await openDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(key);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    });
  } catch {
    // Ignore cleanup errors
  }
}
