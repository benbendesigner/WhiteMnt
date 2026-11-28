import MachineCard from "@/components/inventory/MachineCard";
import SectionHeader from "@/components/ui/SectionHeader";
import type { MachineCardData } from "@/types";

export default function FeaturedEquipment({
  curated,
  machines,
}: {
  curated: boolean;
  machines: MachineCardData[];
}) {
  if (machines.length === 0) return null;

  return (
    <section className="mx-auto flex max-w-7xl flex-col gap-5 py-10 sm:gap-7 sm:px-8 sm:pt-12 sm:pb-24">
      <SectionHeader
        className="px-5 sm:px-0"
        eyebrow={curated ? "Hand picked" : "Just in"}
        title={curated ? "Featured equipment" : "Recently listed"}
        action={{ href: "/inventory", label: "See all" }}
      />

      {/* Phones: swipeable row that peeks the next card.
          Tablet and up: 2- then 4-column grid. */}
      <ul className="flex snap-x snap-mandatory scroll-px-5 gap-3 overflow-x-auto px-5 pb-1 [scrollbar-width:none] sm:grid sm:snap-none sm:grid-cols-2 sm:gap-6 sm:overflow-visible sm:px-0 lg:grid-cols-4">
        {machines.map((machine) => (
          <li key={machine.id} className="w-[280px] shrink-0 snap-start sm:w-auto">
            <MachineCard machine={machine} />
          </li>
        ))}
      </ul>
    </section>
  );
}
