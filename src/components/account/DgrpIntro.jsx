import Link from "next/link";
import { Coins } from "lucide-react";

// Page title and today's rate on My Account → Double Gold Rate Protection.
export function DgrpHeader({ rate }) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h1 className="text-lg font-bold tracking-tight text-zinc-900 md:text-2xl">Double Gold Rate Protection</h1>
        <p className="mt-1 text-[13px] text-zinc-500 md:text-base">Track your plans and pay your installments.</p>
      </div>
      <div className="flex items-center justify-between gap-6 rounded-xl bg-[#FEF5F1] px-4 py-3 sm:block sm:px-5 sm:text-right">
        <p className="text-[13px] text-zinc-600 sm:text-xs">Today&apos;s 24KT gold rate</p>
        <p className="text-sm font-bold text-[#5A413F] tabular-nums sm:mt-0.5 sm:text-base">{rate ? `₹${rate}/gm` : "—"}</p>
      </div>
    </div>
  );
}

export function DgrpEmpty() {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-zinc-200/70 bg-white px-6 py-12 text-center sm:rounded-3xl sm:py-16">
      <span className="flex size-14 items-center justify-center rounded-full bg-[#FEF5F1] text-[#5A413F]">
        <Coins size={24} strokeWidth={1.75} aria-hidden="true" />
      </span>
      <h2 className="mt-5 text-base font-bold text-zinc-900 sm:text-lg">No plans yet</h2>
      <p className="mt-2 max-w-xs text-[13px] leading-relaxed text-zinc-500 sm:max-w-sm sm:text-sm">
        Lock today&apos;s gold rate by paying just 10% now, and pay the rest in 3 or 6 monthly installments.
      </p>
      <Link
        prefetch={false}
        href="/collections/all"
        className="mt-6 inline-flex min-h-12 w-full max-w-xs items-center justify-center rounded-xl bg-[#5A413F] px-8 text-sm font-semibold text-white transition-colors hover:bg-[#463231] sm:w-auto"
      >
        Explore jewelry
      </Link>
    </div>
  );
}
