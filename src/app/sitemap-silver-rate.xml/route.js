import { getAllPages } from "@/lib/pages";
import { buildUrlset, xmlResponse } from "@/lib/sitemapXml";
import { isNoindexPage } from "@/lib/seo/noindexPages";

export const dynamic = "force-static";

const BASE_URL = process.env.NEXT_PUBLIC_BASE_URL || "https://www.lucirajewelry.com";

export async function GET() {
  const pages = await getAllPages().catch((e) => {
    console.error("sitemap-silver-rate: pages fetch failed", e.message);
    return [];
  });

  const entries = pages
    .filter((page) => page.handle.includes("silver-rate-today"))
    // NOINDEX list (lib/seo/noindexPages.js): a noindex page does not belong in the sitemap.
    .filter((page) => !isNoindexPage(page.handle))
    .map((page) => ({
      url: `${BASE_URL}/pages/${page.handle}`,
      lastModified: new Date(),
      changeFrequency: "daily",
      priority: 0.6,
    }));

  return xmlResponse(buildUrlset(entries));
}
