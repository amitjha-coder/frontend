"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { X, MapPin, Clock3, PhoneCall, Check, Loader2 } from "lucide-react";
import { useUserPincode } from "@/hooks/useUserPincode";
import { ALL_HANDLES, AVAILABILITY_PARAM, cacheKey, lookupStores, readCache, setPickupToday } from "@/lib/storePickup";
import StoreStatusPill from "./StoreStatusPill";
import { useMediaQueryState } from "@/hooks/useMediaQuery";

const CLOSE_MS = 220;

// ── Helpers ──────────────────────────────────────────────────────────────────
const DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
function todaysHours(hours) {
  if (!hours || typeof hours !== "object" || Array.isArray(hours)) return "";
  const today = DAYS[new Date().getDay()];
  return hours[today] || hours.daily || hours.all || hours.everyday || "";
}

function defaultSelection(view, currentHandles) {
  if (!view) return [];
  const handles = view.stores.map((s) => s.handle);
  const current = currentHandles.filter((h) => h && handles.includes(h));
  if (current.length) return current;
  const nearestWithStock = view.stores.find((s) => s.designs > 0);
  return nearestWithStock ? [nearestWithStock.handle] : [];
}

const SHIMMER_CSS = `
@keyframes lspShimmer { 0% { background-position: -480px 0; } 100% { background-position: 480px 0; } }
.lsp-shimmer { background: linear-gradient(90deg, #EFE6E1 0%, #FAF5F2 45%, #EFE6E1 90%); background-size: 960px 100%; animation: lspShimmer 1.3s linear infinite; border-radius: 6px; }
`;

function StoreCardSkeleton() {
  return (
    <div className="rounded-2xl bg-white border border-[#ECE4DF] p-4" aria-hidden="true">
      <div className="flex items-start justify-between gap-3">
        <div className="lsp-shimmer h-5 w-3/5" />
        <div className="lsp-shimmer h-6 w-6" />
      </div>
      <div className="lsp-shimmer mt-3 h-3.5 w-full" />
      <div className="lsp-shimmer mt-2 h-3.5 w-4/5" />
      <div className="lsp-shimmer mt-3 h-3.5 w-2/5" />
      <div className="mt-4 pt-3 border-t border-[#F2ECE8] flex gap-6">
        <div className="lsp-shimmer h-4 w-16" />
        <div className="lsp-shimmer h-4 w-24" />
      </div>
    </div>
  );
}

