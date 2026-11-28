"use client";

import Link from "next/link";
import { useTransition, useState, useMemo, useActionState } from "react";
import { updateMachineStatus, updateMachineFeatured, deleteMachine, recordSale, type SaleFormState } from "@/actions/machines";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import type { ListingStatus } from "@/generated/prisma/client";
import type { SerializedMachine } from "@/types";
import { ChevronUpIcon, ChevronDownIcon, ChevronsUpDownIcon, MessageSquareIcon, StarIcon, EyeIcon, PencilIcon, Trash2Icon } from "lucide-react";
import { cn } from "@/lib/utils";

type SortCol = "title" | "manufacturer" | "category" | "price" | "comparablePrice" | "status" | "dateListed" | "inquiries" | "views" | "featured";
type SortDir = "asc" | "desc";

interface Props {
  machines: SerializedMachine[];
  inquiryMap: Record<number, number>;
}

const STATUS_DOT: Record<ListingStatus, string> = {
  ACTIVE:  "bg-green-500",
  PENDING: "bg-amber-400",
  SOLD:    "bg-red-500",
  DRAFT:   "bg-sky-400",
};

const STATUS_LABEL: Record<ListingStatus, string> = {
  ACTIVE:  "Active",
  PENDING: "Pending",
  SOLD:    "Sold",
  DRAFT:   "Draft",
};

const saleInitial: SaleFormState = { success: false };

