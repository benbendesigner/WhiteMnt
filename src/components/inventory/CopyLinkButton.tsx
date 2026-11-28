"use client";

import { useState } from "react";
import { LinkIcon, CheckIcon } from "lucide-react";
import { Button } from "@/components/ui/Button";

export default function CopyLinkButton() {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // fallback for browsers that block clipboard without user gesture
    }
  }

  return (
    <Button variant="outline" size="sm" onClick={handleCopy}>
      {copied ? (
        <CheckIcon className="size-3.5 text-primary" />
      ) : (
        <LinkIcon className="size-3.5" />
      )}
      {copied ? "Copied!" : "Copy link"}
    </Button>
  );
}
