// The page itself is a client component, so its metadata lives here.
// Noindex: also on the list in lib/seo/noindexPages.js (header + sitemaps).
export const metadata = {
  robots: { index: false, follow: false, googleBot: { index: false, follow: false } },
};

export default function StoreGiveawayLayout({ children }) {
  return children;
}
