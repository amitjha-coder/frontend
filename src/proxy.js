import { NextResponse } from "next/server";
import { isNoindexPage } from "@/lib/seo/noindexPages";

// ─── Lowercase URL normalization ─────────────────────────────────────────────
// Every handle we generate is lowercase (Shopify page/product/collection handles,
// the sitemaps, and every internal <Link>). A visitor typing a URL with Caps Lock
// on — /pages/MYSORE-gold-rate-today — used to render a second, fully crawlable
// copy of the page with the city echoed back in caps ("Gold Rate in MYSORE"),
// and the STATE_CITY_MAP lookup missed so the state fell back to Maharashtra.
//
// Redirect once, permanently, to the lowercase path so there is exactly one
// indexable URL per page.
//
// Skipped: API routes, Next internals, and anything with a file extension —
// files in /public keep the case they were authored with
// (e.g. /images/certificate/SampleCertificate.jpg).
const SKIP_PREFIX = /^\/(?:api|_next)\//;

// ─── Search engine indexing (X-Robots-Tag) ───────────────────────────────────
// 1. Staging / test copies of the site (uat.lucirajewelry.com, Vercel preview links) must never be indexed:
//    every response there gets "noindex, nofollow". Matched by name on purpose (a list of NON-production
//    hosts), so a host header we did not expect can never noindex the live site.
// 2. On the live site, the rate pages listed in lib/seo/noindexPages.js get "noindex, nofollow" too
//    (the page itself also carries <meta name="robots">).
// robots.txt is deliberately NOT used to block these: a blocked URL is never crawled, so Google would never
// see the noindex and already-indexed pages could stay in results.
const NON_PRODUCTION_HOST = /^(uat|staging|stage|dev|test|preview)[.-]|\.vercel\.app$/i;
const NOINDEX = "noindex, nofollow";

function requestHosts(request) {
  return [request.headers.get("x-forwarded-host"), request.headers.get("host"), request.nextUrl.hostname]
    .flatMap((h) => String(h || "").split(","))
    .map((h) => h.trim().toLowerCase().replace(/:\d+$/, ""))
    .filter(Boolean);
}

/** "noindex, nofollow" when this response must not be indexed, else null. */
function robotsHeaderFor(request, pathname) {
  if (requestHosts(request).some((h) => NON_PRODUCTION_HOST.test(h))) return NOINDEX;
  const m = pathname.match(/^\/pages\/([^/]+)\/?$/i);
  if (m && isNoindexPage(m[1])) return NOINDEX;
  return null;
}

const withRobots = (response, robots) => {
  if (robots) response.headers.set("X-Robots-Tag", robots);
  return response;
};

export function proxy(request) {
  const { pathname } = request.nextUrl;
  const robots = robotsHeaderFor(request, pathname);

  if (SKIP_PREFIX.test(pathname)) return withRobots(NextResponse.next(), robots);
  if (pathname.includes(".")) return withRobots(NextResponse.next(), robots);

  const lowercased = pathname.toLowerCase();
  if (lowercased === pathname) return withRobots(NextResponse.next(), robots);

  const url = request.nextUrl.clone();
  url.pathname = lowercased;
  // 308 = permanent + preserves the request method (301 can downgrade POST→GET).
  return withRobots(NextResponse.redirect(url, 308), robots);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