function StoreCard({ store, checked, onToggle, label }) {
  const hours = todaysHours(store.hours);
  const disabled = store.designs === 0;
  // All designs in the store (any collection). Hidden when it adds nothing:
  // no collection filter (store pages), or an older reply without the field.
  const total = Number(store.total_designs);
  const showTotal = Number.isFinite(total) && total > 0 && total !== store.designs;
  return (
    <div
      role="checkbox"
      aria-checked={checked}
      aria-disabled={disabled}
      tabIndex={disabled ? -1 : 0}
      onClick={() => !disabled && onToggle(store.handle)}
      onKeyDown={(e) => {
        if (!disabled && (e.key === " " || e.key === "Enter")) {
          e.preventDefault();
          onToggle(store.handle);
        }
      }}
      className={`rounded-2xl bg-white border p-4 transition-colors ${
        disabled
          ? "border-[#ECE4DF] opacity-60 cursor-not-allowed"
          : checked
          ? "border-[#5A413F] cursor-pointer"
          : "border-[#ECE4DF] hover:border-[#C9B8B1] cursor-pointer"
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <h3 className="font-figtree text-[15px] font-medium text-[#2B1F1E]">
          {store.display_name || store.name}
          {store.distance_km !== null && store.distance_km !== undefined && (
            <span className="text-[#696969]"> ({store.distance_km}km)</span>
          )}
          <StoreStatusPill status={store.status} />
        </h3>
        <span
          className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md border-2 transition-colors ${
            checked ? "border-[#5A413F] bg-[#F4E9E3]" : "border-[#2B1F1E]/70 bg-white"
          }`}
          aria-hidden="true"
        >
          {checked && <Check size={15} strokeWidth={3} className="text-[#5A413F]" />}
        </span>
      </div>

      {store.address && (
        <p className="mt-2 font-figtree text-sm text-[#696969] leading-relaxed line-clamp-2">
          {[store.address, store.city, store.pincode].filter(Boolean).join(", ")}
        </p>
      )}
      {hours && (
        <p className="mt-1.5 flex items-center gap-2 font-figtree text-sm text-[#696969]">
          <Clock3 size={16} /> {hours}
        </p>
      )}
      <p className={`mt-1.5 font-figtree text-sm font-semibold ${disabled ? "text-[#9B918D]" : "text-emerald-700"}`}>
        {disabled ? `No ${label} designs in store right now` : `${store.designs} ${label} ${store.designs === 1 ? "design" : "designs"} in store`}
      </p>

      {(store.map_link || store.phone || showTotal) && (
        <div className="mt-3 pt-3 border-t border-[#ECE4DF] flex flex-wrap items-center gap-x-6 gap-y-2">
          {store.map_link && (
            <a
              href={store.map_link}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="inline-flex items-center gap-1.5 font-figtree text-sm font-semibold text-[#2B1F1E] underline decoration-dotted underline-offset-4 cursor-pointer"
            >
              <MapPin size={17} /> Maps
            </a>
          )}
          {store.phone && (
            <a
              href={`tel:${store.phone}`}
              onClick={(e) => e.stopPropagation()}
              className="inline-flex items-center gap-1.5 font-figtree text-sm font-semibold text-[#2B1F1E] underline decoration-dotted underline-offset-4 cursor-pointer"
            >
              <PhoneCall size={17} /> Call Store
            </a>
          )}
          {showTotal && (
            <span className="ml-auto whitespace-nowrap font-figtree text-[13px] text-[#696969]">
              {total} {total === 1 ? "design" : "designs"}
              <span className="hidden sm:inline"> in store</span>
            </span>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * "Store Pickup" side sheet: pincode -> every Lucira store, nearest first, with
 * how many designs of this collection each has in hand (dashboard database).
 * Tick one or more stores -> View Designs opens
 * /collections/<first store>?in=<collection>&also=<other stores>.
 *
 * With a saved pincode the stores are fetched in the background as soon as the
 * page loads, so the sheet opens with data already in it.
 */
export default function StorePickupDrawer({
  open,
  onClose,
  collectionHandle = "",
  currentStoreHandle = "",
  currentAlsoHandles = [],
}) {
  const router = useRouter();
  const { pincode: savedPincode, commit } = useUserPincode();
  const within = ALL_HANDLES.has(String(collectionHandle).toLowerCase()) ? "" : collectionHandle;
  const label = within ? within.replace(/-/g, " ") : "jewellery";

  const [result, setResult] = useState(null); // last explicit search
  const [selection, setSelection] = useState(null); // { key, handles }
  const [editing, setEditing] = useState(false);
  const [pincode, setPincode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [closing, setClosing] = useState(false);
  const inputRef = useRef(null);
  // Mobile: a bottom sheet that slides up; desktop: the right-hand drawer.
  const isMobile = useMediaQueryState("(max-width: 767px)") === true;

  // Background preload for a saved pincode (no state change — just warms the cache).
  useEffect(() => {
    if (!savedPincode || savedPincode.length !== 6) return undefined;
    const run = () => lookupStores(savedPincode, within).catch(() => {});
    if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(run, { timeout: 2000 });
      return () => window.cancelIdleCallback?.(id);
    }
    const t = setTimeout(run, 300);
    return () => clearTimeout(t);
  }, [savedPincode, within]);

  // What the sheet shows: the last search for this collection, else the
  // cached result for the saved pincode (read synchronously -> no flash).
  const savedKey = cacheKey(savedPincode, within);
  const view = useMemo(() => {
    if (!open) return null;
    if (result && result.within === within) return result;
    return readCache(savedKey);
  }, [open, result, within, savedKey]);
  const viewKey = view ? cacheKey(view.pincode, within) : "";
  const currentHandles = useMemo(() => [currentStoreHandle, ...currentAlsoHandles], [currentStoreHandle, currentAlsoHandles]);
  const selected = selection && selection.key === viewKey ? selection.handles : defaultSelection(view, currentHandles);

  const search = async (value) => {
    const pin = String(value || "").replace(/\D/g, "").slice(0, 6);
    if (pin.length !== 6) {
      setError("Please enter a valid 6-digit pincode");
      return;
    }
    setError("");
    setLoading(true);
    try {
      const next = await lookupStores(pin, within);
      commit(pin);
      setResult(next);
      setSelection(null);
      setEditing(false);
    } catch (e) {
      setError(e.userFacing ? e.message : "Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  // Saved pincode but nothing cached yet (preload still running / failed): fetch with shimmer.
  useEffect(() => {
    if (!open || view || loading || editing || !savedKey) return;
    Promise.resolve().then(() => search(savedPincode));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, view, savedKey]);

  // Keyboard, scroll lock, and focus the field when there is nothing to show yet.
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === "Escape" && requestClose();
    window.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const t = !savedKey ? setTimeout(() => inputRef.current?.focus(), 320) : null;
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
      if (t) clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  function requestClose() {
    if (closing) return;
    setClosing(true);
    setTimeout(() => {
      setClosing(false);
      setEditing(false);
      setError("");
      onClose();
    }, CLOSE_MS);
  }

  const stores = view?.stores || [];
  const nearest = stores[0];
  const others = stores.slice(1);
  const showInput = editing || !view;
  const showSkeleton = loading;

  const toggle = (handle) =>
    setSelection({
      key: viewKey,
      handles: selected.includes(handle) ? selected.filter((h) => h !== handle) : [...selected, handle],
    });

  const viewDesigns = () => {
    const ordered = stores.filter((s) => selected.includes(s.handle)).map((s) => s.handle);
    if (!ordered.length) return;
    requestClose();
    if (!currentStoreHandle) {
      // Collection page: stay here, ticked stores' designs first. Saved in the
      // browser ("Pick Up Today" on), so the URL stays clean.
      setPickupToday({ on: true, handles: ordered, pincode: view?.pincode || savedPincode });
      const params = new URLSearchParams(window.location.search);
      if (params.has(AVAILABILITY_PARAM)) {
        params.delete(AVAILABILITY_PARAM);
        const qs = params.toString();
        router.replace(`${window.location.pathname}${qs ? `?${qs}` : ""}`, { scroll: false });
      }
      return;
    }
    // Store page (/collections/<store>): nearest ticked store is the page; the rest are added to it.
    const [primary, ...rest] = ordered;
    const params = new URLSearchParams();
    if (within) params.set("in", within);
    if (rest.length) params.set("also", rest.join(","));
    const qs = params.toString();
    router.push(`/collections/${primary}${qs ? `?${qs}` : ""}`);
  };

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div className="fixed inset-0 z-[1000]" role="dialog" aria-modal="true" aria-label="Stores near you">
      <style>{SHIMMER_CSS}</style>
      <div
        className={`absolute inset-0 bg-black/40 cursor-pointer ${
          closing ? "animate-out fade-out duration-200 fill-mode-forwards" : "animate-in fade-in duration-300"
        }`}
        onClick={requestClose}
      />
      <aside
        className={`absolute bg-[#FAF6F3] shadow-2xl flex flex-col ${
          isMobile ? "inset-x-0 bottom-0 rounded-t-2xl overflow-hidden" : "right-0 top-0 h-full w-full sm:w-[500px]"
        } ${
          closing
            ? `animate-out ${isMobile ? "slide-out-to-bottom" : "slide-out-to-right"} duration-200 ease-in fill-mode-forwards`
            : `animate-in ${isMobile ? "slide-in-from-bottom" : "slide-in-from-right"} duration-300 ease-out`
        }`}
        style={isMobile ? { height: "85dvh" } : undefined}
      >
        {isMobile && <div className="mx-auto mt-2.5 h-1.5 w-10 shrink-0 rounded-full bg-black/15" aria-hidden="true" />}
        <div className="flex items-center justify-between px-6 pt-6 pb-4">
          <h2 className="font-figtree text-lg font-semibold text-[#2B1F1E]">{view && !editing ? "Stores Near You" : "Check stores near your pincode"}</h2>
          <button type="button" onClick={requestClose} aria-label="Close" className="p-1.5 rounded-full hover:bg-black/5 cursor-pointer">
            <X size={22} />
          </button>
        </div>

        <div className="px-6">
          {!showInput ? (
            <div className="flex items-center gap-3 rounded-xl bg-white border border-[#ECE4DF] px-4 py-3.5">
              <MapPin size={20} className="text-[#2B1F1E] shrink-0" />
              <span className="flex-1 font-figtree text-[15px] text-[#2B1F1E]">{view.pincode}</span>
              <button
                type="button"
                onClick={() => {
                  setPincode(view.pincode);
                  setEditing(true);
                  setTimeout(() => inputRef.current?.select(), 30);
                }}
                className="font-figtree text-sm font-semibold text-[#2B1F1E] cursor-pointer"
              >
                Change
              </button>
            </div>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                search(pincode);
              }}
            >
              <div className="flex items-center gap-3 rounded-xl bg-white border border-[#ECE4DF] px-4 py-3 focus-within:border-[#5A413F]">
                <MapPin size={20} className="text-[#2B1F1E] shrink-0" />
                <input
                  ref={inputRef}
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="Enter Pincode"
                  value={pincode}
                  onChange={(e) => {
                    setPincode(e.target.value.replace(/\D/g, "").slice(0, 6));
                    setError("");
                  }}
                  className="flex-1 bg-transparent outline-none font-figtree text-[15px] text-[#2B1F1E] placeholder:text-[#9B918D]"
                />
                <button
                  type="submit"
                  disabled={pincode.length !== 6 || loading}
                  className="font-figtree text-sm font-semibold text-[#5A413F] disabled:text-[#C9C1BD] cursor-pointer disabled:cursor-not-allowed"
                >
                  {loading ? <Loader2 size={16} className="animate-spin" /> : "Submit"}
                </button>
              </div>
            </form>
          )}
          {error && <p className="mt-2 text-sm text-red-600 font-figtree">{error}</p>}
        </div>

        <div className="flex-1 overflow-y-auto px-6 pt-5 pb-28 space-y-3">
          {showSkeleton ? (
            <>
              <div className="lsp-shimmer h-4 w-32" />
              <StoreCardSkeleton />
              <div className="lsp-shimmer h-4 w-28 mt-4" />
              <StoreCardSkeleton />
              <StoreCardSkeleton />
            </>
          ) : view ? (
            <>
              {nearest && (
                <>
                  <p className="font-figtree text-sm text-[#2B1F1E]">Your Nearest Store</p>
                  <StoreCard store={nearest} checked={selected.includes(nearest.handle)} onToggle={toggle} label={label} />
                </>
              )}
              {others.length > 0 && (
                <>
                  <div className="flex items-center justify-between pt-3">
                    <p className="font-figtree text-sm text-[#2B1F1E]">Other Stores</p>
                    <p className="font-figtree text-xs text-[#696969]">(You can select multiple stores)</p>
                  </div>
                  {others.map((s) => (
                    <StoreCard key={s.handle} store={s} checked={selected.includes(s.handle)} onToggle={toggle} label={label} />
                  ))}
                </>
              )}
            </>
          ) : (
            <p className="font-figtree text-sm text-[#9B918D]">
              Enter your pincode to see Lucira stores nearest to you and the {label} designs each store has in hand.
            </p>
          )}
        </div>

        {view && !showSkeleton && (
          <div className="absolute bottom-0 left-0 right-0 bg-white px-6 py-4 shadow-[0_-8px_24px_-12px_rgba(0,0,0,0.25)]">
            <button
              type="button"
              onClick={viewDesigns}
              disabled={selected.length === 0}
              className="w-full rounded-full bg-[#5A413F] py-3.5 font-figtree text-base font-semibold text-white hover:bg-[#4a3432] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed transition-colors"
            >
              {selected.length > 1 ? `View Designs (${selected.length} stores)` : "View Designs"}
            </button>
          </div>
        )}
      </aside>
    </div>,
    document.body
  );
}
