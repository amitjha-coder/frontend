// Store pages (/collections/<store handle>) powered by the dashboard database
// (expo-app/app-dashboard, public read-only API). Switched on by setting the
// server-only DASHBOARD_API_URL; when it is empty every store page behaves
// exactly as before (Shopify).
//
// Server (page renders): the dashboard address itself.
// Browser: "/dashboard-api" on the website, forwarded to the dashboard's
// /api/public/* by the rewrite in next.config.mjs, so the address is never in
// the page or its JavaScript. DASHBOARD_ENABLED ("1" / "") is the only value
// the browser gets (next.config.mjs `env`).

const SERVER_DASHBOARD_URL = String(process.env.DASHBOARD_API_URL || "")
  .trim()
  .replace(/\/+$/, "");

// Server and browser both decide on/off from the same build-time flag, so
// they can never disagree (a mismatch would break hydration: e.g. the server
// rendering the Store Pickup button and the browser not).
const DASHBOARD_ENABLED = process.env.DASHBOARD_ENABLED === "1";

export const DASHBOARD_API_URL = !DASHBOARD_ENABLED
  ? ""
  : typeof window === "undefined"
    ? SERVER_DASHBOARD_URL
    : "/dashboard-api";

export const dashboardStoresEnabled = () => DASHBOARD_API_URL !== "";

const serverCache = () => (process.env.NODE_ENV === "development" ? { cache: "no-store" } : { next: { revalidate: 60 } });

/** Store record (name, address, hours, page design, SEO) or null when the handle is not a dashboard store. */
export async function getDashboardStore(handle) {
  if (!dashboardStoresEnabled() || !handle) return null;
  try {
    const res = await fetch(`${DASHBOARD_API_URL}/api/public/stores/${encodeURIComponent(handle)}`, serverCache());
    if (!res.ok) return null;
    const data = await res.json();
    return data?.store || null;
  } catch {
    return null;
  }
}

/** First page of a store's in-stock products, same shape as the backend /api/collection. */
export async function getDashboardStoreCollection(handle, { limit = 16, sort = "manual", within = "", also = "" } = {}) {
  const inParam = (within ? `&in=${encodeURIComponent(within)}` : "") + (also ? `&also=${encodeURIComponent(also)}` : "");
  const res = await fetch(
    `${DASHBOARD_API_URL}/api/public/stores/${encodeURIComponent(handle)}/collection?limit=${limit}&sort=${sort}${inParam}`,
    serverCache()
  );
  if (!res.ok) throw new Error(`Dashboard store collection ${res.status}`);
  return res.json();
}

/**
 * Client-side: turns a backend collection request ("/api/collection?handle=…&filters=…&sort=…&cursor=…")
 * into the dashboard store request and returns its JSON. Other paths return null.
 */
export async function dashboardStoreFetch(storeHandle, apiPath) {
  const [path, query = ""] = String(apiPath).split("?");
  if (path === "/api/collection/metadata") return {};
  if (path !== "/api/collection") return null;
  const params = new URLSearchParams(query);
  params.delete("handle");
  params.delete("stores");
  // Category chosen in the Store Pickup drawer (/collections/<store>?in=rings).
  // …and extra stores ticked in the drawer (?also=chembur-store,pune-store).
  const pageQuery = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : new URLSearchParams();
  const within = pageQuery.get("in");
  const also = pageQuery.get("also");
  if (within) params.set("in", within);
  if (also) params.set("also", also);
  const res = await fetch(
    `${DASHBOARD_API_URL}/api/public/stores/${encodeURIComponent(storeHandle)}/collection?${params.toString()}`,
    { cache: "no-store" }
  );
  if (!res.ok) throw new Error(`Dashboard store collection ${res.status}`);
  return res.json();
}

/* ── "Fast Shipping" collections from in-hand stock ───────────────────────── */

/**
 * The "Fast Shipping" collections list pieces that are ready to ship. Today the
 * website backend filters them on Shopify stock; with the switch on, their
 * products come from the dashboard (in hand at any website store) and only the
 * collection header stays on Shopify.
 *   lucira-express, fast-shipping  → everything in hand
 *   fast-shipping-<category>       → in hand within /collections/<category>
 * Returns the category ("" = everything), or null for any other collection.
 */
