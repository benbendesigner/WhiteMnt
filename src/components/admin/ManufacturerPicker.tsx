"use client";

import { useState } from "react";
import { InfoIcon } from "lucide-react";
import { Input } from "@/components/ui/Input";
import { NativeSelect } from "@/components/ui/Select";
import { similarManufacturers } from "@/lib/manufacturers";

const ADD_NEW = "__add_new__";

interface Props {
  value: string;
  onChange: (value: string) => void;
  options: string[];
  /** Required unless the listing is being saved as a draft. */
  required?: boolean;
  error?: string;
}

/**
 * Pick a manufacturer from the existing list, or add a new one.
 * New names show "did you mean" hints so the same company isn't
 * entered under a second spelling.
 */
export default function ManufacturerPicker({ value, onChange, options, required = true, error }: Props) {
  const [adding, setAdding] = useState(() => !!value && !options.includes(value));
  const similar = adding && value ? similarManufacturers(value, options) : [];

  if (!adding) {
    return (
      <NativeSelect
        label={required ? "Manufacturer *" : "Manufacturer"}
        id="manufacturer"
        name="manufacturer"
        required={required}
        value={value}
        onChange={(e) => {
          if (e.target.value === ADD_NEW) {
            setAdding(true);
            onChange("");
          } else {
            onChange(e.target.value);
          }
        }}
        error={error}
      >
        <option value="">Choose a manufacturer…</option>
        {options.map((m) => (
          <option key={m} value={m}>
            {m}
          </option>
        ))}
        <option value={ADD_NEW}>+ Add new manufacturer…</option>
      </NativeSelect>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <Input
        label={required ? "New manufacturer *" : "New manufacturer"}
        id="manufacturer"
        name="manufacturer"
        required={required}
        autoFocus
        value={value}
        onChange={(e) => onChange((e.target as HTMLInputElement).value)}
        placeholder="e.g. Komax"
        error={error}
      />
      {similar.length > 0 && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-amber-950 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-100">
          <p className="flex items-center gap-1.5 text-[13px] font-semibold">
            <InfoIcon className="size-4 shrink-0 text-amber-600 dark:text-amber-400" />
            Already in the list?
          </p>
          <p className="mt-0.5 text-xs text-amber-900/80 dark:text-amber-100/80">
            Use the existing name so buyers find it in one place.
          </p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {similar.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => {
                  onChange(s);
                  setAdding(false);
                }}
                className="inline-flex h-8 items-center rounded-full border border-amber-400 bg-white px-3 text-xs font-semibold text-amber-950 transition-colors hover:bg-amber-100 dark:bg-transparent dark:text-amber-100 dark:hover:bg-amber-900"
              >
                Use {s}
              </button>
            ))}
          </div>
        </div>
      )}
      <button
        type="button"
        onClick={() => {
          setAdding(false);
          onChange("");
        }}
        className="self-start text-xs font-semibold text-primary hover:text-foreground"
      >
        ← Back to the list
      </button>
    </div>
  );
}
