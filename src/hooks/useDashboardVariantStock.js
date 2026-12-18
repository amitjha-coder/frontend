"use client";

// Product page stock from the dashboard database (store_inventory) instead of
// Shopify. Only active when DASHBOARD_API_URL is set (the same
// switch as the dashboard store pages); otherwise the product is untouched and
// Shopify's availability is used exactly as before.
//
// The product page HTML is cached for 24 h, so stock is always loaded in the
// browser after the page opens.

import { useEffect, useState } from "react";
import { dashboardStoresEnabled, getVariantStock } from "@/lib/dashboardStores";

// Local testing aid for the Shopify cut-over: when "1", Shopify's own
// availability is never used for in-stock (as if Shopify stock were already 0).
// Never touches Shopify.
const IGNORE_SHOPIFY_STOCK = process.env.NEXT_PUBLIC_IGNORE_SHOPIFY_STOCK === "1";

/**
 * { status: "off" | "loading" | "ready" | "error", data }
 * data = { lastSync, store, stores, variants: { "<variant id>": { total, byStore } } }
 */
const OFF = { status: "off", data: null };
const LOADING = { status: "loading", data: null };

export function useDashboardVariantStock(product, storeHandle = "") {
  const ids = (product?.variants || []).map((v) => String(v.id)).join(",");
  // One request per product + store; "" means the feature is off.
  const key = dashboardStoresEnabled() && ids ? `${ids}|${storeHandle}` : "";
  const [result, setResult] = useState({ key: "", status: "loading", data: null });

  useEffect(() => {
    if (!key) return undefined;
    let active = true;
    const [idList, store] = key.split("|");
    getVariantStock(idList.split(","), store)
      .then((data) => {
        if (active) setResult({ key, status: "ready", data });
      })
      .catch((err) => {
        console.warn("[product page] dashboard stock unavailable, using Shopify:", err?.message || err);
        if (active) setResult({ key, status: "error", data: null });
      });
    return () => {
      active = false;
    };
  }, [key]);

  if (!key) return OFF;
  return result.key === key ? result : LOADING;
}

/**
 * The product with each variant's `inStock` taken from the dashboard:
 *   with a store (?store=<handle>) → pieces at that store,
 *   without                        → pieces at any website store.
 * Each variant also gets `storeStock` ({ "<store code>": pieces }) and keeps
 * Shopify's own value as `shopifyInStock`. With no dashboard data the product
 * is returned unchanged (Shopify), unless the local cut-over test flag is on.
 */
export function applyVariantStock(product, stockState) {
  const data = stockState?.data;
  if (!product?.variants) return product;

  if (!data) {
    if (stockState?.status === "error" && IGNORE_SHOPIFY_STOCK) {
      return {
        ...product,
        variants: product.variants.map((v) => ({ ...v, inStock: false, inventoryQuantity: 0, storeStock: {}, shopifyInStock: v.inStock })),
      };
    }
    return product;
  }

  const storeCode = data.store?.code || null;
  return {
    ...product,
    variants: product.variants.map((v) => {
      const entry = data.variants?.[String(v.id)];
      const byStore = entry?.byStore || {};
      const pieces = storeCode ? byStore[storeCode] || 0 : entry?.total || 0;
      return { ...v, inStock: pieces > 0, inventoryQuantity: pieces, storeStock: byStore, shopifyInStock: v.inStock };
    }),
  };
}

/** "Borivali Lucira Store" → "Borivali", "Chembur Lucira Store (FOCO)" → "Chembur". */
export function shortStoreName(name = "") {
  return String(name)
    .replace(/\(.*?\)/g, "")
    .replace(/\blucira\b/gi, "")
    .replace(/\bstore\b/gi, "")
    .replace(/\s+/g, " ")
    .trim() || String(name);
}
