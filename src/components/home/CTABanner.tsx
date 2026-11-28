import Link from "next/link";
import { Button } from "@/components/ui/Button";

/** Green "We're actively buying" band. */
export default function CTABanner() {
  return (
    <section className="bg-primary text-primary-foreground">
      <div className="mx-auto flex max-w-7xl flex-col gap-8 px-5 py-11 sm:px-8 sm:py-20 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex max-w-[720px] flex-col gap-3.5">
          <span className="text-[13px] font-semibold text-white/80 sm:text-xs">Selling equipment?</span>
          <h2 className="text-[34px] leading-[1.05] tracking-[-0.035em] sm:text-[56px] sm:tracking-[-0.04em]">
            We&apos;re actively buying.
          </h2>
          <p className="text-[15.5px] leading-normal text-white/85 sm:text-[17px]">
            Single machines, a shelf of applicators, or a whole plant. Browse our wanted list or
            tell us what you have.
          </p>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
          <Button
            className="h-13 bg-background px-6 text-base text-foreground hover:bg-white sm:h-12 sm:text-[15px]"
            render={<Link href="/wanted" />}
          >
            View wanted list →
          </Button>
          <Button
            variant="outline"
            className="h-13 border-white bg-transparent px-6 text-base text-white hover:border-white hover:bg-white/10 hover:text-white sm:h-12 sm:text-[15px]"
            render={<Link href="/contact" />}
          >
            Contact us
          </Button>
        </div>
      </div>
    </section>
  );
}
