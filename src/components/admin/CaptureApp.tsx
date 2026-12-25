"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CameraIcon, ImagePlusIcon, RotateCwIcon, ChevronLeftIcon } from "lucide-react";
import {
  keepStorage,
  machines as machineStore,
  photos as photoStore,
  prepare,
  type QueuedMachine,
  type QueuedPhoto,
} from "@/lib/capture-queue";
import { cn } from "@/lib/utils";
import InAppCamera from "./InAppCamera";

const MAX_TRIES = 3;
const HOLD_MS = 6000; // a new photo waits this long, so the last shot can still be deleted
const KEEP_SENT_MS = 3 * 24 * 60 * 60 * 1000; // sent machines stay listed for 3 days

type Row = QueuedMachine & { waiting: QueuedPhoto[] };

/** "1 photo", "3 photos" as one string, so no space can go missing in the markup. */
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

// The machine being shot, so a page reload (iOS can reload a Home Screen app
// after the camera) comes back to the same machine.
const CURRENT_KEY = "cp-capture-current";

/** What to show when saving on the phone fails. */
function saveProblem(err: unknown): string {
  const why = err instanceof Error && err.message ? ` (${err.message})` : "";
  return `That didn't save on this phone${why}. Photos saved earlier are safe. Try again, and if it keeps happening, close the app and reopen it.`;
}

// Object URLs for the small pictures, made once per blob.
const urls = new Map<string, string>();
function blobUrl(key: string, blob: Blob): string {
  let u = urls.get(key);
  if (!u) {
    u = URL.createObjectURL(blob);
    urls.set(key, u);
  }
  return u;
}
const thumbUrl = (p: QueuedPhoto) => blobUrl(p.id, p.thumb);
const machineThumb = (m: Row) => (m.thumb ? blobUrl(`m-${m.id}-${m.thumb.size}`, m.thumb) : undefined);

/**
 * Phone capture: New machine, nameplate first, more photos, Done. Each photo
 * is saved on the phone at once and sent from there in the background of
 * this page, oldest first. The phone's copy goes only when the site says the
 * photo is saved on that machine's draft listing.
 */