export function inHandWithin(handle) {
  if (!dashboardStoresEnabled()) return null;
  const h = String(handle || "").toLowerCase();
  if (h === "lucira-express" || h === "fast-shipping") return "";
  const m = h.match(/^fast-shipping-([a-z0-9-]+)$/);
  return m ? m[1] : null;
}

/** Server-side: first page of an in-hand collection, same shape as the backend /api/collection. */
// `order` = the collection handle whose Shopify order "Featured" follows.
export async function getInHandCollection({ within = "", limit = 16, sort = "manual", order = "" } = {}) {
  const params = new URLSearchParams({ limit: String(limit), sort });
  if (within) params.set("in", within);
  if (order) params.set("order", order);
  const res = await fetch(`${DASHBOARD_API_URL}/api/public/in-hand/collection?${params}`, serverCache());
  if (!res.ok) throw new Error(`Dashboard in-hand collection ${res.status}`);
  return res.json();
}

/**
 * Client-side: turns the page's own "/api/collection?handle=…&filters=…&sort=…&cursor=…"
 * request into the dashboard in-hand request. Other paths return null (they
 * keep going to the website backend, e.g. the collection's own metadata).
 */
export async function inHandFetch(within, apiPath) {
  const [path, query = ""] = String(apiPath).split("?");
  if (path !== "/api/collection") return null;
  const params = new URLSearchParams(query);
  // The page's own collection handle becomes the "Featured" order source.
  const handle = params.get("handle");
  params.delete("handle");
  params.delete("stores");
  if (handle) params.set("order", handle);
  if (within) params.set("in", within);
  const res = await fetch(`${DASHBOARD_API_URL}/api/public/in-hand/collection?${params}`, { cache: "no-store" });
  if (!res.ok) throw new Error(`Dashboard in-hand collection ${res.status}`);
  return res.json();
}

/** Client-side: stores nearest to a point with in-stock design counts for a collection. */
export async function getNearbyStores({ lat, lng, within = "" }) {
  const params = new URLSearchParams({ lat: String(lat), lng: String(lng) });
  if (within) params.set("in", within);
  const res = await fetch(`${DASHBOARD_API_URL}/api/public/stores-nearby?${params}`, { cache: "no-store" });
  if (!res.ok) throw new Error(`Nearby stores ${res.status}`);
  const data = await res.json();
  return data?.stores || [];
}

/** Client-side: { "<store code>": "<pincode>" } for every website store. */
export async function getStorePincodes() {
  const res = await fetch(`${DASHBOARD_API_URL}/api/public/stores-nearby`, { cache: "no-store" });
  if (!res.ok) throw new Error(`Store pincodes ${res.status}`);
  const data = await res.json();
  return Object.fromEntries((data?.stores || []).map((s) => [s.code, String(s.pincode || "")]));
}

/**
 * Client-side: in-hand pieces per variant per website store, for the product page.
 * Returns { lastSync, store, stores, variants: { "<variant id>": { total, byStore: { "<code>": n } } } }.
 */
export async function getVariantStock(variantIds, storeHandle = "") {
  const ids = [...new Set((variantIds || []).map((id) => String(id || "").split("/").pop()).filter(Boolean))].slice(0, 250);
  const params = new URLSearchParams({ variants: ids.join(",") });
  if (storeHandle) params.set("store", storeHandle);
  const res = await fetch(`${DASHBOARD_API_URL}/api/public/variant-stock?${params}`, { cache: "no-store" });
  if (!res.ok) throw new Error(`Variant stock ${res.status}`);
  return res.json();
}

export function storeMetadata(store, handle) {
  const title = store.seo_title || `${store.name} | Lucira Jewelry`;
  const description =
    store.seo_description || store.short_text || `Lab grown diamond jewellery in stock at ${store.name}${store.city ? `, ${store.city}` : ""}.`;
  const keywords = Array.isArray(store.seo_keywords) ? store.seo_keywords.filter(Boolean) : [];
  return {
    title,
    description,
    ...(keywords.length ? { keywords } : {}),
    openGraph: { title, description, images: store.seo_image || store.banner_desktop ? [store.seo_image || store.banner_desktop] : [] },
    alternates: { canonical: `/collections/${handle}` },
  };
}
