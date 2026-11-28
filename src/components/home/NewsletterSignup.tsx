"use client";

import { useActionState } from "react";
import { CheckCircleIcon } from "lucide-react";
import { subscribeNewsletter, type NewsletterState } from "@/actions/newsletter";

const initial: NewsletterState = { success: false };

/** "Stay in the loop" signup, styled for the dark footer. */
export default function NewsletterSignup() {
  const [state, action, pending] = useActionState(subscribeNewsletter, initial);

  return (
    <div className="flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
      <div className="flex flex-col gap-3 lg:gap-3.5">
        <span className="text-[13px] font-semibold text-white/75 sm:text-xs">Stay in the loop</span>
        <h2 className="text-[32px] leading-[1.08] sm:text-5xl sm:leading-[1.05]">
          New machines, <br className="hidden sm:inline" />
          straight to your inbox.
        </h2>
        <p className="text-[15px] leading-normal text-white/75 sm:text-base">
          We list new equipment every week. Inventory updates only — no spam.
        </p>
      </div>

      {state.success ? (
        <p className="flex items-center gap-2 text-base font-medium" role="status">
          <CheckCircleIcon className="size-5 text-forest-300" aria-hidden />
          You&apos;re on the list. We&apos;ll be in touch.
        </p>
      ) : (
        <div className="flex w-full flex-col gap-2 lg:w-auto">
          <form action={action} className="flex flex-col gap-2.5 sm:flex-row">
            <label className="sr-only" htmlFor="newsletter-email">
              Email address
            </label>
            <input
              id="newsletter-email"
              type="email"
              name="email"
              required
              placeholder="you@company.com"
              className="h-13 w-full rounded-control border border-white/35 bg-transparent px-5 text-base text-white outline-none placeholder:text-white/55 focus-visible:border-white focus-visible:ring-3 focus-visible:ring-white/25 sm:w-80"
            />
            <button
              type="submit"
              disabled={pending}
              className="h-13 shrink-0 rounded-control bg-white px-6 text-base font-semibold text-ink transition-colors hover:bg-white/90 disabled:opacity-60 sm:text-[15px]"
            >
              {pending ? "Signing up…" : "Notify me →"}
            </button>
          </form>
          {state.error && <p className="text-sm text-red-300">{state.error}</p>}
        </div>
      )}
    </div>
  );
}
