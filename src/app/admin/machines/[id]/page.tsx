import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import MachineForm from "@/components/admin/MachineForm";
import { getFormSuggestions } from "@/actions/suggestions";
import { serializeMachine } from "@/types";
import ListingLink from "@/components/admin/ListingLink";
import { publicListingUrl } from "@/lib/site-url";

export default async function EditMachinePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const machineId = parseInt(id);
  const [machine, suggestions, others] = await Promise.all([
    prisma.machine.findUnique({ where: { id: machineId } }),
    getFormSuggestions(),
    // Where a misplaced photo can go: drafts, newest first (phone captures land here).
    prisma.machine.findMany({
      where: { id: { not: machineId }, status: "DRAFT" },
      orderBy: { dateListed: "desc" },
      select: { id: true, title: true },
      take: 30,
    }),
  ]);
  if (!machine) notFound();

  return (
    <div className="max-w-3xl">
      <h1 className="mb-4 text-xl font-bold tracking-tight text-foreground">
        Edit: {machine.title}
      </h1>
      <ListingLink url={publicListingUrl(machine.slug)} status={machine.status} />
      <MachineForm machine={serializeMachine(machine)} suggestions={suggestions} moveTargets={others} />
    </div>
  );
}
