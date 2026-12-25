"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CameraIcon, ImagePlusIcon, RotateCwIcon, ChevronLeftIcon, SearchIcon, Trash2Icon, CheckIcon } from "lucide-react";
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
import type { DraftChoice } from "@/app/api/capture/drafts/route";

const MAX_TRIES = 3;
const HOLD_MS = 6000; // a new photo waits this long, so the last shot can still be deleted
const KEEP_SENT_MS = 3 * 24 * 60 * 60 * 1000; // sent machines stay listed for 3 days

type Row = QueuedMachine & { waiting: QueuedPhoto[] };

/** "1 photo", "3 photos" as one string, so no space can go missing in the markup. */
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

// The machine being shot, so a page reload (iOS can reload a Home Screen app
// after the camera) comes back to the same machine.
const CURRENT_KEY = "cp-capture-current";
// The last list of drafts, so a draft can still be picked with no signal.
const DRAFTS_KEY = "cp-capture-drafts";

type DraftList = { drafts: DraftChoice[]; at: number };

function cachedDrafts(): DraftList | null {
  try {
    const raw = localStorage.getItem(DRAFTS_KEY);
    return raw ? (JSON.parse(raw) as DraftList) : null;
  } catch {
    return null;
  }
}

const REROUTED: Record<string, string> = { published: "was published", sold: "was marked sold", deleted: "was deleted" };

