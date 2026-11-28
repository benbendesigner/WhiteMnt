"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Trash2Icon } from "lucide-react";
import { deleteMachine, updateMachineStatus } from "@/actions/machines";
import { Button } from "@/components/ui/Button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

/** "Delete listing" at the bottom of the edit page, with a confirm step and a gentler Draft option. */
export default function DeleteListingButton({ id, title, isDraft }: { id: number; title: string; isDraft: boolean }) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  return (
    <section className="mt-12 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-destructive/30 bg-destructive/5 p-4">
      <div className="flex flex-col gap-0.5">
        <h2 className="text-sm font-semibold text-foreground">Delete listing</h2>
        <p className="text-sm text-muted-foreground">Removes it from the site and admin for good. Its inquiries stay in the inbox.</p>
      </div>
      <Button variant="destructive" size="sm" onClick={() => setOpen(true)}>
        <Trash2Icon className="mr-1 size-4" />
        Delete listing
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent showCloseButton={false}>
          <DialogHeader>
            <DialogTitle>Delete this listing?</DialogTitle>
            <p className="text-sm text-muted-foreground">
              {title} will be deleted. This can&rsquo;t be undone.
              {!isDraft && " To take it off the site but keep it, set it to Draft instead."}
            </p>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setOpen(false)} disabled={pending}>
              Cancel
            </Button>
            {!isDraft && (
              <Button
                variant="outline"
                size="sm"
                disabled={pending}
                onClick={() =>
                  startTransition(async () => {
                    await updateMachineStatus(id, "DRAFT");
                    router.push("/admin/listings?tab=draft");
                  })
                }
              >
                Set to Draft
              </Button>
            )}
            <Button
              variant="destructive"
              size="sm"
              disabled={pending}
              onClick={() =>
                startTransition(async () => {
                  await deleteMachine(id);
                  router.push("/admin/listings");
                })
              }
            >
              {pending ? "Deleting…" : "Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
