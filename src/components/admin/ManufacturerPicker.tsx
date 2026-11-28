"use client";

import { useState } from "react";
import { Input } from "@/components/ui/Input";
import { NativeSelect } from "@/components/ui/Select";
import { similarManufacturers } from "@/lib/manufacturers";

const ADD_NEW = "__add_new__";

interface Props {
  value: string;
  onChange: (value: string) => void;
  options: string[];
  error?: string;
}

/**
 * Pick a manufacturer from the existing list, or add a new one.
 * New names show "did you mean" hints so the same company isn't
 * entered under a second spelling.
 */
export default function ManufacturerPicker({ value, onChange, options, error }: Props) {
  const [adding, setAdding] = useState(() => !!value && !options.includes(value));
  const similar = adding && value ? similarManufacturers(value, options) : [];

  if (!adding) {
    return (
      <NativeSelect
        label="Manufacturer *"
        id="manufacturer"
        name="manufacturer"
        required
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
    <div className="flex flex-col gap-1.5">
      <Input
        label="New manufacturer *"
        id="manufacturer"
        name="manufacturer"
        required
        autoFocus
        value={value}
        onChange={(e) => onChange((e.target as HTMLInputElement).value)}
        placeholder="e.g. Komax"
        error={error}
      />
      {similar.length > 0 && (
        <div className="rounded-control border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-100">
          <p className="font-semibold">Already in the list? Use the existing name so buyers find it:</p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {similar.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => {
                  onChange(s);
                  setAdding(false);
                }}
                className="rounded-full border border-amber-400 bg-white px-2.5 py-0.5 font-medium hover:bg-amber-100 dark:bg-transparent dark:hover:bg-amber-900"
              >
                {s}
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
