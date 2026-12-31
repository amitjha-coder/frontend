// Legacy Shopify collection/page URLs -> their current replacements.
// Source: "redirection collection pages.xlsx" (sheet "Redirect - Reviewed").
//
// Consumed by next.config.mjs redirects() as static 308 rules, so they are
// matched in the routing layer before any page, proxy or function runs: no
// per-request cost. Sitemaps import the same list so redirected URLs are never
// listed. Paths are lowercase and slash-less (src/proxy.js lowercases first).
// Query strings are carried over to the destination by Next.js.
export const LEGACY_REDIRECTS = [
  ['/collections/lab-grown-diamond-jewelry', '/collections/jewelry'],
  ['/collections/lab-grown-diamond-earrings', '/collections/earrings'],
  ['/collections/0-25-carat-lab-grown-diamond-engagement-rings', '/collections/engagement-rings'],
  ['/collections/14k-gold-lab-grown-diamond-nose-pins', '/collections/nosepins'],
  ['/collections/lab-grown-diamond-rings-for-men', '/collections/mens-rings'],
  ['/collections/lab-grown-diamond-pendants-under-20-000', '/collections/pendants'],
  ['/collections/lab-grown-diamond-tennis-necklace', '/collections/tennis-necklaces'],
  ['/collections/lab-grown-diamond-necklaces-between-75-000-and-1-lakh', '/collections/necklaces'],
  ['/collections/lab-grown-diamond-engagement-rings-between-1-5-lakh-and-2-lakh', '/collections/engagement-bridal-rings-between-150k-200k'],
  ['/collections/1-carat-lab-grown-diamond-price-in-india', '/collections/solitaire-rings'],
  ['/pages/lab-grown-diamond', '/blogs/stories/lab-grown-diamonds-fundamentals-complete-guide'],
  ['/collections/lab-grown-diamond-jewellery-under-10-000', '/collections/jewelry'],
  ['/collections/lab-grown-diamond-bracelet-designs', '/collections/bracelets'],
  ['/collections/18k-gold-lab-grown-diamond-necklaces', '/collections/necklaces'],
  ['/collections/2-carat-lab-grown-diamond-ring', '/collections/rings'],
  ['/collections/lab-grown-diamond-rings', '/collections/rings'],
  ['/collections/lab-grown-diamond-necklaces-for-weddings', '/collections/necklaces'],
  ['/collections/e-colour-lab-grown-diamond-mangalsutra', '/collections/mangalsutra-necklaces'],
  ['/collections/lab-grown-diamond-mangalsutra-for-brides', '/collections/mangalsutra-necklaces'],
  ['/collections/18k-gold-lab-grown-diamond-mangalsutra', '/collections/mangalsutra-necklaces'],
  ['/collections/lab-grown-diamond-engagement-rings', '/collections/engagement-rings'],
  ['/collections/pear-lab-grown-diamond-necklaces', '/collections/necklaces'],
  ['/collections/14k-gold-lab-grown-diamond-engagement-rings', '/collections/engagement-rings'],
  ['/collections/1-carat-lab-grown-diamond-mangalsutra', '/collections/mangalsutra-necklaces'],
  ['/collections/oval-lab-grown-diamond-engagement-bridal-rings', '/collections/engagement-rings-oval'],
  ['/collections/round-lab-grown-diamond-rings', '/collections/rings'],
  ['/collections/lab-grown-tennis-bracelet', '/collections/tennis-bracelets'],
  ['/collections/all', '/collections/jewelry'],
  ['/collections/all-earrings', '/collections/earrings'],
  ['/collections/all-rings', '/collections/rings'],
  ['/collections/all-necklaces', '/collections/necklaces'],
  ['/collections/all-bracelets', '/collections/bracelets'],
  ['/collections/all-nosepins', '/collections/nosepins'],
  ['/collections/lab-grown-diamond-bracelets', '/collections/bracelets'],
  ['/collections/lab-grown-diamond-mangalsutras', '/collections/mangalsutra-necklaces'],
  ['/collections/lab-grown-diamond-pendants', '/collections/pendants'],
  ['/collections/lab-grown-diamond-sui-dhaga-earrings', '/collections/sui-dhaga-earrings'],
  ['/collections/lab-grown-heart-shaped-diamond-rings', '/collections/heart-rings'],
  ['/collections/lab-grown-diamond-necklace', '/collections/pendant-necklaces'],
  ['/collections/lab-grown-diamond-solitaire-ring', '/collections/solitaire-rings'],
  ['/collections/lab-grown-diamond-statement-necklace', '/collections/statement-necklaces'],
  ['/collections/lab-grown-mens-diamond-earrings', '/collections/earrings-for-men'],
  ['/collections/mens-lab-grown-diamond-jewelry', '/collections/jewelry-mens-collection'],
  ['/collections/lab-grown-diamond-chain-bracelet', '/collections/chain-bracelets'],
  ['/collections/lab-grown-diamond-halo-earrings', '/collections/halo-earrings'],
  ['/collections/lab-grown-diamond-dangle-earrings', '/collections/dangles'],
  ['/collections/lab-grown-diamond-gemstone-earrings', '/collections/gemstone-jewelry'],
  ['/collections/lab-grown-toi-et-moi-engagement-diamond-rings', '/collections/toi-et-moi-engagement-rings'],
  ['/collections/lab-grown-diamond-stud-earrings', '/collections/stud-earrings'],
  ['/pages/lab-grown-diamond-rings', '/blogs/stories/how-much-does-diamond-ring-cost-in-india'],
  ['/pages/lab-grown-diamond-bracelets', '/blogs/stories/lab-grown-diamond-bracelets-india-price-guide'],
  ['/pages/lab-grown-diamond-pendants', '/blogs/stories/lab-grown-diamond-pendants-india-price-guide'],
  ['/pages/lab-grown-diamond-necklaces', '/collections/necklaces'],
  ['/pages/lab-grown-diamond-earrings', '/blogs/stories/lab-grown-diamond-earrings-india-price-guide'],
  ['/collections/lab-grown-diamond', '/collections/jewelry'],
  ['/collections/lab-grown-diamond-bracelets-under-55k', '/collections/bracelets'],
  ['/collections/lab-grown-diamond-earrings-under-25k', '/collections/earrings-between-rs-20k-to-rs-30k'],
  ['/collections/lab-grown-diamond-men-s-bracelets', '/collections/mens-bracelets'],
  ['/collections/lab-grown-diamond-studs', '/collections/stud-earrings'],
  ['/collections/lab-grown-diamond-rings-under-45k', '/collections/rings-between-rs-25k-to-rs-50k'],
  ['/collections/3-carat-lab-grown-diamond-ring', '/collections/solitaire-rings'],
  ['/collections/oval-lab-grown-diamond-earrings', '/collections/earrings-oval'],
  // Not from the sheet: Shopify's loyalty template page duplicates the native
  // rewards page (its body is theme-only, so the headless copy rendered unstyled).
  ['/pages/loyalty-1', '/pages/rewards'],
  // Duplicate company / policy pages -> the one URL kept for each.
  ['/pages/careers', '/pages/career-opportunities'],
  ['/pages/shipping-policy-1', '/pages/shipping-policy'],
  ['/pages/mordern-slavery-policy', '/pages/modern-slavery-policy'],
  ['/pages/lucira-jewellers-modern-slavery-and-human-trafficking-policy', '/pages/modern-slavery-policy'],
  // Renamed article: older blogs and search results still link to the 2026 URL.
  ['/blogs/stories/solitaire-diamond-price-guide-india-2026', '/blogs/stories/solitaire-diamond-price-guide-india-2027'],
];

const handlesUnder = (prefix) =>
  new Set(
    LEGACY_REDIRECTS.filter(([from]) => from.startsWith(prefix)).map(([from]) => from.slice(prefix.length)),
  );

// Handles whose URLs 308 away; sitemaps skip these.
export const REDIRECTED_COLLECTION_HANDLES = handlesUnder('/collections/');
export const REDIRECTED_PAGE_HANDLES = handlesUnder('/pages/');
