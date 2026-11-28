import { SearchXIcon } from "lucide-react";

/** What visitors searched for on the inventory page and didn't find, last 30 days. */
export default function ZeroResultSearches({
  searches,
}: {
  searches: { query: string; n: number; last: Date }[];
}) {
  return (
    <section className="mt-5 rounded-lg border border-border bg-card p-4">
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <SearchXIcon className="size-4 text-muted-foreground" aria-hidden />
          Searches with no results
        </h2>
        <span className="text-xs text-muted-foreground">Last 30 days · people who searched</span>
      </div>
      <ul className="flex flex-wrap gap-2">
        {searches.map((s) => (
          <li
            key={s.query}
            title={`Last searched ${new Date(s.last).toLocaleDateString()}`}
            className="flex items-center gap-1.5 rounded-full border border-border bg-background py-1 pr-2 pl-3 text-sm text-foreground"
          >
            {s.query}
            <span className="rounded-full bg-muted px-1.5 text-xs font-semibold tabular-nums text-muted-foreground">
              {s.n}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
