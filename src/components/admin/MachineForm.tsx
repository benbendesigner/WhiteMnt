"use client";

import { useActionState, useState, useId, useEffect, useRef, useTransition, type FormEvent } from "react";
import { toast } from "sonner";
import { createMachine, updateMachine, type MachineFormState } from "@/actions/machines";
import ImageUploader, { type MoveTarget, type UploadedImage } from "./ImageUploader";
import SpecsEditor from "./SpecsEditor";
import ManufacturerPicker from "./ManufacturerPicker";
import { normalizeManufacturer } from "@/lib/manufacturers";
import { Input } from "@/components/ui/Input";
import { Textarea } from "@/components/ui/Textarea";
import { NativeSelect } from "@/components/ui/Select";
import { Button } from "@/components/ui/Button";
import type { MachineImage, SerializedMachine } from "@/types";
import type { FormSuggestions } from "@/actions/suggestions";
import { SPEC_PRESETS } from "@/lib/constants";
import { isPhoneNote } from "@/lib/listing-publish";

interface Props {
  machine?: SerializedMachine;
  suggestions: FormSuggestions;
  /** Listings a photo can be moved to (edit page only). */
  moveTargets?: MoveTarget[];
}

const initial: MachineFormState = { success: false };

// Field ids in the order they appear, with the names used in error messages.
const FIELD_ORDER: [string, string][] = [
  ["title", "Title"],
  ["manufacturer", "Manufacturer"],
  ["category", "Category"],
  ["condition", "Condition"],
  ["quantity", "Quantity"],
  ["description", "Description"],
  ["price", "Price"],
  ["comparablePrice", "Comparable price"],
  ["status", "Listing status"],
  ["contactEmail", "Contact email"],
];

