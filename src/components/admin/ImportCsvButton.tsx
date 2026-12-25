"use client";

import { useRef, useTransition } from "react";
import { UploadIcon } from "lucide-react";
import { toast } from "sonner";
import type { ImportResult } from "@/actions/leads";
import { Button } from "@/components/ui/Button";

// Server actions reject bodies over 1 MB.
const MAX_BYTES = 950_000;

/** Picks a CSV and hands it to `action`, a server action that loads it. */
export default function ImportCsvButton({
  action,
  label = "Import CSV",
}: {
  action: (data: FormData) => Promise<ImportResult>;
  label?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [pending, startTransition] = useTransition();

  const upload = (file: File) => {
    if (file.size > MAX_BYTES) {
      toast.error("That file is too big. Split it into files under 950 KB and import them one at a time.");
      return;
    }
    const data = new FormData();
    data.set("file", file);
    startTransition(async () => {
      try {
        const res = await action(data);
        if (res.ok) toast.success(res.message);
        else toast.error(res.message);
      } catch {
        toast.error("The import didn't finish. It's safe to try the same file again.");
      }
    });
  };

  return (
    <>
      <input
        ref={input}
        type="file"
        accept=".csv,text/csv"
        aria-label={label}
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) upload(file);
        }}
      />
      <Button size="sm" variant="outline" disabled={pending} onClick={() => input.current?.click()}>
        <UploadIcon className="mr-1 size-4" />
        {pending ? "Importing…" : label}
      </Button>
    </>
  );
}
