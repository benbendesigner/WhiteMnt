export default function SpecsTable({ specs }: { specs: unknown }) {
  if (!specs || typeof specs !== "object") return null;

  const entries = Object.entries(specs as Record<string, unknown>).filter(
    ([, v]) => v !== null && v !== undefined && v !== ""
  );

  if (entries.length === 0) return null;

  return (
    <dl className="divide-y divide-border">
      {entries.map(([key, value]) => (
        <div key={key} className="flex items-baseline justify-between gap-4 py-2.5">
          <dt className="shrink-0 text-xs font-semibold text-muted-foreground capitalize">
            {key.replace(/([A-Z])/g, " $1").trim()}
          </dt>
          <dd className="text-right text-[15px] font-medium text-foreground">
            {String(value)}
          </dd>
        </div>
      ))}
    </dl>
  );
}
