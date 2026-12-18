"use client";

import { MapPin } from "lucide-react";

/**
 * "Pick Up Today at: <store>" switch next to Store Pickup on collection pages.
 * ON  = that store's designs first (?availability_in_store=<store>).
 * OFF = the normal collection order.
 * The store name opens the store list (or the pincode popup) to change it.
 */
export default function PickupTodayToggle({ storeName = "", moreStores = 0, checked = false, onToggle, onChangeStore, compact = false }) {
  return (
    <div
      className={`inline-flex items-center gap-2.5 rounded-xl border border-[#D9CFCA] bg-white font-figtree text-[#2B1F1E] ${
        compact ? "w-full px-3 py-2 text-xs" : "px-3 py-1.5 text-sm"
      }`}
    >
      <span className={`flex shrink-0 items-center justify-center rounded-md bg-[#F4E9E3] text-[#5a413f] ${compact ? "h-6 w-6" : "h-7 w-7"}`}>
        <MapPin size={compact ? 14 : 16} />
      </span>
      <span className="min-w-0 flex-1 truncate whitespace-nowrap font-semibold">
        Pick Up Today at:{" "}
        <button type="button" onClick={onChangeStore} className="font-semibold text-[#5a413f] underline underline-offset-2 hover:text-[#b76f79] cursor-pointer">
          {storeName || "Select store"}
          {moreStores > 0 && <span className="ml-1.5">+{moreStores} {moreStores === 1 ? "Other" : "Others"}</span>}
        </button>
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={checked ? "Turn off pick up today" : "Turn on pick up today"}
        onClick={() => onToggle(!checked)}
        className={`relative ml-1 inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
          checked ? "bg-[#5a413f]" : "bg-[#D9CFCA]"
        }`}
      >
        <span
          className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${checked ? "translate-x-[22px]" : "translate-x-0.5"}`}
        />
      </button>
    </div>
  );
}
