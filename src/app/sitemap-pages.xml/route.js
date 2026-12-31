import { getAllPages } from "@/lib/pages";
import { buildUrlset, xmlResponse, dedupeByUrl } from "@/lib/sitemapXml";
import { REDIRECTED_PAGE_HANDLES } from "@/lib/legacyRedirects.mjs";
import { isNoindexPage } from "@/lib/seo/noindexPages";

export const dynamic = "force-static";

const BASE_URL = process.env.NEXT_PUBLIC_BASE_URL || "https://www.lucirajewelry.com";

// Rate pages get their own dedicated sitemaps (sitemap-gold-rate.xml etc.) —
// exclude them here so they aren't listed twice.
const RATE_MARKERS = ["gold-rate-today", "silver-rate-today", "platinum-rate-today"];
const isRatePage = (handle) => RATE_MARKERS.some((marker) => handle.includes(marker));

// Handles that 308 elsewhere (next.config.mjs redirects) must not be listed.
const REDIRECTED_HANDLES = new Set([
  "jewellery-on-emi",
  "jewelry-on-emi",
  "size-guide",
  "size-guide-1",
  ...REDIRECTED_PAGE_HANDLES,
]);

export async function GET() {
  const staticRoutes = [
    "",
    "/login",
    "/register",
    "/collections",
    "/blogs/stories",
    "/pages/sitemap",
    "/pages/store-locator",
    "/pages/double-gold-rate-protection",
    "/pages/jewelry-size-guide",
    "/llms.txt",
    "/llms-full.txt",
    "/agents.md",
  ].map((route) => ({
    url: `${BASE_URL}${route}`,
    lastModified: new Date(),
    changeFrequency: "daily",
    priority: route === "" ? 1 : 0.8,
  }));

  const pages = await getAllPages().catch((e) => {
    console.error("sitemap-pages: pages fetch failed", e.message);
    return [];
  });

  const pageEntries = pages
    // NOINDEX list (lib/seo/noindexPages.js): a noindex page does not belong in the sitemap.
    .filter((page) => !isRatePage(page.handle) && !REDIRECTED_HANDLES.has(page.handle) && !isNoindexPage(page.handle))
    .map((page) => ({
      url: `${BASE_URL}/pages/${page.handle}`,
      lastModified: new Date(),
      changeFrequency: "monthly",
      priority: 0.5,
    }));

  const entries = dedupeByUrl([...staticRoutes, ...pageEntries]);

  return xmlResponse(buildUrlset(entries));
}
