/**
 * Photos waiting on the phone, kept in IndexedDB so they survive a lost
 * signal, a closed app or a restart. A photo is deleted from here only
 * after the site replies that it's saved on the listing.
 */

export type QueuedMachine = {
  id: string; // capture id, one per machine shot
  startedAt: number;
  note: string;
  noPlate: boolean;
  done: boolean;
  taken: number; // photos taken
  sent: number; // photos the site has confirmed
  thumb?: Blob; // small picture for the list, kept after the photos send
  noteSent?: boolean; // the note has reached the draft
};

export type QueuedPhoto = {
  id: string;
  machineId: string;
  index: number;
  role: "nameplate" | null;
  takenAt: number;
  blob: Blob;
  thumb: Blob;
  status: "queued" | "failed";
  tries: number;
  error?: string;
};

const DB = "cp-capture";
let dbp: Promise<IDBDatabase> | null = null;

function db(): Promise<IDBDatabase> {
  if (!dbp) {
    dbp = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB, 1);
      req.onupgradeneeded = () => {
        const d = req.result;
        d.createObjectStore("machines", { keyPath: "id" });
        d.createObjectStore("photos", { keyPath: "id" }).createIndex("machineId", "machineId");
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return dbp;
}

async function run<T>(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T> {
  const d = await db();
  return new Promise((resolve, reject) => {
    const tx = d.transaction(store, mode);
    const r = fn(tx.objectStore(store));
    tx.oncomplete = () => resolve(r ? (r.result as T) : (undefined as T));
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export const machines = {
  all: () => run<QueuedMachine[]>("machines", "readonly", (s) => s.getAll()),
  get: (id: string) => run<QueuedMachine | undefined>("machines", "readonly", (s) => s.get(id)),
  put: (m: QueuedMachine) => run("machines", "readwrite", (s) => void s.put(m)),
  remove: (id: string) => run("machines", "readwrite", (s) => void s.delete(id)),
};

export const photos = {
  all: () => run<QueuedPhoto[]>("photos", "readonly", (s) => s.getAll()),
  put: (p: QueuedPhoto) => run("photos", "readwrite", (s) => void s.put(p)),
  remove: (id: string) => run("photos", "readwrite", (s) => void s.delete(id)),
};

/** Ask the browser not to clear this storage when space runs low. */
export async function keepStorage(): Promise<void> {
  try {
    await navigator.storage?.persist?.();
  } catch {
    /* not supported */
  }
}

/** Shrink a camera photo to a JPEG at most `max` px on its long side. */
export async function shrink(file: Blob, max = 2400, quality = 0.85): Promise<Blob> {
  let source: ImageBitmap | HTMLImageElement;
  try {
    source = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    source = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("Couldn't read that photo"));
      img.src = URL.createObjectURL(file);
    });
  }
  const w = source.width, h = source.height;
  const scale = Math.min(1, max / Math.max(w, h));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  canvas.getContext("2d")!.drawImage(source, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Couldn't shrink that photo"))), "image/jpeg", quality)
  );
}
