const manufacturers = [
  { name: "Komax",       detail: "Wire processing" },
  { name: "Schleuniger", detail: "Stripping & cutting" },
  { name: "Metzner",     detail: "Cutting systems" },
  { name: "Artos",       detail: "Wire processing" },
  { name: "Carpenter",   detail: "Mfg. Co." },
  { name: "Eraser",      detail: "Wire prep" },
  { name: "Mecal",       detail: "Crimping" },
  { name: "Spectrum",    detail: "Technologies" },
  { name: "Laselec",     detail: "Laser marking" },
  { name: "Cirris",      detail: "Test systems" },
];

export default function ManufacturerLogos() {
  return (
    <section className="border-y border-border bg-card">
      <div className="mx-auto flex max-w-7xl flex-col gap-4 px-5 py-7 sm:px-8 lg:gap-6 lg:py-10">
        <span className="text-[13px] font-semibold text-muted-foreground sm:text-xs">
          Equipment we buy &amp; sell
        </span>
        {/* 2 → 5 columns. Rules run along the top on small screens and
            down the left once the row is wide enough to read as a strip. */}
        <ul className="grid grid-cols-2 gap-x-3 gap-y-1 sm:grid-cols-5 sm:gap-x-4 lg:gap-x-0 lg:gap-x-0 lg:gap-y-2">
          {manufacturers.map((m) => (
            <li
              key={m.name}
              className="flex flex-col gap-0.5 border-t border-border py-2.5 lg:gap-1 lg:border-t-0 lg:border-l lg:px-5 lg:py-3.5"
            >
              <span className="text-lg font-bold tracking-[-0.02em] lg:text-2xl lg:tracking-[-0.01em]">
                {m.name}
              </span>
              <span className="text-[12.5px] text-muted-foreground lg:text-xs lg:font-semibold lg:text-foreground/70">
                {m.detail}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