/** The row's name: the picked draft's title, or "Machine 3" for a new one. */
const rowName = (r: QueuedMachine, n: number) => r.target?.title ?? `Machine ${n}`;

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
  const [picking, setPicking] = useState(false);
  const [draftList, setDraftList] = useState<DraftList | null>(null);
  const [draftsLoading, setDraftsLoading] = useState(false);
  const [draftsError, setDraftsError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const camRef = useRef<HTMLInputElement>(null);
  const libRef = useRef<HTMLInputElement>(null);
  const pumping = useRef(false);
  // Machines taken off this phone. A send already under way must not write one back.
  const removed = useRef(new Set<string>());
  const [removing, setRemoving] = useState<string | null>(null);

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
        const stored = await Promise.all([machineStore.all(), photoStore.all()]);
        const ms = stored[0].filter((m) => !removed.current.has(m.id));
        const ps = stored[1].filter((p) => !removed.current.has(p.machineId));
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
          if (noteOwed.target) nf.append("targetId", String(noteOwed.target.id));
          let nr: Response;
          try {
            nr = await fetch("/api/capture", { method: "POST", body: nf, credentials: "same-origin" });
          } catch {
            break;
          }
          if (nr.status === 401 || nr.redirected) { setSignedOut(true); break; }
          if (removed.current.has(noteOwed.id)) continue;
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
        if (m?.target) fd.append("targetId", String(m.target.id));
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
        if (removed.current.has(next.machineId)) continue;
        if (res.ok && body.saved) {
          await photoStore.remove(next.id);
          // The photo is on the draft now. If updating the count fails, keep
          // sending; the count is put right when the app next opens.
          if (m) {
            // If the picked draft was published or deleted, the site made a new
            // draft for these photos; remember which, to say so on the list.
            const landed =
              m.target && body.machineId && body.machineId !== m.target.id
                ? m.landed ?? { id: body.machineId, title: String(body.title ?? "a new draft"), rerouted: body.rerouted, before: m.sent }
                : m.landed;
            await machineStore
              .put({ ...m, sent: m.sent + 1, noteSent: m.noteSent || (!!m.note && m.done), landed })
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

  async function openPicker() {
    setPicking(true);
    setQuery("");
    setDraftsError(null);
    const cached = cachedDrafts();
    if (cached) setDraftList(cached);
    if (!navigator.onLine) return;
    setDraftsLoading(true);
    try {
      const res = await fetch("/api/capture/drafts", { credentials: "same-origin", cache: "no-store" });
      if (res.status === 401 || res.redirected) {
        setSignedOut(true);
        return;
      }
      if (!res.ok) throw new Error(`The site answered ${res.status}`);
      const list: DraftList = { drafts: (await res.json()).drafts ?? [], at: Date.now() };
      setDraftList(list);
      try {
        localStorage.setItem(DRAFTS_KEY, JSON.stringify(list));
      } catch {
        /* full or private mode: the list just won't be there offline */
      }
    } catch (err) {
      setDraftsError(err instanceof Error ? err.message : "Couldn't load the drafts");
    } finally {
      setDraftsLoading(false);
    }
  }

  async function pickDraft(d: DraftChoice) {
    await guard(async () => {
      const m: QueuedMachine = {
        id: crypto.randomUUID(),
        startedAt: Date.now(),
        note: "",
        // A draft that already has its nameplate photo goes straight to the rest.
        noPlate: d.hasNameplate,
        done: false,
        taken: 0,
        sent: 0,
        target: { id: d.id, title: d.title, photos: d.photos },
      };
      await machineStore.put(m);
      await refresh();
      setPicking(false);
      setCurrent(m.id);
    });
  }

  async function addFiles(files: FileList | null) {
    if (files?.length) await addBlobs(Array.from(files));
    if (camRef.current) camRef.current.value = "";
    if (libRef.current) libRef.current.value = "";
  }

  /** Saves photos on the phone. True only if every one of them saved. */
  async function addBlobs(files: Blob[]): Promise<boolean> {
    if (!files.length || !current) return false;
    setBusy(true);
    setProblem(null);
    try {
      // iOS hands over one camera photo per tap, so read each one as it comes.
      for (const file of files) {
        const m = await machineStore.get(current);
        if (!m) return false;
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
      return true;
    } catch (err) {
      setProblem(saveProblem(err));
      return false;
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

  /** Take a machine off this phone, with any photos still waiting. Its draft on the site is left alone. */
  async function removeMachine(m: Row) {
    removed.current.add(m.id);
    const ok = await guard(async () => {
      // Photos first: one left behind without its machine would still be sent.
      for (const p of await photoStore.all()) if (p.machineId === m.id) await photoStore.remove(p.id);
      await machineStore.remove(m.id);
    });
    if (!ok) removed.current.delete(m.id);
    setRemoving(null);
    await refresh().catch(() => undefined);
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

      {!cur && picking ? (
        <DraftPicker
          list={draftList}
          loading={draftsLoading}
          error={draftsError}
          online={online}
          query={query}
          onQuery={setQuery}
          onPick={pickDraft}
          onBack={() => setPicking(false)}
        />
      ) : !cur ? (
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
          <button
            onClick={openPicker}
            className="mt-2 min-h-12 w-full rounded-2xl border border-border bg-card text-base font-semibold"
          >
            Add photos to a draft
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
                      <span className="block truncate font-semibold">{rowName(r, rows.length - i)}</span>
                      <span className="block text-xs text-muted-foreground">
                        {`${r.sent} of ${r.taken} sent · ${new Date(r.startedAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}${r.done ? "" : " · still shooting"}`}
                      </span>
                      <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-muted">
                        <span className="block h-full bg-primary" style={{ width: `${pct}%` }} />
                      </span>
                    </button>
                    <StatusChip row={r} online={online} />
                    <button
                      onClick={() => setRemoving(removing === r.id ? null : r.id)}
                      disabled={busy}
                      aria-expanded={removing === r.id}
                      aria-label={`Remove ${rowName(r, rows.length - i)}`}
                      className="-mr-2 -ml-1 flex size-11 shrink-0 items-center justify-center rounded-lg text-muted-foreground disabled:opacity-40"
                    >
                      <Trash2Icon className="size-[18px]" />
                    </button>
                  </div>
                  {removing === r.id && (
                    <div role="group" aria-label="Confirm remove" className={cn("mt-2 rounded-xl px-3 py-3 text-sm", r.waiting.length ? "bg-red-50 text-red-900" : "bg-muted")}>
                      <p>
                        {r.waiting.length > 0 && (
                          <strong>{`${plural(r.waiting.length, "photo hasn't", "photos haven't")} been sent and will be deleted for good. `}</strong>
                        )}
                        {r.sent > 0
                          ? "This takes it off this phone's list. Photos already sent stay on the draft in Listings."
                          : r.waiting.length === 0 && "This takes it off this phone's list."}
                      </p>
                      <div className="mt-2.5 grid grid-cols-2 gap-2">
                        <button onClick={() => setRemoving(null)} className="min-h-11 rounded-xl border border-border bg-card font-semibold text-foreground">
                          Keep
                        </button>
                        <button onClick={() => removeMachine(r)} className="min-h-11 rounded-xl bg-destructive font-semibold text-white">
                          {r.waiting.length ? "Delete and remove" : "Remove"}
                        </button>
                      </div>
                    </div>
                  )}
                  {r.target && r.landed && r.landed.id !== r.target.id && (
                    <p className="mt-2 rounded-xl bg-amber-100 px-3 py-2 text-sm text-amber-950">
                      {r.landed.before
                        ? `That draft ${REROUTED[r.landed.rerouted ?? ""] ?? "stopped being a draft"} while these sent: ${plural(r.landed.before, "photo", "photos")} went onto it first, and the rest went to a new draft, "${r.landed.title}".`
                        : `That draft ${REROUTED[r.landed.rerouted ?? ""] ?? "wasn't a draft any more"}, so these photos went to a new draft, "${r.landed.title}".`}
                    </p>
                  )}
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
            Each new machine arrives in Listings as a draft, with its nameplate marked. Photos added to a draft go after its own.
          </p>
        </>
      ) : (
        <>
          <header className="mb-3 flex items-center justify-between">
            <button onClick={() => setCurrent(null)} className="flex items-center gap-1 text-sm font-semibold">
              <ChevronLeftIcon className="size-4" /> Back
            </button>
            <h1 className="min-w-0 truncate px-2 text-lg font-bold">{rowName(cur, rows.findIndex((r) => r.id === cur.id) + 1)}</h1>
            <span className="w-12 shrink-0" />
          </header>
          {cur.target && (
            <p className="mb-3 -mt-1 text-center text-xs text-muted-foreground">
              {`Adding to this draft${cur.target.photos ? `, after its ${plural(cur.target.photos, "photo", "photos")}` : ""}`}
            </p>
          )}

          <div className="rounded-2xl bg-muted/60 px-4 py-5 text-center">
            <p className="text-lg font-bold">{cur.taken === 0 && !cur.noPlate ? "Nameplate first" : "Now the rest of it"}</p>
            <p className="text-sm text-muted-foreground">
              {cur.taken === 0 && !cur.noPlate
                ? "Get the whole plate in, close and sharp."
                : "Front, sides, controls and tooling. As many as you like."}
            </p>
          </div>

          {cur.taken > 0 && (
            <p role="status" className="mt-3 flex items-center gap-2.5 rounded-2xl bg-primary-soft px-4 py-3">
              <CheckIcon className="size-6 shrink-0 text-primary" strokeWidth={3} aria-hidden />
              <span className="font-bold">{`${plural(cur.taken, "photo", "photos")} saved on this phone`}</span>
              <span className="ml-auto shrink-0 text-sm text-muted-foreground">{`${cur.sent} sent`}</span>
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
          {cur.target && (
            <p className="text-xs text-muted-foreground">Kept with these photos. The draft&apos;s description isn&apos;t changed.</p>
          )}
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

/** Words to match a draft by: its title, maker, model, serial and number. */
const haystack = (d: DraftChoice) =>
  `${d.title} ${d.manufacturer} ${d.model ?? ""} ${d.serialNumber ?? ""} #${d.id}`.toLowerCase();

function DraftPicker({
  list,
  loading,
  error,
  online,
  query,
  onQuery,
  onPick,
  onBack,
}: {
  list: DraftList | null;
  loading: boolean;
  error: string | null;
  online: boolean;
  query: string;
  onQuery: (q: string) => void;
  onPick: (d: DraftChoice) => void;
  onBack: () => void;
}) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const matches = (list?.drafts ?? []).filter((d) => words.every((w) => haystack(d).includes(w)));
  const shown = matches.slice(0, 60);
  const cloud = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;
  const day = (iso: string) => new Date(iso).toLocaleDateString([], { month: "short", day: "numeric" });

  return (
    <>
      <header className="mb-3 flex items-center justify-between">
        <button onClick={onBack} className="flex items-center gap-1 text-sm font-semibold">
          <ChevronLeftIcon className="size-4" /> Back
        </button>
        <h1 className="text-lg font-bold">Add photos to a draft</h1>
        <span className="w-12" />
      </header>

      <label className="relative block">
        <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <span className="sr-only">Find a draft</span>
        <input
          type="search"
          value={query}
          onChange={(e) => onQuery(e.target.value)}
          placeholder="Title, model or serial"
          autoComplete="off"
          className="h-12 w-full rounded-xl border border-border bg-card pr-3 pl-9 text-base"
        />
      </label>

      {!online && list && (
        <p className="mt-3 rounded-xl bg-amber-100 px-4 py-3 text-sm text-amber-950">
          {`No signal. This is the list from ${new Date(list.at).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}. Photos will send when you're back online.`}
        </p>
      )}
      {!online && !list && (
        <p className="mt-3 rounded-xl bg-amber-100 px-4 py-3 text-sm text-amber-950">
          No signal, and the drafts haven&apos;t loaded on this phone yet. Use New machine for now, or try again with signal.
        </p>
      )}
      {error && (
        <p className="mt-3 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-900">
          {`Couldn't load the drafts (${error}).${list ? " Showing the last list this phone saved." : ""}`}
        </p>
      )}
      {loading && !list && <p className="mt-4 text-sm text-muted-foreground">Loading drafts…</p>}

      {list && (
        <p className="mt-3 mb-2 text-xs font-semibold text-muted-foreground">
          {words.length ? plural(matches.length, "match", "matches") : `${plural(matches.length, "draft", "drafts")}, last changed first`}
          {matches.length > shown.length ? ` · first ${shown.length} shown` : ""}
        </p>
      )}
      <ul className="space-y-2 pb-4">
        {shown.map((d) => (
          <li key={d.id}>
            <button
              onClick={() => onPick(d)}
              className="flex w-full items-center gap-3 rounded-2xl border border-border bg-card p-3 text-left"
            >
              <span className="size-12 shrink-0 overflow-hidden rounded-lg bg-muted">
                {d.cover && cloud && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={`https://res.cloudinary.com/${cloud}/image/upload/w_96,h_96,c_fill,f_auto,q_auto/${d.cover}`}
                    alt=""
                    className="size-full object-cover"
                  />
                )}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{d.title}</span>
                {(d.model || d.serialNumber) && (
                  <span className="block truncate text-xs text-foreground/80">
                    {[d.model, d.serialNumber && `S/N ${d.serialNumber}`].filter(Boolean).join(" · ")}
                  </span>
                )}
                <span className="block text-xs text-muted-foreground">
                  {`${d.photos ? plural(d.photos, "photo", "photos") : "No photos yet"} · #${d.id} · added ${day(d.dateListed)}`}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      {list && words.length > 0 && !matches.length && (
        <p className="text-sm text-muted-foreground">No draft matches that. Try part of the model or serial, or use New machine.</p>
      )}
    </>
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
