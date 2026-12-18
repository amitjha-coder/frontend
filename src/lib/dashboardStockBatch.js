"use client";

import { DASHBOARD_API_URL, dashboardStoresEnabled } from "@/lib/dashboardStores";

/* ================= IN-HAND STOCK FOR PRODUCT CARDS (batched) =================
   Product cards (collections, sliders, "From the Same Collection", related,
   search) choose their variant, colour, price and "Faster Delivery" label from
   each variant's `inStock`. With DASHBOARD_API_URL set, that comes
   from the dashboard database (store_inventory) instead of Shopify, so cards
   keep working once Shopify stock is 0.

   Same pattern as lib/livePriceBatch.js: product ids requested in the same tick
   go out as one dashboard request (`/api/public/variant-stock?products=…`).
   Results are cached for a minute. A failed request resolves to null and the
   card keeps the listing's own (Shopify) values. */

const MAX_PRODUCTS_PER_REQUEST = 100;
const CACHE_MS = 60 * 1000;

// productId (numeric string) -> { at, promise: Promise<{ "<variant id>": { total, byStore } } | null> }
const cache = new Map();
// productId -> { resolve }
const pending = new Map();
let flushScheduled = false;

// Only real Shopify ids ("123…" or "gid://shopify/<Type>/123…"), never the
// trailing digits of some other id format (e.g. a database UUID).
export function numericId(id) {
  const match = String(id ?? "").trim().match(/^(?:gid:\/\/shopify\/\w+\/)?(\d+)$/);
  return match ? match[1] : "";
}

/** The product's Shopify id, or "" when the listing carries none. */
export function shopifyProductId(product) {
  return numericId(product?.shopifyId) || numericId(product?.id);
}

async function flush() {
  flushScheduled = false;
  const batch = Array.from(pending.entries());
  pending.clear();

  for (let i = 0; i < batch.length; i += MAX_PRODUCTS_PER_REQUEST) {
    const chunk = batch.slice(i, i + MAX_PRODUCTS_PER_REQUEST);
    try {
      const params = new URLSearchParams({ products: chunk.map(([pid]) => pid).join(",") });
      const res = await fetch(`${DASHBOARD_API_URL}/api/public/variant-stock?${params}`, { cache: "no-store" });
      if (!res.ok) throw new Error(`Variant stock ${res.status}`);
      const data = await res.json();
      // One map for the whole chunk: it is keyed by variant id, so each card
      // simply looks up its own variants in it.
      const variants = data?.variants || {};
      chunk.forEach(([, { resolve }]) => resolve(variants));
    } catch (err) {
      console.warn("[dashboardStockBatch] dashboard stock unavailable, cards use listing stock:", err?.message || err);
      chunk.forEach(([pid, { resolve }]) => {
        cache.delete(pid);
        resolve(null);
      });
    }
  }
}

/**
 * In-hand stock for a product's variants: `{ "<variant id>": { total, byStore } }`
 * (variants with nothing in hand are simply absent), or `null` when the switch
 * is off or the dashboard could not be reached.
 */
export function getProductStock(productId) {
  if (!dashboardStoresEnabled()) return Promise.resolve(null);
  const pid = numericId(productId);
  if (!pid) return Promise.resolve(null);

  const hit = cache.get(pid);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.promise;

  const promise = new Promise((resolve) => {
    pending.set(pid, { resolve });
  });
  cache.set(pid, { at: Date.now(), promise });

  if (!flushScheduled) {
    flushScheduled = true;
    setTimeout(flush, 0);
  }
  return promise;
}

/**
 * The listing product with each variant's `inStock` / `inventoryQuantity` taken
 * from the dashboard (any website store). Shopify's own value is kept as
 * `shopifyInStock`. Unchanged when there is no dashboard data.
 */
export function applyProductStock(product, variantStock) {
  if (!variantStock || !Array.isArray(product?.variants) || product.variants.length === 0) return product;
  return {
    ...product,
    variants: product.variants.map((v) => {
      const vid = numericId(v.id) || numericId(v.shopifyId);
      if (!vid) return v; // not a Shopify variant id: leave it alone
      const pieces = variantStock[vid]?.total || 0;
      return { ...v, inStock: pieces > 0, inventoryQuantity: pieces, shopifyInStock: v.inStock };
    }),
  };
}
