"use client";

import Link from "next/link";
import Image from "next/image";
import { useMemo, useState, useTransition } from "react";
import {
  ChevronDownIcon,
  EllipsisIcon,
  EyeIcon,
  ImageIcon,
  PencilIcon,
  SearchIcon,
  StarIcon,
  Trash2Icon,
  XIcon,
} from "lucide-react";
import {
  bulkDeleteMachines,
  bulkUpdateMachines,
  deleteMachine,
  updateMachineFeatured,
  updateMachineStatus,
} from "@/actions/machines";
import { Menu } from "@base-ui/react/menu";
import { Button } from "@/components/ui/Button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import SaleDialog from "@/components/admin/SaleDialog";
import { cloudinaryUrl } from "@/lib/cloudinary";
import { MISSING_LABEL, missingInfo, type MissingKey } from "@/lib/listing-health";
import type { ListingStats } from "@/lib/tracking";
import type { ListingStatus } from "@/generated/prisma/client";
import type { MachineImage, SerializedMachine } from "@/types";
import { cn } from "@/lib/utils";

interface Props {
  machines: SerializedMachine[];
  inquiryMap: Record<number, number>;
  stats: Record<number, ListingStats>;
  /** Starting tab and "missing info" filter, e.g. from a link on the Today page. */
  initialTab?: ListingStatus | "ALL";
  initialMissing?: MissingKey | "any" | "";
}

type Tab = ListingStatus | "ALL";
type Sort = "newest" | "oldest" | "views" | "clicks" | "inquiries" | "low_conversion" | "title";

const NO_STATS: ListingStats = { views: 0, clicks: 0, quotes: 0, calls: 0, copies: 0 };
const PAGE = 50;

const STATUS_DOT: Record<ListingStatus, string> = {
  ACTIVE: "bg-green-600",
  PENDING: "bg-amber-500",
  SOLD: "bg-red-600",
  DRAFT: "bg-sky-500",
};
const STATUS_LABEL: Record<ListingStatus, string> = {
  ACTIVE: "Active",
  PENDING: "Pending",
  SOLD: "Sold",
  DRAFT: "Draft",
};

/** Inquiries per tracked view, or null when there are too few views to mean anything. */
function conversion(views: number, inquiries: number) {
  return views >= 10 ? inquiries / views : null;
}

const fmtPct = (c: number | null) =>
  c === null ? "—" : c === 0 ? "0%" : `${(c * 100).toFixed(c < 0.1 ? 1 : 0)}%`;