export default function MachineForm({ machine, suggestions, moveTargets }: Props) {
  const action = machine ? updateMachine.bind(null, machine.id) : createMachine;
  const [state, formAction, pending] = useActionState(action, initial);
  const [, startTransition] = useTransition();

  // Submit through a transition instead of <form action>: React resets a
  // form after an action passed to `action`, which wiped price, serial
  // number and the checkboxes whenever the server rejected a save.
  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(() => formAction(fd));
  }

  const isFirstRender = useRef(true);
  useEffect(() => {
    if (isFirstRender.current) { isFirstRender.current = false; return; }
    if (state.success) {
      toast.success(state.message ?? "Listing saved.");
    } else if (state.message) {
      toast.error(state.message);
    } else if (state.errors) {
      const bad = FIELD_ORDER.filter(([key]) => state.errors?.[key]?.length);
      toast.error(
        bad.length ? `Please fix: ${bad.map(([, label]) => label).join(", ")}.` : "Please fix the errors below."
      );
      const first = bad[0] && document.getElementById(bad[0][0]);
      if (first) {
        first.scrollIntoView({ behavior: "smooth", block: "center" });
        first.focus({ preventScroll: true });
      }
    }
  }, [state]);

  // Field state (needed for AI draft + spec preset)
  const [title, setTitle] = useState(machine?.title ?? "");
  const [manufacturer, setManufacturer] = useState(() =>
    machine?.manufacturer ? normalizeManufacturer(machine.manufacturer, suggestions.manufacturers) : ""
  );
  const [category, setCategory] = useState(machine?.category ?? "");
  const [model, setModel] = useState(machine?.model ?? "");
  const [condition, setCondition] = useState<string>(machine?.condition ?? "USED");
  const [status, setStatus] = useState<string>(machine?.status ?? "DRAFT");
  const [description, setDescription] = useState(machine?.description ?? "");
  // Drafts can be saved with just a title; anything public needs the rest.
  const publishing = status !== "DRAFT";

  const [images, setImages] = useState<UploadedImage[]>(() => {
    if (!machine?.images) return [];
    const imgs = machine.images as MachineImage[];
    return [...imgs]
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
      .map((img) => ({
        ...img,
        cloudinaryId: img.cloudinaryId,
        altText: img.altText ?? "",
        sortOrder: img.sortOrder ?? 0,
      }));
  });

  const [seenPhotos] = useState(() =>
    JSON.stringify(((machine?.images as MachineImage[] | null) ?? []).map((i) => i.photoId).filter(Boolean))
  );

  const [specRows, setSpecRows] = useState<{ key: string; value: string }[]>(() => {
    if (!machine?.specs || typeof machine.specs !== "object") return [];
    return Object.entries(machine.specs as Record<string, string>).map(([key, value]) => ({
      key,
      value: String(value),
    }));
  });

  const specsJson = JSON.stringify(
    Object.fromEntries(specRows.filter((r) => r.key).map((r) => [r.key, r.value]))
  );

  // Derived filtered lists based on current manufacturer
  const filteredCategories = manufacturer
    ? (suggestions.categoriesByManufacturer[manufacturer] ?? suggestions.categories)
    : suggestions.categories;

  const filteredModels = manufacturer
    ? (suggestions.modelsByManufacturer[manufacturer] ?? suggestions.models)
    : suggestions.models;

  function handleManufacturerChange(value: string) {
    setManufacturer(value);
    // Clear category/model if they're no longer valid for this manufacturer
    const validCats = value ? (suggestions.categoriesByManufacturer[value] ?? []) : suggestions.categories;
    if (value && category && !validCats.includes(category)) setCategory("");
    const validModels = value ? (suggestions.modelsByManufacturer[value] ?? []) : suggestions.models;
    if (value && model && !validModels.includes(model)) setModel("");
  }

  // Auto-apply spec preset when category changes
  function handleCategoryChange(value: string) {
    setCategory(value);
    if (!value) return;
    const slug = value.toLowerCase().replace(/\s+/g, "-");
    const preset = SPEC_PRESETS[slug] ?? SPEC_PRESETS.default;
    if (!preset) return;
    const existingKeys = new Set(specRows.map((r) => r.key));
    const toAdd = preset
      .filter((p) => !existingKeys.has(p.key))
      .map((p) => ({ key: p.key, value: "" }));
    if (toAdd.length > 0) setSpecRows((prev) => [...prev, ...toAdd]);
  }

  const catListId = useId();
  const modelListId = useId();

  return (
    <form onSubmit={handleSubmit} className="space-y-8">

      <input type="hidden" name="specs" value={specsJson} />
      <input type="hidden" name="images" value={JSON.stringify(images)} />
      {/* Phone photos this page loaded with; any newer ones arriving while it's open are kept on save. */}
      <input type="hidden" name="seenPhotos" value={seenPhotos} />

      {/* Datalists — category and model filter based on selected manufacturer */}
      <datalist id={catListId}>
        {filteredCategories.map((c) => <option key={c} value={c} />)}
      </datalist>
      <datalist id={modelListId}>
        {filteredModels.map((m) => <option key={m} value={m} />)}
      </datalist>

      {/* ── Basic Info ─────────────────────────────────────── */}
      <section className="space-y-4">
        <h2 className="border-b border-border pb-2 text-base font-semibold text-foreground">
          Basic info
        </h2>
        <Input
          label="Title *"
          id="title"
          name="title"
          required
          value={title}
          onChange={(e) => setTitle((e.target as HTMLInputElement).value)}
          placeholder="e.g. Komax Alpha 488 Wire Stripper"
          error={state.errors?.title?.[0]}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <ManufacturerPicker
            value={manufacturer}
            onChange={handleManufacturerChange}
            options={suggestions.manufacturers}
            required={publishing}
            error={state.errors?.manufacturer?.[0]}
          />
          <Input
            label={publishing ? "Category *" : "Category"}
            id="category"
            name="category"
            required={publishing}
            value={category}
            onChange={(e) => handleCategoryChange((e.target as HTMLInputElement).value)}
            placeholder="e.g. Wire Strippers"
            list={catListId}
            error={state.errors?.category?.[0]}
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Model"
            id="model"
            name="model"
            value={model}
            onChange={(e) => setModel((e.target as HTMLInputElement).value)}
            placeholder="e.g. Alpha 488"
            list={modelListId}
          />
          <Input
            label="Serial number"
            id="serialNumber"
            name="serialNumber"
            defaultValue={machine?.serialNumber ?? ""}
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <NativeSelect
            label="Condition"
            id="condition"
            name="condition"
            value={condition}
            onChange={(e) => setCondition(e.target.value)}
            error={state.errors?.condition?.[0]}
          >
            <option value="USED">Used</option>
            <option value="REFURBISHED">Refurbished</option>
            <option value="NEW">New</option>
            <option value="PARTS_ONLY">Parts only</option>
          </NativeSelect>
          <Input
            label="Quantity"
            id="quantity"
            name="quantity"
            type="number"
            min="1"
            defaultValue={String(machine?.quantity ?? 1)}
          />
        </div>
      </section>

      {/* ── Description ────────────────────────────────────── */}
      <section className="space-y-4">
        <h2 className="border-b border-border pb-2 text-base font-semibold text-foreground">Description</h2>
        <Textarea
          label={publishing ? "Description *" : "Description"}
          id="description"
          name="description"
          required={publishing}
          rows={7}
          value={description}
          onChange={(e) => setDescription((e.target as HTMLTextAreaElement).value)}
          placeholder="Describe the machine's condition, what's included, any recent service, etc."
          error={state.errors?.description?.[0]}
        />
        {isPhoneNote(description) && (
          <p className="-mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-950">
            This is your note from the phone, not a description yet. Buyers will never see it: the listing
            can&apos;t go Active or Pending until you replace it with the description you want them to read.
          </p>
        )}
      </section>

      {/* ── Photos ─────────────────────────────────────────── */}
      <section className="space-y-4">
        <h2 className="border-b border-border pb-2 text-base font-semibold text-foreground">
          Photos
        </h2>
        <ImageUploader value={images} onChange={setImages} machineId={machine?.id} moveTargets={moveTargets} />
      </section>

      {/* ── Specifications ─────────────────────────────────── */}
      <section className="space-y-4">
        <h2 className="border-b border-border pb-2 text-base font-semibold text-foreground">
          Specifications
        </h2>
        <SpecsEditor value={specRows} onChange={setSpecRows} category={category} />
      </section>

      {/* ── Pricing ────────────────────────────────────────── */}
      <section className="space-y-4">
        <h2 className="border-b border-border pb-2 text-base font-semibold text-foreground">
          Pricing
        </h2>
        <div className="flex items-center gap-3">
          <input
            type="checkbox"
            id="callForPrice"
            name="callForPrice"
            defaultChecked={machine?.callForPrice ?? true}
            className="accent-primary"
          />
          <label htmlFor="callForPrice" className="text-sm text-foreground/80">
            Display &quot;Call for price&quot; instead of a number
          </label>
        </div>
        <Input
          label="Price (USD)"
          id="price"
          name="price"
          type="number"
          min="0"
          step="0.01"
          defaultValue={machine?.price ? String(machine.price) : ""}
          placeholder="e.g. 8500"
          error={state.errors?.price?.[0]}
        />
        <Input
          label="Comparable market price (USD) — internal only, not shown on site"
          id="comparablePrice"
          name="comparablePrice"
          type="number"
          min="0"
          step="0.01"
          defaultValue={machine?.comparablePrice ? String(machine.comparablePrice) : ""}
          placeholder="e.g. 12000"
          error={state.errors?.comparablePrice?.[0]}
        />
      </section>

      {/* ── Status ─────────────────────────────────────────── */}
      <section className="space-y-4">
        <h2 className="border-b border-border pb-2 text-base font-semibold text-foreground">
          Status
        </h2>
        <NativeSelect
          label="Listing status"
          id="status"
          name="status"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          error={state.errors?.status?.[0]}
        >
          <option value="DRAFT">Draft — not visible to public</option>
          <option value="ACTIVE">Active — live on site</option>
          <option value="PENDING">Pending sale — visible but marked</option>
          <option value="SOLD">Sold — hidden from listings</option>
        </NativeSelect>
        <p className="-mt-2 text-xs text-muted-foreground">
          {publishing
            ? "Active and Pending listings need a title, manufacturer, category and description."
            : "A draft can be saved with just a title. Fill in the rest before making it Active."}
        </p>
        <div className="flex items-start gap-3">
          <input
            type="checkbox"
            id="featured"
            name="featured"
            defaultChecked={machine?.featured ?? false}
            className="mt-0.5 accent-primary"
          />
          <label htmlFor="featured" className="text-sm text-foreground/80">
            Feature on homepage
            <span className="mt-0.5 block text-xs text-muted-foreground">
              Featured listings fill the homepage carousel. The listing must also be Active or
              Pending to appear.
            </span>
          </label>
        </div>
      </section>

      {/* ── Contact Override ───────────────────────────────── */}
      <details className="rounded-lg border border-border">
        <summary className="cursor-pointer px-4 py-3 text-sm font-medium text-foreground">
          Contact override (optional)
        </summary>
        <div className="space-y-3 p-4">
          <p className="text-xs text-muted-foreground">
            Override the site-wide contact info for this specific listing.
          </p>
          <Input label="Contact email" id="contactEmail" name="contactEmail" type="email" defaultValue={machine?.contactEmail ?? ""} />
          <Input label="Contact phone" id="contactPhone" name="contactPhone" defaultValue={machine?.contactPhone ?? ""} />
          <Input label="Contact note" id="contactNote" name="contactNote" defaultValue={machine?.contactNote ?? ""} placeholder="e.g. Ask for John about this machine" />
        </div>
      </details>

      <div className="flex gap-3 border-t border-border pt-4">
        <Button type="submit" disabled={pending} size="lg">
          {pending ? "Saving..." : machine ? "Save changes" : "Create listing"}
        </Button>
        <Button type="button" variant="secondary" size="lg" onClick={() => history.back()}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
