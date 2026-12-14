export interface RecentFileRecord {
  id: string;
  name: string;
  type: string;
  size: number;
  lastOpened: number;
  buffer: ArrayBuffer;
}

export const MAX_HISTORY_FILE_BYTES = 15 * 1024 * 1024; // 15 MB

const DB_NAME = "bacaberkas-db";
const DB_VERSION = 1;
const STORE_NAME = "recentFiles";
const MAX_RECENT = 5;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB tidak tersedia."));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "id" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error("Gagal membuka IndexedDB."));
  });
}

export async function getRecentFiles(): Promise<RecentFileRecord[]> {
  try {
    const db = await openDb();
    return await new Promise<RecentFileRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const list = (req.result as RecentFileRecord[]) ?? [];
        list.sort((a, b) => b.lastOpened - a.lastOpened);
        resolve(list.slice(0, MAX_RECENT));
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function saveRecentFile(
  file: File
): Promise<{ saved: boolean; reason?: "too_large" | "error" }> {
  if (file.size > MAX_HISTORY_FILE_BYTES) {
    return { saved: false, reason: "too_large" };
  }

  try {
    const buffer = await file.arrayBuffer();
    const id = `${file.name}::${file.size}`;
    const record: RecentFileRecord = {
      id,
      name: file.name,
      type: file.type,
      size: file.size,
      lastOpened: Date.now(),
      buffer,
    };

    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      try {
        const tx = db.transaction(STORE_NAME, "readwrite");
        const store = tx.objectStore(STORE_NAME);
        store.put(record);
        const allReq = store.getAll();
        allReq.onsuccess = () => {
          const list = (allReq.result as RecentFileRecord[]) ?? [];
          list.sort((a, b) => b.lastOpened - a.lastOpened);
          for (const extra of list.slice(MAX_RECENT)) {
            store.delete(extra.id);
          }
        };
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error ?? new Error("Transaksi dibatalkan"));
      } catch (err) {
        reject(err);
      }
    });
    return { saved: true };
  } catch {
    // Gracefully ignore QuotaExceededError or private-mode IndexedDB limits
    return { saved: false, reason: "error" };
  }
}

export async function clearRecentFiles(): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Ignore errors
  }
}

export function recordToFile(record: RecentFileRecord): File {
  return new File([record.buffer], record.name, {
    type: record.type || "application/octet-stream",
    lastModified: record.lastOpened,
  });
}