export default function CaptureApp() {
  const [rows, setRows] = useState<Row[]>([]);
  const [current, setCurrentState] = useState<string | null>(null);
  const [online, setOnline] = useState(() => (typeof navigator === "undefined" ? true : navigator.onLine));
  const [signedOut, setSignedOut] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [camera, setCamera] = useState(false);
  const [cameraFailed, setCameraFailed] = useState(false);
  const [lastShot, setLastShot] = useState<{ id: string; machineId: string; index: number; url: string } | null>(null);
  const camRef = useRef<HTMLInputElement>(null);
  const libRef = useRef<HTMLInputElement>(null);
  const pumping = useRef(false);

  const setCurrent = useCallback((id: string | null) => {
    setCurrentState(id);
    try {
      if (id) localStorage.setItem(CURRENT_KEY, id);
      else localStorage.removeItem(CURRENT_KEY);
    } catch {
      /* private mode */
    }
  }, []);

  /** Run a tap's work; if saving fails, say so instead of doing nothing. */
  async function guard(work: () => Promise<void>): Promise<boolean> {
    setProblem(null);
    try {
      await work();
      return true;
    } catch (err) {
      setProblem(saveProblem(err));
      return false;
    }
  }

  const refresh = useCallback(async () => {
    const [ms, ps] = await Promise.all([machineStore.all(), photoStore.all()]);
    const now = Date.now();
    const keep: Row[] = [];
    for (const m of ms.sort((a, b) => a.startedAt - b.startedAt)) {
      const waiting = ps.filter((p) => p.machineId === m.id).sort((a, b) => a.index - b.index);
      if (m.done && !waiting.length && now - m.startedAt > KEEP_SENT_MS) {
        await machineStore.remove(m.id);
        continue;
      }
      keep.push({ ...m, waiting });
    }
    setRows(keep);
  }, []);

  const pump = useCallback(async () => {
    if (pumping.current) return;
    pumping.current = true;
    try {
      for (;;) {
        if (!navigator.onLine) break;
        const [ms, ps] = await Promise.all([machineStore.all(), photoStore.all()]);
        const order = new Map(ms.map((m) => [m.id, m.startedAt]));
        const fresh = ps.filter((p) => p.status === "queued" && Date.now() - p.takenAt < HOLD_MS);
        if (fresh.length) setTimeout(() => pump(), HOLD_MS);
        const next = ps
          .filter((p) => p.status === "queued" && Date.now() - p.takenAt >= HOLD_MS)
          .sort((a, b) => (order.get(a.machineId) ?? 0) - (order.get(b.machineId) ?? 0) || a.index - b.index)[0];
        if (!next) {
          // Photos are all in; send any note typed after they went.
          const noteOwed = ms.find((x) => x.done && x.note && !x.noteSent && x.sent > 0);
          if (!noteOwed) break;
          const nf = new FormData();
          nf.append("captureId", noteOwed.id);
          nf.append("note", noteOwed.note);
          nf.append("takenAt", String(noteOwed.startedAt));
          let nr: Response;
          try {
            nr = await fetch("/api/capture", { method: "POST", body: nf, credentials: "same-origin" });
          } catch {
            break;
          }
          if (nr.status === 401 || nr.redirected) { setSignedOut(true); break; }
          if (!nr.ok) break; // try again next time the app opens or the signal returns
          await machineStore.put({ ...noteOwed, noteSent: true });
          continue;
        }
        const m = ms.find((x) => x.id === next.machineId);

        const fd = new FormData();
        fd.append("captureId", next.machineId);
        fd.append("photoId", next.id);
        fd.append("index", String(next.index));
        if (next.role) fd.append("role", next.role);
        fd.append("takenAt", String(m?.startedAt ?? next.takenAt));
        if (m?.note) fd.append("note", m.note);
        fd.append("file", next.blob, `${next.id}.jpg`);

        let res: Response;
        try {
          res = await fetch("/api/capture", { method: "POST", body: fd, credentials: "same-origin" });
        } catch {
          break; // no connection: leave it queued for the next try
        }
        if (res.status === 401 || res.redirected) {
          setSignedOut(true);
          break;
        }
        setSignedOut(false);
        const body = await res.json().catch(() => ({}));
        if (res.ok && body.saved) {
          await photoStore.remove(next.id);
          // The photo is on the draft now. If updating the count fails, keep
          // sending; the count is put right when the app next opens.
          if (m) {
            await machineStore
              .put({ ...m, sent: m.sent + 1, noteSent: m.noteSent || (!!m.note && m.done) })
              .catch(() => undefined);
          }
        } else {
          const tries = next.tries + 1;
          await photoStore.put({
            ...next,
            tries,
            status: tries >= MAX_TRIES ? "failed" : "queued",
            error: body.error ?? `The site answered ${res.status}`,
          });
          if (tries < MAX_TRIES) await new Promise((r) => setTimeout(r, 1500 * tries));
        }
        await refresh();
      }
    } catch (err) {
      setProblem(saveProblem(err)); // photos stay queued on the phone
    } finally {
      pumping.current = false;
      await refresh().catch(() => undefined);
    }
  }, [refresh]);

  useEffect(() => {
    keepStorage();
    (async () => {
      try {
        // Opening the app gives photos that stopped earlier another go.
        const ps = await photoStore.all();
        for (const p of ps) {
          if (p.status === "failed") await photoStore.put({ ...p, status: "queued", tries: 0 });
        }
        // Put right a count that didn't save: with nothing left waiting, every photo taken has sent.
        for (const m of await machineStore.all()) {
          if (m.sent < m.taken && !ps.some((p) => p.machineId === m.id)) {
            await machineStore.put({ ...m, sent: m.taken });
          }
        }
        await refresh();
        // Back to the machine that was being shot, if the page reloaded mid-shoot.
        const open = localStorage.getItem(CURRENT_KEY);
        const m = open ? await machineStore.get(open) : undefined;
        setCurrent(m && !m.done ? m.id : null);
      } catch (err) {
        setProblem(saveProblem(err));
      }
      pump();
    })();
    const on = () => { setOnline(true); pump(); };
    const off = () => setOnline(false);
    const vis = () => { if (document.visibilityState === "visible") pump(); };
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    document.addEventListener("visibilitychange", vis);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
      document.removeEventListener("visibilitychange", vis);
    };
  }, [refresh, pump, setCurrent]);

  async function newMachine() {
    await guard(async () => {
    const m: QueuedMachine = {
      id: crypto.randomUUID(),
      startedAt: Date.now(),
      note: "",
      noPlate: false,
      done: false,
      taken: 0,
      sent: 0,
    };
    await machineStore.put(m);
    await refresh();
    setCurrent(m.id);
    });
  }

  async function addFiles(files: FileList | null) {
    if (files?.length) await addBlobs(Array.from(files));
    if (camRef.current) camRef.current.value = "";
    if (libRef.current) libRef.current.value = "";
  }

  async function addBlobs(files: Blob[]) {
    if (!files.length || !current) return;
    setBusy(true);
    setProblem(null);
    try {
      // iOS hands over one camera photo per tap, so read each one as it comes.
      for (const file of files) {
        const m = await machineStore.get(current);
        if (!m) return;
        const index = m.taken;
        const { blob, thumb } = await prepare(file);
        const id = crypto.randomUUID();
        await photoStore.put({
          id,
          machineId: m.id,
          index,
          role: index === 0 && !m.noPlate ? "nameplate" : null,
          takenAt: Date.now(),
          blob,
          thumb,
          status: "queued",
          tries: 0,
        });
        // List picture: the first photo that isn't the nameplate, if there is one.
        const listThumb = !m.thumb || (index === 1 && !m.noPlate) ? thumb : m.thumb;
        await machineStore.put({ ...m, taken: index + 1, thumb: listThumb });
        setLastShot({ id, machineId: m.id, index, url: URL.createObjectURL(thumb) });
      }
    } catch (err) {
      setProblem(saveProblem(err));
    } finally {
      setBusy(false);
      await refresh().catch(() => undefined);
      pump();
    }
  }

  async function deleteLast() {
    await guard(async () => {
    if (!lastShot) return;
    const m = await machineStore.get(lastShot.machineId);
    const still = (await photoStore.all()).some((p) => p.id === lastShot.id);
    if (!m || !still) return;
    await photoStore.remove(lastShot.id);
    if (m.taken === lastShot.index + 1) await machineStore.put({ ...m, taken: m.taken - 1 });
    setLastShot(null);
    await refresh();
    });
  }

  function update(id: string, change: Partial<QueuedMachine>): Promise<boolean> {
    return guard(async () => {
      const m = await machineStore.get(id);
      if (!m) throw new Error("this machine isn't on the phone any more");
      await machineStore.put({ ...m, ...change });
      await refresh();
    });
  }

  async function finish(m: Row) {
    const note = (document.getElementById("note") as HTMLInputElement | null)?.value ?? m.note;
    if (await update(m.id, { done: true, note })) {
      setCurrent(null);
      pump();
    }
  }

  async function retry(m: Row) {
    await guard(async () => {
      for (const p of m.waiting) if (p.status === "failed") await photoStore.put({ ...p, status: "queued", tries: 0 });
      await refresh();
    });
    pump();
  }

  const waitingTotal = rows.reduce((n, r) => n + r.waiting.length, 0);
  const sendingTotal = rows.reduce((n, r) => n + r.waiting.filter((p) => p.status === "queued").length, 0);
  const cur = rows.find((r) => r.id === current);

  return (
    <div className="mx-auto flex min-h-[100dvh] max-w-md flex-col px-4 pt-[max(env(safe-area-inset-top),16px)] pb-[max(env(safe-area-inset-bottom),16px)]">
      <input ref={camRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => addFiles(e.target.files)} />
      <input ref={libRef} type="file" accept="image/*" multiple hidden onChange={(e) => addFiles(e.target.files)} />

      {camera && cur && (
        <InAppCamera
          count={cur.taken}
          last={lastShot && lastShot.machineId === cur.id ? { url: lastShot.url, canDelete: cur.waiting.some((p) => p.id === lastShot.id) } : null}
          onShot={(b) => addBlobs([b])}
          onDeleteLast={deleteLast}
          onClose={() => setCamera(false)}
          onUnavailable={() => {
            setCamera(false);
            setCameraFailed(true);
            setProblem("The app's camera didn't open, so Take photos uses the iPhone camera.");
          }}
        />
      )}

      {signedOut && (
        <a href="/admin/login?callbackUrl=/admin/capture" className="mb-3 rounded-xl bg-amber-100 px-4 py-3 text-sm font-semibold text-amber-950">
          {`You're signed out. Sign in again to send ${plural(waitingTotal, "photo", "photos")}. They're safe on this phone.`}
        </a>
      )}

      {problem && (
        <p role="alert" className="mb-3 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-900">
          {problem}
        </p>
      )}

      {!cur ? (
        <>
          <header className="mb-4 flex items-center justify-between">
            <h1 className="text-xl font-bold">Capture</h1>
            <a href="/admin" className="text-sm font-semibold text-muted-foreground">Admin</a>
          </header>

          {!online && waitingTotal > 0 && (
            <p className="mb-3 rounded-xl bg-amber-100 px-4 py-3 text-sm text-amber-950">
              {`No signal. ${plural(waitingTotal, "photo is", "photos are")} saved on this phone and will send when you're back online with this app open.`}
            </p>
          )}
          {online && sendingTotal > 0 && !signedOut && (
            <p className="mb-3 rounded-xl bg-primary-soft px-4 py-3 text-sm text-foreground">
              {`Sending ${plural(sendingTotal, "photo", "photos")}. Keep this app open, and don't delete it from your Home Screen until they've sent.`}
            </p>
          )}

          <button onClick={newMachine} className="min-h-14 w-full rounded-2xl bg-primary text-lg font-bold text-primary-foreground">
            + New machine
          </button>

          <h2 className="mt-6 mb-2 text-sm font-semibold text-muted-foreground">Recent machines</h2>
          {!rows.length && <p className="text-sm text-muted-foreground">Nothing yet. Tap New machine when you&apos;re at the first one.</p>}
          <ul className="space-y-2">
            {[...rows].reverse().map((r, i) => {
              const failed = r.waiting.filter((p) => p.status === "failed");
              const pct = r.taken ? Math.round((r.sent / r.taken) * 100) : 0;
              return (
                <li key={r.id} className="rounded-2xl border border-border bg-card p-3">
                  <div className="flex items-center gap-3">
                    <span className="size-12 shrink-0 overflow-hidden rounded-lg bg-muted">
                      {r.thumb && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={machineThumb(r)} alt="" className="size-full object-cover" />
                      )}
                    </span>
                    <button className="min-w-0 flex-1 text-left" onClick={() => !r.done && setCurrent(r.id)} disabled={r.done}>
                      <span className="block font-semibold">Machine {rows.length - i}</span>
                      <span className="block text-xs text-muted-foreground">
                        {`${r.sent} of ${r.taken} sent · ${new Date(r.startedAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}${r.done ? "" : " · still shooting"}`}
                      </span>
                      <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-muted">
                        <span className="block h-full bg-primary" style={{ width: `${pct}%` }} />
                      </span>
                    </button>
                    <StatusChip row={r} online={online} />
                  </div>
                  {failed.length > 0 && (
                    <div className="mt-2 flex items-center justify-between gap-2 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-900">
                      <span>{`${failed.length} didn't send (${failed[0].error}). Still on this phone.`}</span>
                      <button onClick={() => retry(r)} className="flex shrink-0 items-center gap-1 font-semibold">
                        <RotateCwIcon className="size-4" /> Retry
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          <p className="mt-auto pt-6 text-center text-xs text-muted-foreground">
            Each machine arrives in Listings as a draft, with its nameplate marked.
          </p>
        </>
      ) : (
        <>
          <header className="mb-3 flex items-center justify-between">
            <button onClick={() => setCurrent(null)} className="flex items-center gap-1 text-sm font-semibold">
              <ChevronLeftIcon className="size-4" /> Back
            </button>
            <h1 className="text-lg font-bold">Machine {rows.findIndex((r) => r.id === cur.id) + 1}</h1>
            <span className="w-12" />
          </header>

          <div className="rounded-2xl bg-muted/60 px-4 py-5 text-center">
            <p className="text-lg font-bold">{cur.taken === 0 && !cur.noPlate ? "Nameplate first" : "Now the rest of it"}</p>
            <p className="text-sm text-muted-foreground">
              {cur.taken === 0 && !cur.noPlate
                ? "Get the whole plate in, close and sharp."
                : "Front, sides, controls and tooling. As many as you like."}
            </p>
          </div>

          {cur.taken > 0 && (
            <p className="mt-3 text-sm text-muted-foreground">
              {`${plural(cur.taken, "photo", "photos")} saved on this phone · ${cur.sent} sent`}
            </p>
          )}
          {cur.waiting.length > 0 && (
            <p className="mt-3 text-xs font-semibold text-muted-foreground">Not sent yet</p>
          )}
          {cur.waiting.length > 0 && (
            <div className="mt-1 grid grid-cols-4 gap-1.5">
              {cur.waiting.map((p) => (
                <span key={p.id} className="relative aspect-square overflow-hidden rounded-lg bg-muted">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={thumbUrl(p)} alt="" className="size-full object-cover" />
                  {p.role === "nameplate" && (
                    <span className="absolute top-1 left-1 rounded bg-white/90 px-1 text-[10px] font-bold text-black">Nameplate</span>
                  )}
                </span>
              ))}
            </div>
          )}

          <label className="mt-4 block text-sm font-semibold text-muted-foreground" htmlFor="note">
            Quick note for later (optional)
          </label>
          <input
            id="note"
            defaultValue={cur.note}
            onBlur={(e) => e.target.value !== cur.note && update(cur.id, { note: e.target.value, noteSent: false })}
            placeholder="e.g. runs, 2 applicators"
            className="mt-1 h-12 w-full rounded-xl border border-border bg-card px-3 text-base"
          />


          <div className="mt-auto space-y-2 pt-6">
            {cur.taken === 0 && !cur.noPlate ? (
              // Nameplates use the iPhone's own camera: its photos are sharper, for reading the text.
              <button
                onClick={() => camRef.current?.click()}
                disabled={busy}
                className="flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-primary text-lg font-bold text-primary-foreground disabled:opacity-60"
              >
                <CameraIcon className="size-5" />
                {busy ? "Saving…" : "Photo of nameplate"}
              </button>
            ) : (
              <>
                <button
                  onClick={() => (cameraFailed ? camRef.current?.click() : setCamera(true))}
                  disabled={busy}
                  className="flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-primary text-lg font-bold text-primary-foreground disabled:opacity-60"
                >
                  <CameraIcon className="size-5" />
                  {busy ? "Saving…" : "Take photos"}
                </button>
                {!cameraFailed && (
                  <button onClick={() => camRef.current?.click()} className="w-full py-1 text-sm text-muted-foreground">
                    Use the iPhone camera instead
                  </button>
                )}
              </>
            )}
            <div className="grid grid-cols-2 gap-2">
              <button onClick={() => libRef.current?.click()} disabled={busy} className="flex min-h-12 items-center justify-center gap-1.5 rounded-xl border border-border bg-card text-sm font-semibold">
                <ImagePlusIcon className="size-4" /> Add from Photos
              </button>
              <button
                onClick={() => finish(cur)}
                disabled={cur.taken === 0 || busy}
                className="min-h-12 rounded-xl border border-border bg-card text-sm font-semibold disabled:opacity-40"
              >
                Done with this machine
              </button>
            </div>
            {cur.taken === 0 && !cur.noPlate && (
              <button onClick={() => update(cur.id, { noPlate: true })} className="w-full py-2 text-sm text-muted-foreground">
                No nameplate on this one
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function StatusChip({ row, online }: { row: Row; online: boolean }) {
  const left = row.waiting.length;
  const failed = row.waiting.some((p) => p.status === "failed");
  const [label, tone] = failed
    ? ["Didn't send", "bg-red-100 text-red-900"]
    : left === 0 && row.done
      ? ["Sent", "bg-primary-soft text-primary"]
      : left === 0
        ? ["Shooting", "bg-amber-100 text-amber-900"]
        : online
          ? ["Sending", "bg-primary-soft text-primary"]
          : ["Waiting for signal", "bg-amber-100 text-amber-900"];
  return <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold", tone)}>{label}</span>;
}