function SaleDialog({
  machine,
  open,
  onClose,
}: {
  machine: SerializedMachine | null;
  open: boolean;
  onClose: () => void;
}) {
  const boundAction = machine
    ? recordSale.bind(null, machine.id)
    : async (_prev: SaleFormState, _fd: FormData) => saleInitial;

  const [state, formAction, pending] = useActionState(boundAction, saleInitial);

  if (state.success) {
    onClose();
    return null;
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent showCloseButton>
        <DialogHeader>
          <DialogTitle>Record sale</DialogTitle>
          {machine && (
            <p className="text-sm text-muted-foreground">{machine.title}</p>
          )}
        </DialogHeader>

        <form action={formAction} className="space-y-3 px-4 pb-2">
          <Input
            label="Buyer name / company *"
            id="soldTo"
            name="soldTo"
            required
            placeholder="Acme Corp"
            error={state.errors?.soldTo?.[0]}
          />
          <Input
            label="Buyer email"
            id="soldEmail"
            name="soldEmail"
            type="email"
            placeholder="buyer@example.com"
            error={state.errors?.soldEmail?.[0]}
          />
          <Input
            label="Sale price (USD)"
            id="salePrice"
            name="salePrice"
            type="number"
            min="0"
            step="0.01"
            placeholder={machine?.price ? String(Number(machine.price)) : "e.g. 8500"}
            error={state.errors?.salePrice?.[0]}
          />
          <Textarea
            label="Notes"
            id="soldNotes"
            name="soldNotes"
            rows={3}
            placeholder="Any notes about the sale…"
          />

          <DialogFooter className="pt-2">
            <Button type="button" variant="outline" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={pending}>
              {pending ? "Saving…" : "Mark as sold"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function ListingsTable({ machines, inquiryMap }: Props) {
  const [, startTransition] = useTransition();
  const [confirmDelete, setConfirmDelete] = useState<number | null>(null);
  const [saleTarget, setSaleTarget] = useState<SerializedMachine | null>(null);
  const [q, setQ] = useState("");
  const [statusTab, setStatusTab] = useState<ListingStatus | "ALL">("ALL");
  const [sortCol, setSortCol] = useState<SortCol>("dateListed");
  const [sortDir, setSortDir] = useState<SortDir>("desc");

  function handleStatusChange(machine: SerializedMachine, status: ListingStatus) {
    if (status === "SOLD") {
      setSaleTarget(machine);
      return;
    }
    startTransition(() => updateMachineStatus(machine.id, status));
  }

  function handleFeaturedToggle(machine: SerializedMachine) {
    startTransition(() => updateMachineFeatured(machine.id, !machine.featured));
  }

  function handleDelete(id: number) {
    startTransition(() => {
      deleteMachine(id);
      setConfirmDelete(null);
    });
  }

  function toggleSort(col: SortCol) {
    if (sortCol === col) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else { setSortCol(col); setSortDir("asc"); }
  }

  const filtered = useMemo(() => {
    const lower = q.toLowerCase();
    return machines.filter(
      (m) =>
        (statusTab === "ALL" || m.status === statusTab) &&
        (!lower ||
        m.title.toLowerCase().includes(lower) ||
        m.manufacturer.toLowerCase().includes(lower) ||
        m.category.toLowerCase().includes(lower) ||
        (m.model ?? "").toLowerCase().includes(lower) ||
        (m.serialNumber ?? "").toLowerCase().includes(lower))
    );
  }, [machines, q, statusTab]);

  const statusCounts = useMemo(() => {
    const c: Record<ListingStatus, number> = { ACTIVE: 0, PENDING: 0, DRAFT: 0, SOLD: 0 };
    for (const m of machines) c[m.status]++;
    return c;
  }, [machines]);

  const tabs: { key: ListingStatus | "ALL"; label: string; count: number }[] = [
    { key: "ALL", label: "All", count: machines.length },
    { key: "ACTIVE", label: "Active", count: statusCounts.ACTIVE },
    { key: "DRAFT", label: "Drafts", count: statusCounts.DRAFT },
    { key: "PENDING", label: "Pending", count: statusCounts.PENDING },
    { key: "SOLD", label: "Sold", count: statusCounts.SOLD },
  ];

  const sorted = useMemo(() => {
    return [...filtered].sort((a, b) => {
      let cmp = 0;
      switch (sortCol) {
        case "title":        cmp = a.title.localeCompare(b.title); break;
        case "manufacturer": cmp = a.manufacturer.localeCompare(b.manufacturer); break;
        case "category":     cmp = a.category.localeCompare(b.category); break;
        case "price":        cmp = (Number(a.price) || 0) - (Number(b.price) || 0); break;
        case "comparablePrice": cmp = (Number(a.comparablePrice) || 0) - (Number(b.comparablePrice) || 0); break;
        case "status":       cmp = a.status.localeCompare(b.status); break;
        case "dateListed":   cmp = new Date(a.dateListed).getTime() - new Date(b.dateListed).getTime(); break;
        case "inquiries":    cmp = (inquiryMap[a.id] ?? 0) - (inquiryMap[b.id] ?? 0); break;
        case "views":        cmp = a.views - b.views; break;
        case "featured":     cmp = Number(a.featured) - Number(b.featured); break;
      }
      return sortDir === "asc" ? cmp : -cmp;
    });
  }, [filtered, sortCol, sortDir, inquiryMap]);

  function SortIcon({ col }: { col: SortCol }) {
    if (sortCol !== col) return <ChevronsUpDownIcon className="ml-1 inline size-3 opacity-40" />;
    return sortDir === "asc"
      ? <ChevronUpIcon className="ml-1 inline size-3 text-primary" />
      : <ChevronDownIcon className="ml-1 inline size-3 text-primary" />;
  }

  function Th({ col, label, className }: { col: SortCol; label: string; className?: string }) {
    return (
      <th
        className={cn("cursor-pointer select-none whitespace-nowrap px-2 py-2 text-left text-xs text-muted-foreground hover:text-foreground", className)}
        onClick={() => toggleSort(col)}
      >
        {label}<SortIcon col={col} />
      </th>
    );
  }

  if (machines.length === 0) {
    return (
      <p className="py-8 text-center text-sm text-muted-foreground">
        No listings yet.{" "}
        <Link href="/admin/machines/new" className="text-primary hover:underline">
          Create the first one.
        </Link>
      </p>
    );
  }

  return (
    <>
      <div role="tablist" aria-label="Listing status" className="mb-4 flex flex-wrap gap-1 border-b border-border">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={statusTab === t.key}
            onClick={() => setStatusTab(t.key)}
            className={cn(
              "-mb-px flex items-center gap-2 border-b-2 px-3 py-2 text-sm font-medium transition-colors",
              statusTab === t.key
                ? "border-foreground text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground"
            )}
          >
            {t.key !== "ALL" && <span className={cn("size-2 rounded-full", STATUS_DOT[t.key])} aria-hidden />}
            {t.label}
            <span className="text-xs tabular-nums text-muted-foreground">{t.count}</span>
          </button>
        ))}
      </div>

      <div className="mb-3">
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search by title, manufacturer, category, model, S/N…"
          className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring sm:max-w-sm"
        />
        {q && (
          <p className="mt-1 text-xs text-muted-foreground">
            {sorted.length} matching
          </p>
        )}
      </div>

      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="w-full text-xs">
          <thead className="bg-muted/50">
            <tr>
              <Th col="title" label="Title" />
              <Th col="manufacturer" label="Manufacturer" />
              <Th col="category" label="Category" />
              <Th col="price" label="Price" />
              <Th col="comparablePrice" label="Comp. price" />
              <th className="px-2 py-2 text-left text-xs text-muted-foreground">Qty</th>
              <Th col="featured" label="Featured" className="text-center" />
              <Th col="status" label="Status" />
              <Th col="dateListed" label="Listed" />
              <Th col="views" label="Views" className="text-center" />
              <Th col="inquiries" label="Inquiries" className="text-center" />
              <th className="px-2 py-2 text-right text-xs text-muted-foreground">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {sorted.map((m) => {
              const inquiries = inquiryMap[m.id] ?? 0;
              return (
                <tr key={m.id} className="transition-colors hover:bg-muted/30">
                  <td className="px-2 py-2 font-medium text-foreground">
                    <span className="line-clamp-1 block max-w-[140px]">{m.title}</span>
                  </td>
                  <td className="px-2 py-2 text-muted-foreground">{m.manufacturer}</td>
                  <td className="px-2 py-2 text-muted-foreground">{m.category}</td>
                  <td className="px-2 py-2 text-muted-foreground">
                    {m.callForPrice ? "Contact" : m.price ? `$${Number(m.price).toLocaleString()}` : "—"}
                  </td>
                  <td className="px-2 py-2 text-muted-foreground">
                    {m.comparablePrice ? `$${Number(m.comparablePrice).toLocaleString()}` : "—"}
                  </td>
                  <td className="px-2 py-2 text-muted-foreground">{m.quantity}</td>
                  <td className="px-2 py-2 text-center">
                    <button
                      type="button"
                      onClick={() => handleFeaturedToggle(m)}
                      aria-pressed={m.featured}
                      title={m.featured ? "Remove from homepage" : "Feature on homepage"}
                      className="rounded p-1 transition-colors hover:bg-muted"
                    >
                      <StarIcon
                        className={cn(
                          "size-4",
                          m.featured
                            ? "fill-primary text-primary"
                            : "text-muted-foreground/40"
                        )}
                      />
                      <span className="sr-only">
                        {m.featured ? "Remove from homepage" : "Feature on homepage"}
                      </span>
                    </button>
                  </td>
                  <td className="px-2 py-2">
                    <div className="flex items-center gap-2">
                      <span className={cn("size-2 rounded-full shrink-0", STATUS_DOT[m.status])} />
                      <select
                        value={m.status}
                        onChange={(e) => handleStatusChange(m, e.target.value as ListingStatus)}
                        className="rounded border border-input bg-transparent px-2 py-1 text-xs outline-none focus:ring-1 focus:ring-ring"
                      >
                        {(Object.keys(STATUS_LABEL) as ListingStatus[]).map((s) => (
                          <option key={s} value={s}>{STATUS_LABEL[s]}</option>
                        ))}
                      </select>
                    </div>
                  </td>
                  <td className="whitespace-nowrap px-2 py-2 text-muted-foreground">
                    {new Date(m.dateListed).toLocaleDateString()}
                  </td>
                  <td className="px-2 py-2 text-center text-muted-foreground">
                    {m.views > 0 ? m.views.toLocaleString() : "—"}
                  </td>
                  <td className="px-2 py-2 text-center">
                    {inquiries > 0 && (
                      <Link
                        href={`/admin/inquiries?machine=${m.id}`}
                        className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary hover:bg-primary/20"
                      >
                        <MessageSquareIcon className="size-3" />
                        {inquiries}
                      </Link>
                    )}
                  </td>
                  <td className="px-2 py-2 text-right">
                    <div className="flex justify-end gap-0.5">
                      {m.status === "ACTIVE" && (
                        <Button variant="ghost" size="icon-sm" render={<Link href={`/inventory/${m.slug}`} target="_blank" />} title="View listing">
                          <EyeIcon className="size-3.5" />
                        </Button>
                      )}
                      <Button variant="ghost" size="icon-sm" render={<Link href={`/admin/machines/${m.id}`} />} title="Edit">
                        <PencilIcon className="size-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                        onClick={() => setConfirmDelete(m.id)}
                        title="Delete"
                      >
                        <Trash2Icon className="size-3.5" />
                      </Button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Sale modal */}
      <SaleDialog
        machine={saleTarget}
        open={saleTarget !== null}
        onClose={() => setSaleTarget(null)}
      />

      {/* Delete confirm */}
      <Dialog open={confirmDelete !== null} onOpenChange={(open) => !open && setConfirmDelete(null)}>
        <DialogContent showCloseButton={false}>
          <DialogHeader>
            <DialogTitle>Delete this listing?</DialogTitle>
            <p className="text-sm text-muted-foreground">This action cannot be undone.</p>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setConfirmDelete(null)}>Cancel</Button>
            <Button
              variant="destructive"
              size="sm"
              onClick={() => confirmDelete !== null && handleDelete(confirmDelete)}
            >
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
