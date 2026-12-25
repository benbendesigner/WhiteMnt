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
  /** An existing draft picked on the phone; the photos go onto it instead of a new one. */
  target?: { id: number; title: string; photos: number };
  /** Where the site says the photos went, if not the picked draft (it was published or deleted). */
  landed?: { id: number; title: string; rerouted?: string; before?: number };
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

/*
 * Pictures are stored as plain bytes, not Blobs. Safari on iPhone has had a
 * run of bugs storing Blobs in IndexedDB (WebKit 188438, 198278, 268037,
 * 292142), and writing back a Blob that was just read out of the database is
 * the riskiest case. Rows saved by the first version still hold Blobs; they
 * read back the same way and are rewritten as bytes the next time they're saved.
 */
type Stored = { bytes: ArrayBuffer; type: string };
const isStored = (v: unknown): v is Stored => !!v && typeof v === "object" && "bytes" in v && "type" in v;
const fromStore = (v: unknown): Blob | undefined =>
  v instanceof Blob ? v : isStored(v) ? new Blob([v.bytes], { type: v.type }) : undefined;
async function toStore(b: Blob | undefined): Promise<Stored | undefined> {
  return b ? { bytes: await b.arrayBuffer(), type: b.type || "image/jpeg" } : undefined;
}

type Raw = Record<string, unknown>;
const readMachine = (r: Raw | undefined) => (r ? ({ ...r, thumb: fromStore(r.thumb) } as QueuedMachine) : undefined);
const readPhoto = (r: Raw) => ({ ...r, blob: fromStore(r.blob), thumb: fromStore(r.thumb) }) as QueuedPhoto;

export const machines = {
  all: async () => (await run<Raw[]>("machines", "readonly", (s) => s.getAll())).map((r) => readMachine(r)!),
  get: async (id: string) => readMachine(await run<Raw | undefined>("machines", "readonly", (s) => s.get(id))),
  put: async (m: QueuedMachine) => {
    const row = { ...m, thumb: await toStore(m.thumb) }; // read the bytes before the transaction opens
    return run("machines", "readwrite", (s) => void s.put(row));
  },
  remove: (id: string) => run("machines", "readwrite", (s) => void s.delete(id)),
};

export const photos = {
  all: async () => (await run<Raw[]>("photos", "readonly", (s) => s.getAll())).map(readPhoto),
  put: async (p: QueuedPhoto) => {
    const row = { ...p, blob: await toStore(p.blob), thumb: await toStore(p.thumb) };
    return run("photos", "readwrite", (s) => void s.put(row));
  },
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

const TIMEOUT_MS = 20000;

function inTime<T>(p: Promise<T>, what: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`${what} took too long`)), TIMEOUT_MS);
    p.then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
  });
}

function draw(source: CanvasImageSource, w: number, h: number, max: number, quality: number): Promise<Blob> {
  const scale = Math.min(1, max / Math.max(w, h));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This phone ran out of memory for the photo");
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  const out = new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Couldn't shrink that photo"))), "image/jpeg", quality)
  );
  return out.finally(() => { canvas.width = canvas.height = 0; }); // hand the memory back right away on iOS
}

/**
 * Make the upload copy (at most 2400 px) and the small list picture from one
 * read of the photo. Reading a 12 MP photo twice at once can use enough memory
 * for iOS to reload the page. If shrinking fails or stalls, the original photo
 * is kept as is, so a shot is never lost to this step.
 */
export async function prepare(file: Blob): Promise<{ blob: Blob; thumb: Blob }> {
  try {
    return await inTime(
      (async () => {
        let source: ImageBitmap | HTMLImageElement;
        let url: string | null = null;
        try {
          source = await createImageBitmap(file, { imageOrientation: "from-image" });
        } catch {
          url = URL.createObjectURL(file);
          source = await new Promise<HTMLImageElement>((resolve, reject) => {
            const img = new Image();
            img.onload = () => resolve(img);
            img.onerror = () => reject(new Error("Couldn't read that photo"));
            img.src = url!;
          });
        }
        try {
          const w = source.width, h = source.height;
          const blob = await draw(source, w, h, 2400, 0.85);
          const thumb = await draw(source, w, h, 240, 0.7);
          return { blob, thumb };
        } finally {
          if ("close" in source) source.close();
          if (url) URL.revokeObjectURL(url);
        }
      })(),
      "Shrinking the photo"
    );
  } catch {
    return { blob: file, thumb: file };
  }
}
