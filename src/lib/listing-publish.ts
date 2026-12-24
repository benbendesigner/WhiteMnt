/**
 * What a listing needs before it can be shown on the public site.
 * Drafts can be saved with just a title; Active and Pending listings
 * need these too.
 */
export type PublishField = "manufacturer" | "category" | "description";

export const PUBLISH_FIELD_LABEL: Record<PublishField, string> = {
  manufacturer: "manufacturer",
  category: "category",
  description: "description",
};

export function missingForPublish(m: {
  manufacturer?: string | null;
  category?: string | null;
  description?: string | null;
}): PublishField[] {
  const out: PublishField[] = [];
  if (!m.manufacturer?.trim()) out.push("manufacturer");
  if (!m.category?.trim()) out.push("category");
  if (!m.description?.trim()) out.push("description");
  return out;
}

/** "manufacturer, category and description" */
export function listFields(fields: PublishField[]): string {
  const words = fields.map((f) => PUBLISH_FIELD_LABEL[f]);
  if (words.length <= 1) return words.join("");
  return `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;
}
