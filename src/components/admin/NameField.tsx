"use client";

import { useId, useMemo, useRef, useState } from "react";
import { InfoIcon, PlusIcon } from "lucide-react";
import { Label } from "@/components/ui/label";
import { manufacturerKey, rankNames } from "@/lib/manufacturers";
import { cn } from "@/lib/utils";

export interface NameGroup {
  /** Shown beside each name, e.g. "This maker" or "Inventory filter". */
  label: string;
  names: string[];
}

interface Props {
  id: string;
  name: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** Where suggestions come from, most relevant first. A name shows once, under its first group. */
  groups: NameGroup[];
  required?: boolean;
  placeholder?: string;
  error?: string;
  /** Maps a known alias to its name, so "AMP" offers "TE Connectivity (AMP)". */
  aliasFor?: (typed: string) => string | undefined;
  /** What the near-duplicate hint calls the thing, e.g. "manufacturer". */
  noun: string;
}

const MAX = 8;

/**
 * A text field that suggests existing names as you type, closest first,
 * and lets you keep your own with "Add". Works by keyboard (arrows, Enter,
 * Escape) and by touch. Shared by the listing and Wanted forms.
 */
export default function NameField({
  id, name, label, value, onChange, groups, required, placeholder, error, aliasFor, noun,
}: Props) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  // Each name once, tagged with the first group it appears in.
  const all = useMemo(() => {
    const seen = new Map<string, { name: string; group: string }>();
    for (const g of groups) {
      for (const n of g.names) {
        const k = manufacturerKey(n);
        if (n.trim() && !seen.has(k)) seen.set(k, { name: n, group: g.label });
      }
    }
    return [...seen.values()];
  }, [groups]);

  const typed = value.trim();
  const exact = typed ? all.find((o) => manufacturerKey(o.name) === manufacturerKey(typed)) : undefined;

  const options = useMemo(() => {
    if (!typed) return all.slice(0, MAX).map((o) => ({ ...o, near: false }));
    const groupOf = new Map(all.map((o) => [o.name, o.group]));
    return rankNames(typed, all.map((o) => o.name), aliasFor?.(typed))
      .slice(0, MAX)
      .map((r) => ({ name: r.name, group: groupOf.get(r.name) ?? "", near: r.score >= 3 }));
  }, [typed, all, aliasFor]);

  const showAdd = !!typed && !exact;
  const rows = [
    ...options.map((o) => ({ kind: "name" as const, ...o })),
    ...(showAdd ? [{ kind: "add" as const, name: typed, group: "", near: false }] : []),
  ];

  // Hint once the field is left with a name that isn't in the list but is close to one.
  const close = !open && typed && !exact ? rankNames(typed, all.map((o) => o.name), aliasFor?.(typed)).slice(0, 3) : [];

  function pick(n: string) {
    onChange(n);
    setOpen(false);
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (!open) setOpen(true);
      else setActive((a) => Math.min(a + 1, rows.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === "Enter" && open && rows[active]) {
      e.preventDefault(); // pick, don't submit the form
      pick(rows[active].name);
    } else if (e.key === "Escape" && open) {
      e.preventDefault();
      setOpen(false);
    }
  }

  return (
    <div className="relative flex flex-col gap-1.5">
      <Label htmlFor={id} className={cn(error && "text-destructive")}>
        {required ? `${label} *` : label}
      </Label>
      <input
        ref={inputRef}
        id={id}
        name={name}
        value={value}
        required={required}
        placeholder={placeholder}
        autoComplete="off"
        role="combobox"
        aria-expanded={open && rows.length > 0}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open && rows[active] ? `${listId}-${active}` : undefined}
        aria-invalid={!!error}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
          setActive(0);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeyDown}
        className={cn(
          "h-11 w-full min-w-0 rounded-control border-[1.5px] border-input bg-card px-4 py-1 text-[15px] transition-colors outline-none",
          "placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50",
          "aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20"
        )}
      />

      {open && rows.length > 0 && (
        <ul
          id={listId}
          role="listbox"
          aria-label={`${label} suggestions`}
          className="absolute top-full right-0 left-0 z-40 mt-1 max-h-80 overflow-y-auto rounded-xl border border-border bg-card p-1 shadow-[0_12px_32px_rgba(14,17,22,0.14)]"
        >
          {rows.map((r, i) => (
            <li
              key={`${r.kind}-${r.name}`}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              // Keep focus in the field so the tap picks before blur closes the list.
              onPointerDown={(e) => e.preventDefault()}
              onClick={() => pick(r.name)}
              onMouseEnter={() => setActive(i)}
              className={cn(
                "flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-lg px-3 text-[14.5px]",
                i === active ? "bg-muted" : ""
              )}
            >
              {r.kind === "add" ? (
                <span className="flex items-center gap-2 font-semibold text-primary">
                  <PlusIcon className="size-4" aria-hidden /> Add &ldquo;{r.name}&rdquo;
                </span>
              ) : (
                <>
                  <span className="truncate">{r.name}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">{r.near ? "Close match" : r.group}</span>
                </>
              )}
            </li>
          ))}
        </ul>
      )}

      {close.length > 0 && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-amber-950 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-100">
          <p className="flex items-center gap-1.5 text-[13px] font-semibold">
            <InfoIcon className="size-4 shrink-0 text-amber-600 dark:text-amber-400" />
            Already in the list?
          </p>
          <p className="mt-0.5 text-xs text-amber-900/80 dark:text-amber-100/80">
            Use the existing {noun} so buyers find it in one place, or keep &ldquo;{typed}&rdquo; as a new one.
          </p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {close.map((s) => (
              <button
                key={s.name}
                type="button"
                onClick={() => pick(s.name)}
                className="inline-flex h-8 items-center rounded-full border border-amber-400 bg-white px-3 text-xs font-semibold text-amber-950 transition-colors hover:bg-amber-100 dark:bg-transparent dark:text-amber-100 dark:hover:bg-amber-900"
              >
                Use {s.name}
              </button>
            ))}
          </div>
        </div>
      )}

      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
