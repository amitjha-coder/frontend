"use client";

// 6-hour delivery for a product and the shopper's pincode. The backend decides
// (backend lib/expressDelivery.js: pincode list, store radius, stock per store,
// value limit, order hours); this only asks and shows. On any failure it returns
// null and the page keeps its normal dispatch line.

import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";
import { getNumericId } from "@/lib/gtm";

/** "15:30" -> "3:30 PM" */
export function formatClock(hhmm) {
  const [h, m] = String(hhmm || "").split(":").map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return "";
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

/**
 * @param {object} product   all its variants are checked in one request, so a size
 *                           or colour change needs no new call
 * @param {string} pincode   the confirmed pincode, or "" to skip
 * @returns {null | { pincode, deliveryHours, window, closesAt, variants }}
 *          `closesAt` = when the order hours next open or close, on this device's clock
 *          `variants` = { "<numeric variant id>": { store: { code, name, distanceKm } } }
 */
export function useExpressDelivery(product, pincode) {
  const ids = (product?.variants || []).map((v) => getNumericId(v.id || v.shopifyId)).filter(Boolean).join(",");
  const key = ids && /^\d{6}$/.test(pincode || "") ? `${pincode}|${ids}` : "";
  const [result, setResult] = useState({ key: "", data: null });

  useEffect(() => {
    if (!key) return undefined;
    let active = true;
    let timer;
    const [pin, variants] = key.split("|");

    const check = () =>
      apiFetch(`/api/express-delivery/check?pincode=${pin}&variants=${variants}`, { suppressErrorLog: true })
        .then((data) => {
          if (!active) return;
          const seconds = data?.window?.changesInSeconds;
          setResult({ key, data: data?.serviceable ? { ...data, closesAt: Date.now() + seconds * 1000 } : null });
          // Ask again when the order hours open or close.
          if (data?.serviceable && seconds > 0) timer = setTimeout(check, (seconds + 1) * 1000);
        })
        .catch(() => {
          if (active) setResult({ key, data: null });
        });
    check();

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [key]);

  return key && result.key === key ? result.data : null;
}
