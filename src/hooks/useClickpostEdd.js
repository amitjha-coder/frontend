"use client";

// ClickPost Expected Date of Delivery (v2) transit SLA for a shopper's pincode.
// Cached at module level per pincode pair (15 min TTL + in-flight deduping) so
// multi-item Cart/Checkout views share one lightweight request.

import { useCallback, useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";
import { dashboardStoresEnabled, getStorePincodes } from "@/lib/dashboardStores";

const EDD_TTL_MS = 15 * 60 * 1000;
const eddCache = new Map();
const eddInFlight = new Map();

function cleanPin(value) {
  const pin = String(value || "").replace(/\D/g, "").slice(0, 6);
  return /^\d{6}$/.test(pin) ? pin : "";
}

export function fetchClickpostEdd(dropPincode, { pickupPincode = "" } = {}) {
  const drop = cleanPin(dropPincode);
  if (!drop) return Promise.resolve(null);
  const pickup = cleanPin(pickupPincode);
  const key = `${pickup}|${drop}`;

  const cached = eddCache.get(key);
  if (cached && Date.now() - cached.at < EDD_TTL_MS) {
    return Promise.resolve(cached.data);
  }
  if (eddInFlight.has(key)) return eddInFlight.get(key);

  const qs = new URLSearchParams({ drop_pincode: drop });
  if (pickup) qs.set("pickup_pincode", pickup);

  const promise = apiFetch(`/api/clickpost/edd?${qs.toString()}`, { suppressErrorLog: true })
    .then((data) => {
      const normalized = data?.success ? data : null;
      eddCache.set(key, { data: normalized, at: Date.now() });
      return normalized;
    })
    .catch(() => null)
    .finally(() => {
      eddInFlight.delete(key);
    });

  eddInFlight.set(key, promise);
  return promise;
}

/**
 * @param {string} pincode
 * @param {{ enabled?: boolean, pickupPincode?: string }} [options]
 * @returns {{ edd: object | null, loading: boolean }}
 */
export function useClickpostEdd(pincode, { enabled = true, pickupPincode = "" } = {}) {
  const drop = enabled ? cleanPin(pincode) : "";
  const pickup = cleanPin(pickupPincode);
  const key = drop ? `${pickup}|${drop}` : "";

  const [state, setState] = useState(() => {
    if (!key) return { key: "", data: null };
    const cached = eddCache.get(key);
    return cached && Date.now() - cached.at < EDD_TTL_MS
      ? { key, data: cached.data }
      : { key: "", data: null };
  });

  useEffect(() => {
    if (!key) return undefined;
    let active = true;
    const [p, d] = key.split("|");
    fetchClickpostEdd(d, { pickupPincode: p }).then((data) => {
      if (active) setState({ key, data });
    });
    return () => {
      active = false;
    };
  }, [key]);

  return {
    edd: key && state.key === key ? state.data : null,
    loading: Boolean(key) && state.key !== key,
  };
}

// Store code -> pincode, loaded once per page load; a failed load is retried next time.
let storePincodesPromise = null;
function loadStorePincodes() {
  if (!dashboardStoresEnabled()) return Promise.resolve({});
  if (!storePincodesPromise) {
    storePincodesPromise = getStorePincodes().catch(() => {
      storePincodesPromise = null;
      return {};
    });
  }
  return storePincodesPromise;
}

const storeCodeOf = (item) => String(item?.properties?.["_Store Code"] || "").trim();

/**
 * Delivery estimates for cart lines. An in-stock piece ships from the store saved
 * on its line ("_Store Code"); everything else ships from the backend's default
 * pickup (Malad).
 *
 * Returns getEdd(item, inStock): the ClickPost reply for that line, or null while
 * loading or when the store's pincode is unknown (callers then show the dispatch
 * line, never a date counted from the wrong place).
 */
export function useCartEdd(pincode, items, { enabled = true } = {}) {
  const drop = enabled ? cleanPin(pincode) : "";
  const codes = [...new Set((items || []).map(storeCodeOf).filter(Boolean))].sort().join(",");
  const key = drop ? `${drop}|${codes}` : "";
  const [state, setState] = useState({ key: "", byCode: {} });

  useEffect(() => {
    if (!key) return undefined;
    let active = true;
    const [d, codeList] = key.split("|");
    const wanted = codeList ? codeList.split(",") : [];
    const load = async () => {
      const pins = wanted.length ? await loadStorePincodes() : {};
      const entries = await Promise.all(
        ["", ...wanted].map(async (code) => {
          const pickupPincode = code ? cleanPin(pins[code]) : "";
          if (code && !pickupPincode) return [code, null];
          return [code, await fetchClickpostEdd(d, { pickupPincode })];
        })
      );
      if (active) setState({ key, byCode: Object.fromEntries(entries) });
    };
    load();
    return () => {
      active = false;
    };
  }, [key]);

  const byCode = key && state.key === key ? state.byCode : null;
  return useCallback((item, inStock) => byCode?.[inStock ? storeCodeOf(item) : ""] || null, [byCode]);
}

export default useClickpostEdd;