export default function ListingsTable({ machines, inquiryMap, stats, initialTab = "ACTIVE", initialMissing = "" }: Props) {
  const [pending, startTransition] = useTransition();
  const [tab, setTab] = useState<Tab>(initialTab);
  const [q, setQ] = useState("");
  const [category, setCategory] = useState("");
  const [maker, setMaker] = useState("");
  const [missing, setMissing] = useState<MissingKey | "any" | "">(initialMissing);
  const [featuredOnly, setFeaturedOnly] = useState(false);
  const [sort, setSort] = useState<Sort>("newest");
  const [shown, setShown] = useState(PAGE);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [saleTarget, setSaleTarget] = useState<SerializedMachine | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<SerializedMachine | null>(null);
  const [categoryDialog, setCategoryDialog] = useState(false);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);

  const health = useMemo(() => new Map(machines.map((m) => [m.id, missingInfo(m)])), [machines]);

  const counts = useMemo(() => {
    const c: Record<ListingStatus, number> = { ACTIVE: 0, PENDING: 0, DRAFT: 0, SOLD: 0 };
    for (const m of machines) c[m.status]++;
    return c;
  }, [machines]);

  const categories = useMemo(() => [...new Set(machines.map((m) => m.category))].sort(), [machines]);
  const makers = useMemo(() => [...new Set(machines.map((m) => m.manufacturer))].sort(), [machines]);

  const rows = useMemo(() => {
    const term = q.trim().toLowerCase();
    const list = machines.filter((m) => {
      if (tab !== "ALL" && m.status !== tab) return false;
      if (category && m.category !== category) return false;
      if (maker && m.manufacturer !== maker) return false;
      if (featuredOnly && !m.featured) return false;
      const miss = health.get(m.id) ?? [];
      if (missing === "any" && miss.length === 0) return false;
      if (missing && missing !== "any" && !miss.includes(missing)) return false;
      if (!term) return true;
      return [m.title, m.manufacturer, m.category, m.model, m.serialNumber]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(term));
    });

    const st = (m: SerializedMachine) => stats[m.id] ?? NO_STATS;
    const inq = (m: SerializedMachine) => inquiryMap[m.id] ?? 0;
    const time = (m: SerializedMachine) => new Date(m.dateListed).getTime();
    const by: Record<Sort, (a: SerializedMachine, b: SerializedMachine) => number> = {
      newest: (a, b) => time(b) - time(a),
      oldest: (a, b) => time(a) - time(b),
      views: (a, b) => st(b).views - st(a).views,
      clicks: (a, b) => st(b).clicks - st(a).clicks,
      inquiries: (a, b) => inq(b) - inq(a),
      // Listings without enough views to judge go last.
      low_conversion: (a, b) =>
        (conversion(st(a).views, inq(a)) ?? Infinity) - (conversion(st(b).views, inq(b)) ?? Infinity),
      title: (a, b) => a.title.localeCompare(b.title),
    };
    return list.sort(by[sort]);
  }, [machines, tab, category, maker, featuredOnly, missing, q, sort, stats, inquiryMap, health]);

  const visible = rows.slice(0, shown);
  const filtersOn = !!(q || category || maker || missing || featuredOnly);

  /* ---------- selection ---------- */
  const allVisibleSelected = visible.length > 0 && visible.every((m) => selected.has(m.id));
  const toggleAll = () =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (allVisibleSelected) visible.forEach((m) => next.delete(m.id));
      else visible.forEach((m) => next.add(m.id));
      return next;
    });
  const toggleOne = (id: number) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const bulk = (change: Parameters<typeof bulkUpdateMachines>[1]) => {
    const ids = [...selected];
    startTransition(async () => {
      await bulkUpdateMachines(ids, change);
      setSelected(new Set());
    });
  };

  const resetPaging = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setShown(PAGE);
  };

  const tabs: { key: Tab; label: string; count: number }[] = [
    { key: "ACTIVE", label: "Active", count: counts.ACTIVE },
    { key: "DRAFT", label: "Drafts", count: counts.DRAFT },
    { key: "PENDING", label: "Pending", count: counts.PENDING },
    { key: "SOLD", label: "Sold", count: counts.SOLD },
    { key: "ALL", label: "All", count: machines.length },
  ];

  const pillSelect =
    "h-9 max-w-52 cursor-pointer truncate appearance-none rounded-control border border-border bg-card pr-8 pl-3.5 text-sm font-medium text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30";

  return (
    <div className="flex flex-col gap-4">
      {/* Status tabs */}
      <div role="tablist" aria-label="Listing status" className="flex flex-wrap gap-6 border-b border-border">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={tab === t.key}
            onClick={() => {
              setTab(t.key);
              setShown(PAGE);
              setSelected(new Set());
            }}
            className={cn(
              "-mb-px flex items-center gap-2 border-b-2 px-1 py-3 text-[14.5px] transition-colors",
              tab === t.key
                ? "border-foreground font-semibold text-foreground"
                : "border-transparent font-medium text-muted-foreground hover:text-foreground"
            )}
          >
            {t.key !== "ALL" && <span className={cn("size-2 rounded-full", STATUS_DOT[t.key])} aria-hidden />}
            {t.label}
            <span className="text-xs font-semibold tabular-nums text-muted-foreground">{t.count}</span>
          </button>
        ))}
      </div>

      {/* Search, filters, sort */}
      <div className="flex flex-wrap items-center gap-2.5">
        <label className="flex h-10 max-w-sm min-w-52 flex-1 items-center gap-2.5 rounded-control border border-input bg-card px-3.5 focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/30">
          <SearchIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          <span className="sr-only">Search listings</span>
          <input
            type="search"
            value={q}
            onChange={(e) => resetPaging(setQ)(e.target.value)}
            placeholder="Title, model, maker or S/N"
            className="h-full min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          />
        </label>

        <FilterSelect label="Category" value={category} onChange={resetPaging(setCategory)} className={pillSelect}>
          <option value="">Category</option>
          {categories.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </FilterSelect>
        <FilterSelect label="Manufacturer" value={maker} onChange={resetPaging(setMaker)} className={pillSelect}>
          <option value="">Manufacturer</option>
          {makers.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </FilterSelect>
        <FilterSelect
          label="Missing info"
          value={missing}
          onChange={(v) => resetPaging(setMissing)(v as MissingKey | "any" | "")}
          className={pillSelect}
        >
          <option value="">Missing info</option>
          <option value="any">Missing anything</option>
          {(Object.keys(MISSING_LABEL) as MissingKey[]).map((k) => (
            <option key={k} value={k}>{MISSING_LABEL[k]}</option>
          ))}
        </FilterSelect>
        <button
          type="button"
          aria-pressed={featuredOnly}
          onClick={() => resetPaging(setFeaturedOnly)(!featuredOnly)}
          className={cn(
            "flex h-9 items-center gap-1.5 rounded-control border px-3.5 text-sm font-medium transition-colors",
            featuredOnly ? "border-foreground bg-foreground text-background" : "border-border bg-card text-foreground hover:bg-muted"
          )}
        >
          <StarIcon className={cn("size-4", featuredOnly && "fill-current")} aria-hidden />
          Featured
        </button>
        {filtersOn && (
          <button
            type="button"
            onClick={() => {
              setQ("");
              setCategory("");
              setMaker("");
              setMissing("");
              setFeaturedOnly(false);
              setShown(PAGE);
            }}
            className="px-1 text-sm font-semibold text-primary hover:text-foreground"
          >
            Clear filters
          </button>
        )}

        <FilterSelect label="Sort" value={sort} onChange={(v) => setSort(v as Sort)} className={pillSelect} wrapperClass="ml-auto">
          <option value="newest">Newest</option>
          <option value="oldest">Oldest</option>
          <option value="views">Most views</option>
          <option value="clicks">Most clicks</option>
          <option value="inquiries">Most inquiries</option>
          <option value="low_conversion">Lowest conversion</option>
          <option value="title">Title A–Z</option>
        </FilterSelect>
      </div>

      {/* Bulk actions */}
      {selected.size > 0 && (
        <div
          role="region"
          aria-label="Bulk actions"
          className="sticky top-2 z-20 flex flex-wrap items-center gap-2 rounded-xl bg-foreground py-2 pr-2 pl-4 text-background shadow-lg"
        >
          <span className="text-sm font-semibold">{selected.size} selected</span>
          <span className="flex-1" />
          {[
            { label: "Set active", change: { status: "ACTIVE" as const } },
            { label: "Set draft", change: { status: "DRAFT" as const } },
            { label: "Feature", change: { featured: true } },
            { label: "Unfeature", change: { featured: false } },
          ].map((a) => (
            <button
              key={a.label}
              type="button"
              disabled={pending}
              onClick={() => bulk(a.change)}
              className="h-9 rounded-control border border-background/30 px-3.5 text-sm font-semibold transition-colors hover:bg-background/10 disabled:opacity-50"
            >
              {a.label}
            </button>
          ))}
          <button
            type="button"
            disabled={pending}
            onClick={() => setCategoryDialog(true)}
            className="h-9 rounded-control border border-background/30 px-3.5 text-sm font-semibold transition-colors hover:bg-background/10 disabled:opacity-50"
          >
            Change category
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() => setBulkDeleteOpen(true)}
            className="h-9 rounded-control border border-red-300/50 px-3.5 text-sm font-semibold text-red-200 transition-colors hover:bg-red-500/20 disabled:opacity-50"
          >
            Delete
          </button>
          <button
            type="button"
            onClick={() => setSelected(new Set())}
            aria-label="Clear selection"
            className="flex size-9 items-center justify-center rounded-full text-background/75 hover:bg-background/10 hover:text-background"
          >
            <XIcon className="size-4" />
          </button>
        </div>
      )}

      {/* Table */}
      <div className="overflow-x-auto rounded-xl border border-border bg-card">
        <table className="w-full min-w-[920px] border-collapse text-sm">
          <thead>
            <tr className="bg-muted/40 text-left text-xs font-semibold whitespace-nowrap text-muted-foreground">
              <th scope="col" className="w-10 py-2.5 pr-2 pl-4">
                <input
                  type="checkbox"
                  aria-label="Select all shown"
                  checked={allVisibleSelected}
                  onChange={toggleAll}
                  className="size-4 cursor-pointer accent-primary"
                />
              </th>
              <th scope="col" className="px-2.5 py-2.5">Listing</th>
              <th scope="col" className="px-2.5 py-2.5">Manufacturer</th>
              <th scope="col" className="px-2.5 py-2.5">Status</th>
              <th scope="col" className="px-2.5 py-2.5 text-right" title="Unique visitors a day, since tracking started">Views</th>
              <th scope="col" className="px-2.5 py-2.5 text-right" title="Card clicks from the homepage and inventory">Clicks</th>
              <th scope="col" className="px-2.5 py-2.5 text-right">Inquiries</th>
              <th scope="col" className="px-2.5 py-2.5 text-right" title="Inquiries per view, shown from 10 views">Conv.</th>
              <th scope="col" className="px-2.5 py-2.5">Listed</th>
              <th scope="col" className="px-2.5 py-2.5"><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            {visible.map((m) => {
              const st = stats[m.id] ?? NO_STATS;
              const inquiries = inquiryMap[m.id] ?? 0;
              const miss = health.get(m.id) ?? [];
              const isSel = selected.has(m.id);
              const img = Array.isArray(m.images) ? (m.images as MachineImage[])[0] : undefined;
              return (
                <tr key={m.id} className={cn("border-t border-border align-middle", isSel ? "bg-primary/5" : "hover:bg-muted/30")}>
                  <td className="py-3 pr-2 pl-4">
                    <input
                      type="checkbox"
                      aria-label={`Select ${m.title}`}
                      checked={isSel}
                      onChange={() => toggleOne(m.id)}
                      className="size-4 cursor-pointer accent-primary"
                    />
                  </td>
                  <td className="px-2.5 py-3">
                    <div className="flex min-w-60 items-center gap-3">
                      <span className="relative flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted text-muted-foreground">
                        {img ? (
                          <Image
                            src={cloudinaryUrl(img.cloudinaryId, { width: 96, height: 96, crop: "fill" })}
                            alt=""
                            fill
                            sizes="44px"
                            className="object-cover"
                          />
                        ) : (
                          <ImageIcon className="size-4" aria-hidden />
                        )}
                      </span>
                      <div className="flex min-w-0 flex-col gap-1">
                        <Link
                          href={`/admin/machines/${m.id}`}
                          className="line-clamp-2 leading-snug font-semibold text-foreground hover:text-primary"
                        >
                          {m.title}
                        </Link>
                        <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                          <span>
                            {[m.model, m.category, m.callForPrice ? "Contact for price" : m.price ? `$${Number(m.price).toLocaleString()}` : null]
                              .filter(Boolean)
                              .join(" · ")}
                          </span>
                          {miss.map((k) => (
                            <span key={k} className="rounded-full bg-highlight-soft px-2 py-0.5 font-semibold text-highlight">
                              {MISSING_LABEL[k]}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className={cn("max-w-36 truncate px-2.5 py-3 whitespace-nowrap", miss.includes("maker") ? "text-highlight" : "text-foreground")}>
                    {m.manufacturer || "—"}
                  </td>
                  <td className="px-2.5 py-3">
                    <label className="relative inline-flex items-center">
                      <span className="sr-only">Status for {m.title}</span>
                      <span className={cn("pointer-events-none absolute left-3 size-2 rounded-full", STATUS_DOT[m.status])} aria-hidden />
                      <select
                        value={m.status}
                        onChange={(e) => {
                          const s = e.target.value as ListingStatus;
                          if (s === "SOLD") setSaleTarget(m);
                          else startTransition(() => updateMachineStatus(m.id, s));
                        }}
                        className="h-8 cursor-pointer appearance-none rounded-full border border-border bg-background pr-7 pl-7 text-xs font-semibold text-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/30"
                      >
                        {(Object.keys(STATUS_LABEL) as ListingStatus[]).map((s) => (
                          <option key={s} value={s}>{STATUS_LABEL[s]}</option>
                        ))}
                      </select>
                      <ChevronDownIcon className="pointer-events-none absolute right-2 size-3.5 text-muted-foreground" aria-hidden />
                    </label>
                  </td>
                  <Num n={st.views} />
                  <Num
                    n={st.clicks}
                    title={`${st.quotes} quote form opens · ${st.calls} phone taps · ${st.copies} copies or shares`}
                  />
                  <td className="px-2.5 py-3 text-right tabular-nums">
                    {inquiries > 0 ? (
                      <Link href={`/admin/inquiries?machine=${m.id}`} className="font-semibold text-primary hover:underline">
                        {inquiries}
                      </Link>
                    ) : (
                      <span className="text-muted-foreground">0</span>
                    )}
                  </td>
                  <td className="px-2.5 py-3 text-right font-semibold tabular-nums text-muted-foreground">
                    {fmtPct(conversion(st.views, inquiries))}
                  </td>
                  <td className="px-2.5 py-3 whitespace-nowrap text-muted-foreground">
                    {new Date(m.dateListed).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                  </td>
                  <td className="py-3 pr-4 pl-1">
                    <div className="flex items-center justify-end gap-0.5">
                      {m.featured && (
                        <StarIcon className="mr-1 size-4 fill-amber-400 text-amber-500" aria-label="Featured" />
                      )}
                      {m.status !== "DRAFT" && (
                        <IconButton label="View on site" href={`/inventory/${m.slug}`}>
                          <EyeIcon className="size-4" />
                        </IconButton>
                      )}
                      <RowMenu
                        machine={m}
                        onFeature={() => startTransition(() => updateMachineFeatured(m.id, !m.featured))}
                        onDelete={() => setConfirmDelete(m)}
                      />
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        {rows.length === 0 && (
          <p className="px-4 py-12 text-center text-sm text-muted-foreground">
            No listings match.{" "}
            {machines.length === 0 && (
              <Link href="/admin/machines/new" className="font-semibold text-primary hover:underline">
                Create the first one.
              </Link>
            )}
          </p>
        )}

        {rows.length > 0 && (
          <div className="flex items-center justify-between border-t border-border px-4 py-3 text-sm text-muted-foreground">
            <span>
              Showing {visible.length} of {rows.length}
            </span>
            {visible.length < rows.length && (
              <button type="button" onClick={() => setShown((n) => n + PAGE * 2)} className="font-semibold text-primary hover:text-foreground">
                Show more
              </button>
            )}
          </div>
        )}
      </div>

      <SaleDialog machine={saleTarget} open={saleTarget !== null} onClose={() => setSaleTarget(null)} />

      <Dialog open={confirmDelete !== null} onOpenChange={(o) => !o && setConfirmDelete(null)}>
        <DialogContent showCloseButton={false}>
          <DialogHeader>
            <DialogTitle>Delete this listing?</DialogTitle>
            <p className="text-sm text-muted-foreground">
              {confirmDelete?.title} will be removed for good. To take it off the site but keep it, set it to Draft.
            </p>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setConfirmDelete(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              size="sm"
              onClick={() => {
                const target = confirmDelete;
                setConfirmDelete(null);
                if (target) startTransition(() => deleteMachine(target.id));
              }}
            >
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={bulkDeleteOpen} onOpenChange={setBulkDeleteOpen}>
        <DialogContent showCloseButton={false}>
          <DialogHeader>
            <DialogTitle>
              Delete {selected.size} listing{selected.size === 1 ? "" : "s"}?
            </DialogTitle>
            <p className="text-sm text-muted-foreground">
              They&rsquo;ll be removed from the site and admin for good. This can&rsquo;t be undone. To take them off the
              site but keep them, use Set draft instead.
            </p>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setBulkDeleteOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              size="sm"
              disabled={pending}
              onClick={() => {
                const ids = [...selected];
                setBulkDeleteOpen(false);
                startTransition(async () => {
                  await bulkDeleteMachines(ids);
                  setSelected(new Set());
                });
              }}
            >
              Delete {selected.size}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <CategoryDialog
        open={categoryDialog}
        count={selected.size}
        categories={categories}
        onClose={() => setCategoryDialog(false)}
        onApply={(c) => {
          setCategoryDialog(false);
          bulk({ category: c });
        }}
      />
    </div>
  );
}

function Num({ n, title }: { n: number; title?: string }) {
  return (
    <td title={title} className="px-2.5 py-3 text-right tabular-nums text-muted-foreground">
      {n > 0 ? n.toLocaleString() : "—"}
    </td>
  );
}

/** The row's secondary actions: edit, feature, delete. */
function RowMenu({
  machine,
  onFeature,
  onDelete,
}: {
  machine: SerializedMachine;
  onFeature: () => void;
  onDelete: () => void;
}) {
  const item =
    "flex cursor-pointer items-center gap-2.5 rounded-md px-3 py-2 text-sm text-foreground outline-none data-highlighted:bg-muted";
  return (
    <Menu.Root>
      <Menu.Trigger
        aria-label={`More actions for ${machine.title}`}
        className="flex size-9 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground data-popup-open:bg-muted"
      >
        <EllipsisIcon className="size-4" />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner align="end" sideOffset={4} className="z-50">
          <Menu.Popup className="min-w-48 rounded-xl border border-border bg-card p-1 shadow-[0_12px_32px_rgba(14,17,22,0.14)] outline-none">
            <Menu.LinkItem render={<Link href={`/admin/machines/${machine.id}`} />} className={item}>
              <PencilIcon className="size-4 text-muted-foreground" aria-hidden />
              Edit
            </Menu.LinkItem>
            <Menu.Item onClick={onFeature} className={item}>
              <StarIcon className={cn("size-4", machine.featured ? "fill-amber-400 text-amber-500" : "text-muted-foreground")} aria-hidden />
              {machine.featured ? "Remove from featured" : "Feature on homepage"}
            </Menu.Item>
            <Menu.Separator className="my-1 h-px bg-border" />
            <Menu.Item onClick={onDelete} className={cn(item, "text-destructive data-highlighted:bg-destructive/10")}>
              <Trash2Icon className="size-4" aria-hidden />
              Delete
            </Menu.Item>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}

function FilterSelect({
  label,
  value,
  onChange,
  className,
  wrapperClass,
  children,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  className: string;
  wrapperClass?: string;
  children: React.ReactNode;
}) {
  return (
    <label className={cn("relative inline-flex items-center", wrapperClass)}>
      <span className="sr-only">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} className={cn(className, value && label !== "Sort" && "border-foreground")}>
        {children}
      </select>
      <ChevronDownIcon className="pointer-events-none absolute right-3 size-4 text-muted-foreground" aria-hidden />
    </label>
  );
}

function IconButton({
  label,
  onClick,
  href,
  internal,
  danger,
  children,
}: {
  label: string;
  onClick?: () => void;
  href?: string;
  internal?: boolean;
  danger?: boolean;
  children: React.ReactNode;
}) {
  const cls = cn(
    "flex size-9 items-center justify-center rounded-lg text-muted-foreground transition-colors",
    danger ? "hover:bg-destructive/10 hover:text-destructive" : "hover:bg-muted hover:text-foreground"
  );
  if (href)
    return internal ? (
      <Link href={href} aria-label={label} title={label} className={cls}>
        {children}
      </Link>
    ) : (
      <a href={href} target="_blank" rel="noreferrer" aria-label={label} title={label} className={cls}>
        {children}
      </a>
    );
  return (
    <button type="button" onClick={onClick} aria-label={label} title={label} className={cls}>
      {children}
    </button>
  );
}

function CategoryDialog({
  open,
  count,
  categories,
  onClose,
  onApply,
}: {
  open: boolean;
  count: number;
  categories: string[];
  onClose: () => void;
  onApply: (category: string) => void;
}) {
  const [value, setValue] = useState("");
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Change category</DialogTitle>
          <p className="text-sm text-muted-foreground">
            Applies to {count} selected listing{count === 1 ? "" : "s"}.
          </p>
        </DialogHeader>
        <form
          className="flex flex-col gap-4 px-4 pb-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (value.trim()) onApply(value.trim());
          }}
        >
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            Category
            <input
              list="bulk-categories"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder="Pick or type a category"
              className="h-10 rounded-control border border-input bg-card px-3.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
            />
            <datalist id="bulk-categories">
              {categories.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </label>
          <DialogFooter>
            <Button type="button" variant="outline" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={!value.trim()}>
              Apply
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
