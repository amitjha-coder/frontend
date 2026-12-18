"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X, ArrowRight, LocateFixed, Loader2, Store as StoreIcon } from "lucide-react";
import { lookupStores, pickupWithin, pincodeFromCurrentLocation } from "@/lib/storePickup";
import { useMediaQueryState } from "@/hooks/useMediaQuery";

/**
 * "Browse Designs In Stores": the pincode popup that opens from Store Pickup
 * when the shopper has no saved pincode yet. On a valid pincode it calls
 * onResolved(pincode, stores) with the dashboard stores, nearest first.
 */
export default function StorePincodePopup({ open, onClose, collectionHandle = "", onResolved }) {
  const [pincode, setPincode] = useState("");
  const [busy, setBusy] = useState(""); // "" | "pincode" | "location"
  const [error, setError] = useState("");
  const inputRef = useRef(null);
  const within = pickupWithin(collectionHandle);
  // Mobile: a bottom sheet that slides up; desktop: the centred popup.
  const isMobile = useMediaQueryState("(max-width: 767px)") === true;

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const t = setTimeout(() => inputRef.current?.focus(), 150);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
      clearTimeout(t);
    };
  }, [open, onClose]);

  const submit = async (value, mode = "pincode") => {
    const pin = String(value || "").replace(/\D/g, "").slice(0, 6);
    if (pin.length !== 6) {
      setError("Please enter a valid 6-digit pincode");
      return;
    }
    setError("");
    setBusy(mode);
    try {
      const result = await lookupStores(pin, within);
      onResolved(pin, result.stores || []);
    } catch (e) {
      setError(e.userFacing ? e.message : "Something went wrong. Please try again.");
    } finally {
      setBusy("");
    }
  };

  const useLocation = async () => {
    setError("");
    setBusy("location");
    try {
      const pin = await pincodeFromCurrentLocation();
      setPincode(pin);
      await submit(pin, "location");
    } catch (e) {
      setError(e.userFacing ? e.message : "Something went wrong. Please try again.");
      setBusy("");
    }
  };

  if (!open || typeof document === "undefined") return null;
  const ready = pincode.length === 6 && !busy;

  return createPortal(
    <div
      className={`fixed inset-0 z-[1000] flex justify-center ${isMobile ? "items-end" : "items-center p-4"}`}
      role="dialog"
      aria-modal="true"
      aria-label="Browse designs in stores"
    >
      <div className="absolute inset-0 bg-black/40 cursor-pointer animate-in fade-in duration-200" onClick={onClose} />
      <div
        className={`relative w-full bg-white text-center shadow-2xl ${
          isMobile
            ? "overflow-y-auto rounded-t-2xl px-6 pt-8 animate-in slide-in-from-bottom duration-300 ease-out"
            : "max-w-[560px] overflow-hidden rounded-2xl px-6 pb-10 pt-8 animate-in fade-in zoom-in-95 duration-200 sm:px-12"
        }`}
        style={isMobile ? { maxHeight: "90dvh", paddingBottom: "calc(2.5rem + env(safe-area-inset-bottom))" } : undefined}
      >
        {isMobile && <div className="absolute left-1/2 top-2.5 h-1.5 w-10 -translate-x-1/2 rounded-full bg-black/15" aria-hidden="true" />}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute right-4 top-4 rounded-full p-1.5 text-zinc-500 hover:bg-zinc-100 cursor-pointer"
        >
          <X size={20} />
        </button>

        {/* Store icon on a soft glow */}
        <div className="relative mx-auto mb-4 flex h-32 w-32 items-center justify-center">
          <div
            className="absolute inset-0 rounded-full"
            style={{ background: "radial-gradient(circle, rgba(183,111,121,0.30) 0%, rgba(244,233,227,0.85) 40%, rgba(255,255,255,0) 70%)" }}
          />
          <span className="relative flex h-16 w-16 items-center justify-center rounded-full bg-[#5a413f] text-white shadow-md">
            <StoreIcon size={30} strokeWidth={1.75} aria-hidden="true" />
          </span>
        </div>

        <h2 className="font-abhaya text-[1.75rem] font-extrabold text-[#2B1F1E]">Browse Designs In Stores</h2>
        <p className="mx-auto mt-4 max-w-[420px] font-figtree text-[15px] leading-relaxed text-[#696969]">
          Find your nearest store by entering your pincode. Shop your favourite ready-to-buy designs online and pick them up from a
          store on the same day.
        </p>

        <form
          className="mx-auto mt-10 flex max-w-[350px] items-center gap-2 rounded-xl border border-[#E6DCD8] bg-[#FEF5F1] py-2 pl-3 pr-2 focus-within:border-[#5a413f]"
          onSubmit={(e) => {
            e.preventDefault();
            submit(pincode);
          }}
        >
          <LocateFixed size={18} className="shrink-0 text-[#5a413f]" />
          <input
            ref={inputRef}
            type="text"
            inputMode="numeric"
            autoComplete="postal-code"
            maxLength={6}
            value={pincode}
            onChange={(e) => {
              setPincode(e.target.value.replace(/\D/g, "").slice(0, 6));
              if (error) setError("");
            }}
            placeholder="Enter Pincode"
            aria-label="Pincode"
            className="min-w-0 flex-1 bg-transparent font-figtree text-sm font-semibold text-[#2B1F1E] outline-none placeholder:text-[#8C7A75]"
          />
          <button
            type="submit"
            disabled={!ready}
            aria-label="Find stores"
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#5a413f] text-white shadow-sm transition-opacity ${
              ready ? "hover:bg-[#4a3533] cursor-pointer" : "opacity-60 cursor-not-allowed"
            }`}
          >
            {busy === "pincode" ? <Loader2 size={18} className="animate-spin" /> : <ArrowRight size={18} />}
          </button>
        </form>

        {error && <p className="mt-3 font-figtree text-sm text-red-600">{error}</p>}

        <button
          type="button"
          onClick={useLocation}
          disabled={Boolean(busy)}
          className="mt-6 inline-flex items-center gap-1.5 font-figtree text-sm font-semibold text-[#5a413f] underline underline-offset-2 hover:text-[#b76f79] cursor-pointer disabled:opacity-60"
        >
          {busy === "location" && <Loader2 size={14} className="animate-spin" />}
          Use your current location
        </button>
      </div>
    </div>,
    document.body
  );
}
