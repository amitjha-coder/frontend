"use client";

// Store Pickup: pincode -> dashboard stores, nearest first, with how many
// designs of a collection each holds. Shared by the Store Pickup sheet, the
// "Browse Designs In Stores" pincode popup and the collection page's
// ?availability_in_store= ordering, so all three use one cached lookup.

import { apiFetch } from "@/lib/api";
import { getNearbyStores } from "@/lib/dashboardStores";

/** Collection handles that mean "all jewellery" (no category filter). */
export const ALL_HANDLES = new Set(["", "all", "jewelry", "jewellery"]);
export const pickupWithin = (collectionHandle) =>
  ALL_HANDLES.has(String(collectionHandle || "").toLowerCase()) ? "" : String(collectionHandle || "");

/** URL parameter on collection pages: chosen stores, nearest first (comma list of store handles). */
export const AVAILABILITY_PARAM = "availability_in_store";

export function parseStoreParam(value) {
  const seen = new Set();
  return String(value || "")
    .split(",")
    .map((h) => h.trim().toLowerCase())
    .filter((h) => h && !seen.has(h) && seen.add(h));
}

// ── "Pick Up Today" choice, kept across collection pages ─────────────────────
// { on, handles, pincode } in localStorage: while on, every collection page
// shows these stores' designs first, until the shopper switches it off.
const PICKUP_TODAY_KEY = "lucira:pickup-today:v1";
const PICKUP_TODAY_EVENT = "lucira:pickup-today";
let pickupTodayRaw = null;
let pickupTodayValue = null;

function readPickupTodayRaw() {
  try {
    return localStorage.getItem(PICKUP_TODAY_KEY) || "";
  } catch {
    return "";
  }
}

export function getPickupToday() {
  if (typeof window === "undefined") return null;
  const raw = readPickupTodayRaw();
  if (raw !== pickupTodayRaw) {
    pickupTodayRaw = raw;
    try {
      const v = raw ? JSON.parse(raw) : null;
      pickupTodayValue = v && typeof v === "object" ? { on: !!v.on, handles: parseStoreParam((v.handles || []).join(",")), pincode: String(v.pincode || "") } : null;
    } catch {
      pickupTodayValue = null;
    }
  }
  return pickupTodayValue;
}

export function setPickupToday(value) {
  try {
    if (value) localStorage.setItem(PICKUP_TODAY_KEY, JSON.stringify(value));
    else localStorage.removeItem(PICKUP_TODAY_KEY);
  } catch {
    // storage blocked: the choice lasts for this page only (the URL keeps it)
  }
  if (typeof window !== "undefined") window.dispatchEvent(new Event(PICKUP_TODAY_EVENT));
}

export function subscribePickupToday(onChange) {
  window.addEventListener(PICKUP_TODAY_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(PICKUP_TODAY_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

const CACHE_TTL_MS = 15 * 60 * 1000;
const STORAGE_PREFIX = "lucira:store-pickup:v6:";

// Results per pincode + collection: in memory for this tab and in
// sessionStorage, so the sheet opens with data even after a page change.
const memoryCache = new Map();
const inflight = new Map();

export function readCache(key) {
  if (!key || typeof window === "undefined") return null;
  const now = Date.now();
  const mem = memoryCache.get(key);
  if (mem && now - mem.at < CACHE_TTL_MS) return mem.value;
  try {
    const raw = sessionStorage.getItem(STORAGE_PREFIX + key);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && now - parsed.at < CACHE_TTL_MS) {
        memoryCache.set(key, parsed);
        return parsed.value;
      }
    }
  } catch {
    // storage unavailable — memory cache only
  }
  return null;
}

function writeCache(key, value) {
  const entry = { at: Date.now(), value };
  memoryCache.set(key, entry);
  try {
    sessionStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(entry));
  } catch {
    // storage full or blocked — memory cache still works
  }
}

export const cacheKey = (pin, within) => (pin && pin.length === 6 ? `${pin}|${within}` : "");

/** Pincode -> nearest stores (cached, and concurrent calls share one request). */
export function lookupStores(pin, within) {
  const key = cacheKey(pin, within);
  const cached = readCache(key);
  if (cached) return Promise.resolve(cached);
  if (inflight.has(key)) return inflight.get(key);
  const promise = (async () => {
    const check = await apiFetch(`/api/pincodes/check?pincode=${pin}`);
    const lat = Number(check?.data?.latitude);
    const lng = Number(check?.data?.longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) {
      const err = new Error("We couldn't find this pincode. Please check it and try again.");
      err.userFacing = true;
      throw err;
    }
    // Walk-in stores first (nearest first, as the API sends them); the head
    // office / warehouse last, as in the header's "Nearest Store" (Malad is the
    // head office, so 400064 -> Borivali). Stable sort keeps the distance order.
    const visitable = (s) => !s.type || s.type === "store";
    const stores = (await getNearbyStores({ lat, lng, within }))
      .map((s, i) => ({ s, i }))
      .sort((a, b) => Number(!visitable(a.s)) - Number(!visitable(b.s)) || a.i - b.i)
      .map(({ s }) => s);
    const value = { pincode: pin, city: check?.data?.city || "", within, stores };
    writeCache(key, value);
    return value;
  })().finally(() => inflight.delete(key));
  inflight.set(key, promise);
  return promise;
}

/** Browser location -> 6-digit pincode (same reverse lookup as the header's "Locate me"). */
export function pincodeFromCurrentLocation() {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined" || !navigator.geolocation) {
      reject(Object.assign(new Error("Location isn't available in this browser. Please enter your pincode."), { userFacing: true }));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      async ({ coords }) => {
        try {
          const res = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=json&lat=${coords.latitude}&lon=${coords.longitude}&zoom=18&addressdetails=1`
          );
          const data = await res.json();
          const pin = String(data?.address?.postcode || "").replace(/\D/g, "").slice(0, 6);
          if (pin.length === 6) resolve(pin);
          else reject(Object.assign(new Error("We couldn't find a pincode for your location. Please enter it."), { userFacing: true }));
        } catch {
          reject(Object.assign(new Error("We couldn't find a pincode for your location. Please enter it."), { userFacing: true }));
        }
      },
      () => reject(Object.assign(new Error("Location permission was declined. Please enter your pincode."), { userFacing: true })),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  });
}
