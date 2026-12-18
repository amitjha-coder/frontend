"use client";

import React from "react";
import { ArrowRight } from "lucide-react";

export default function DgrpPdpBanner({
  advanceAmount = 0,
  monthlyEmi = 0,
  tenureMonths = 6,
  onClick,
}) {
  const formatPrice = (val) => {
    if (!val) return "0";
    return Number(val).toLocaleString("en-IN");
  };

  return (
    <div
      onClick={onClick}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && onClick?.()}
      className="group relative flex w-full flex-col sm:flex-row cursor-pointer select-none items-stretch overflow-hidden rounded-[8px] bg-[#FBF3EA] shadow-xs transition-all duration-200 hover:shadow-sm active:scale-[0.995]"
    >
      {/* Left Voucher Body */}
      <div className="flex flex-1 items-center gap-3 p-3.5 min-w-0">
        {/* Jewelry Padlock Icon with Keyhole & Gold Rim (desktop only: on mobile the text takes the full width) */}
        <div className="hidden sm:flex size-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#5D423F] to-[#432D2B] border border-[#D4AF37]/50 shadow-xs transition-transform duration-200 group-hover:scale-105">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className="w-5 h-5 text-[#F3C872]"
          >
            {/* Elegant Padlock Shackle */}
            <path
              d="M7.5 10V6.5C7.5 4.015 9.515 2 12 2C14.485 2 16.5 4.015 16.5 6.5V10"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
            />
            {/* Padlock Body */}
            <rect
              x="4.5"
              y="9.5"
              width="15"
              height="12"
              rx="2.5"
              stroke="currentColor"
              strokeWidth="1.9"
              fill="#523A37"
            />
            {/* Keyhole */}
            <circle cx="12" cy="14.2" r="1.3" fill="currentColor" />
            <path
              d="M12 15.5V17.8"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          </svg>
        </div>

        {/* Text Content: the monthly installment leads, so the plan reads as an installment plan */}
        <div className="min-w-0 flex-1">
          <div className="font-figtree font-bold tracking-[0.05em] text-[#8A6A3A] uppercase text-[11px] sm:text-xs">
            Double Gold Rate Protection
          </div>
          <div
            className="my-[2px] font-figtree font-semibold text-[#3B2A25] text-[16px] md:text-[1.1rem] leading-snug"
            style={{ margin: "2px 0" }}
          >
            {"₹"}{formatPrice(monthlyEmi)}/month{" "}
            <span className="whitespace-nowrap">&times; {tenureMonths} months</span>
          </div>
          <div className="font-figtree font-semibold text-[#6B5249] text-[11.5px] sm:text-xs leading-snug">
            Pay {"₹"}{formatPrice(advanceAmount)} (10% down payment) today to lock today&apos;s gold rate at 0% interest
          </div>
        </div>
      </div>

      {/* Perforated Coupon Stub. Mobile: a tear-off strip under the text with a "View plan →" link,
          so it does not compete with the dark ADD TO CART button below it. From sm up: the right-hand
          stub with the filled button, as before. */}
      <div className="flex flex-col items-stretch sm:items-center justify-center border-t-[1.5px] sm:border-t-0 sm:border-l-[1.5px] border-dashed border-[#D9BF9C] bg-[#F5E7D4]/60 px-3.5 sm:px-4 py-0 sm:py-3 sm:min-w-[104px] shrink-0 transition-colors group-hover:bg-[#F5E7D4]">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onClick?.();
          }}
          className="flex w-full min-h-11 items-center justify-center gap-1.5 font-figtree text-[14px] font-semibold text-[#5A413F] whitespace-nowrap cursor-pointer transition-colors active:scale-95 sm:min-h-0 sm:w-auto sm:rounded-[4px] sm:bg-[#5A413F] sm:px-3.5 sm:py-1.5 sm:text-[13px] sm:font-medium sm:text-[#FBF3EA] sm:shadow-xs sm:hover:bg-[#4A312F]"
        >
          View plan
          <ArrowRight
            size={16}
            aria-hidden="true"
            className="sm:hidden transition-transform duration-200 group-hover:translate-x-0.5"
          />
        </button>
      </div>
    </div>
  );
}
