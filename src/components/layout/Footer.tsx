import { SITE_NAME } from "@/lib/constants";
import NewsletterSignup from "@/components/home/NewsletterSignup";

export default function Footer() {
  return (
    <footer className="bg-ink text-white">
      <div className="mx-auto flex max-w-7xl flex-col gap-10 px-5 pt-12 pb-8 sm:gap-14 sm:px-8 sm:pt-18 sm:pb-10">
        <NewsletterSignup />

        <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-2 border-t border-white/18 pt-6 text-[13px] text-white/60">
          <div className="flex items-center gap-2 sm:gap-4">
            <span className="font-semibold text-white/80">{SITE_NAME}</span>
            <span aria-hidden>·</span>
            <span>Wire Processing Equipment</span>
          </div>
          <span>&copy; {new Date().getFullYear()} {SITE_NAME}</span>
        </div>
      </div>
    </footer>
  );
}
