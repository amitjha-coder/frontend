// Server-side: the dashboard store list (Dashboard → Stores,
// store_inventory.locations via /api/public/stores) in the "store pages" shape
// the store locator and the homepage "Stores Near You" section read. Every
// value comes from the dashboard: a field left empty there stays empty.

import { DASHBOARD_API_URL } from "@/lib/dashboardStores";

const blank = (v) => v == null || (typeof v === "string" && v.trim() === "");
const pick = (...vals) => vals.find((v) => !blank(v)) ?? "";
const telLink = (phone) => (blank(phone) ? "" : `tel:${String(phone).replace(/\s+/g, "")}`);
const waLink = (num) => {
  const digits = String(num || "").replace(/\D/g, "");
  return digits ? `https://wa.me/${digits.length === 10 ? `91${digits}` : digits}` : "";
};
// "Borivali Lucira Store" / "Borivali Store" -> "Borivali"
const shortName = (name) =>
  String(name || "")
    .replace(/\s*Lucira\s+Store\s*$/i, "")
    .replace(/\s*Store\s*$/i, "")
    .trim();

/**
 * One dashboard store as a store-pages entry.
 * `areaAsCity`: homepage tabs show the store's area ("Borivali") rather than
 * its city ("Mumbai"), as the old store list did.
 */
export function mapDashboardStore(s, { areaAsCity = false } = {}) {
  const image = pick(s.banner_desktop, s.gallery?.[0], s.banner_mobile);
  const status = s.status === "opening_soon" || s.status === "temporarily_closed" ? s.status : "auto";
  const hours = s.hours && s.hours.weekday && s.hours.weekend ? s.hours : {};
  const name = s.display_name || s.name;

  return {
    id: s.id,
    handle: s.handle,
    name,
    city: areaAsCity ? shortName(name) || s.city || "" : s.city || "",
    experienceLabel: s.display_name || "",
    rating: !blank(s.rating) ? Number(s.rating) : null,
    address: s.address || "",
    phone: s.phone || "",
    email: s.email || "",
    hours,
    status,
    published: true,
    visitable: !s.type || s.type === "store",
    facilities: Array.isArray(s.facilities) ? s.facilities : [],
    services: Array.isArray(s.services) ? s.services : [],
    surfaces: { storeLocator: true, homepage: true },
    images: {
      locator: image,
      homepage: image,
      collection: Array.isArray(s.gallery) && s.gallery.length ? s.gallery : image ? [image] : [],
    },
    geo: { lat: Number(s.latitude) || 0, lng: Number(s.longitude) || 0 },
    links: {
      map: s.map_link || "",
      directions: s.map_link || "",
      call: telLink(s.phone),
      whatsapp: pick(s.appointment_link, waLink(s.whatsapp)),
      appointment: s.appointment_link || "",
      designs: `/collections/${s.handle}`,
    },
  };
}

/**
 * The dashboard stores as { stores: [...] }, or null when the dashboard switch
 * (DASHBOARD_API_URL) is off. A failed request throws at run time,
 * so Vercel keeps serving the last good page; during a build it returns null
 * and the caller falls back to the old store list.
 *
 * @param {{ revalidate?: number, visitableOnly?: boolean, areaAsCity?: boolean }} opts
 */
export async function getDashboardStorePages({ revalidate = 60, visitableOnly = false, areaAsCity = false } = {}) {
  if (!DASHBOARD_API_URL) return null;
  try {
    // "no-store" would make the static build throw; local dev: always fresh.
    const cacheOpts = process.env.NODE_ENV === "development" ? { cache: "no-store" } : { next: { revalidate } };
    const res = await fetch(`${DASHBOARD_API_URL}/api/public/stores`, cacheOpts);
    if (!res.ok) throw new Error(`Dashboard stores ${res.status}`);
    const data = await res.json();
    const stores = (data?.stores || [])
      .filter((s) => s.handle && (!visitableOnly || !s.type || s.type === "store"))
      .map((s) => mapDashboardStore(s, { areaAsCity }));
    return { stores };
  } catch (e) {
    if (process.env.NEXT_PHASE !== "phase-production-build") throw e;
    console.warn("Dashboard stores unreachable during build, using the old store list", e);
    return null;
  }
}
