"use client";

import { useActionState, useState, useTransition, type FormEvent } from "react";
import NameField from "./NameField";
import { manufacturerAlias } from "@/lib/manufacturers";
import { FILTER_CATEGORIES } from "@/lib/inventory-filters";
import { createWantedItem, updateWantedItem, type WantedFormState } from "@/actions/wanted";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";
import { NativeSelect } from "@/components/ui/Select";
import { Button } from "@/components/ui/Button";
import type { WantedItem } from "@/generated/prisma/client";

interface Props {
  item?: WantedItem;
  /** Existing names to suggest, from listings and other Wanted items. */
  manufacturers?: string[];
  categories?: string[];
}

const initial: WantedFormState = { success: false };

export default function WantedForm({ item, manufacturers = [], categories = [] }: Props) {
  const [manufacturer, setManufacturer] = useState(item?.manufacturer ?? "");
  const [category, setCategory] = useState(item?.category ?? "");
  const action = item ? updateWantedItem.bind(null, item.id) : createWantedItem;
  const [state, formAction, pending] = useActionState(action, initial);
  const [, startTransition] = useTransition();

  // Submit through a transition so a rejected save keeps what was typed
  // (React resets forms after an action passed to `action`).
  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(() => formAction(fd));
  }

  function err(field: string) {
    return state.errors?.[field]?.[0];
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div className="space-y-1.5">
        <label className="text-sm font-medium text-foreground">Title</label>
        <Input name="title" defaultValue={item?.title} placeholder="e.g. Komax Alpha 355" />
        {err("title") && <p className="text-xs text-destructive">{err("title")}</p>}
      </div>

      <NameField
        id="manufacturer"
        name="manufacturer"
        label="Manufacturer"
        noun="manufacturer"
        value={manufacturer}
        onChange={setManufacturer}
        groups={[{ label: "On the site", names: manufacturers }]}
        aliasFor={manufacturerAlias}
        placeholder="Start typing, e.g. Komax"
        error={err("manufacturer")}
      />

      <NameField
        id="category"
        name="category"
        label="Category"
        noun="category"
        value={category}
        onChange={setCategory}
        groups={[
          { label: "On the site", names: categories },
          { label: "Inventory filter", names: FILTER_CATEGORIES },
        ]}
        placeholder="e.g. Wire Processing"
        error={err("category")}
      />

      <div className="space-y-1.5">
        <label className="text-sm font-medium text-foreground">
          Description <span className="font-normal text-muted-foreground">(optional)</span>
        </label>
        <Textarea
          name="description"
          defaultValue={item?.description}
          rows={4}
          placeholder="Describe what you're looking for..."
        />
        {err("description") && <p className="text-xs text-destructive">{err("description")}</p>}
      </div>

      <div className="space-y-1.5">
        <label className="text-sm font-medium text-foreground">Status</label>
        <NativeSelect name="status" defaultValue={item?.status ?? "ACTIVE"}>
          <option value="ACTIVE">Active</option>
          <option value="CLOSED">Closed</option>
        </NativeSelect>
      </div>

      <div className="flex gap-3 pt-2">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving..." : item ? "Save changes" : "Create"}
        </Button>
        <Button type="button" variant="outline" render={<a href="/admin/wanted" />}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
