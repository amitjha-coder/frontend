import HomeFAQSection from "@/components/home/HomeFAQSection";
import DgrpHero from "@/components/pages/dgrp-landing/DgrpHero";
import WinWinSection from "@/components/pages/dgrp-landing/WinWinSection";
import HowItWorksSection from "@/components/pages/dgrp-landing/HowItWorksSection";
import LockTodaySection from "@/components/pages/dgrp-landing/LockTodaySection";
import BenefitsSection from "@/components/pages/dgrp-landing/BenefitsSection";
import {
  DGRP_FAQ,
  DGRP_FAQ_ITEMS,
  DGRP_PAGE_PATH,
  LOCK_TODAY,
  lockTodayUrl,
} from "@/components/pages/dgrp-landing/content";

// Static copy; only the product rail changes, so follow the homepage's 24h window.
export const revalidate = 86400;

const TITLE = "Double Gold Rate Protection: Lock Today's Gold Rate | Lucira Jewelry";
const DESCRIPTION =
  "Book gold and diamond jewelry with 10% and lock today's gold rate. Pay the balance in easy installments with no interest, and pre-close if gold gets cheaper.";

export const metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: DGRP_PAGE_PATH },
  openGraph: { title: TITLE, description: DESCRIPTION, url: DGRP_PAGE_PATH, type: "website" },
};

const stripHtml = (html) => String(html || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
const faqSchema = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: DGRP_FAQ_ITEMS.map((item) => ({
    "@type": "Question",
    name: item.question,
    acceptedAnswer: { "@type": "Answer", text: stripHtml(item.answer) },
  })),
};

export default async function DoubleGoldRateProtectionPage() {
  const BACKEND_URL =
    process.env.NEXT_PUBLIC_BACKEND_URL && process.env.NEXT_PUBLIC_BACKEND_URL.trim() !== ""
      ? process.env.NEXT_PUBLIC_BACKEND_URL
      : "http://127.0.0.1:8080";
  const base = BACKEND_URL.endsWith("/") ? BACKEND_URL.slice(0, -1) : BACKEND_URL;

  // Server-fetch the first tab so the rail paints with the page (same as the homepage).
  let lockTodayInitial = null;
  try {
    const res = await fetch(`${base}${lockTodayUrl(LOCK_TODAY.tabs[0].handle)}`, { cache: "force-cache" });
    if (res.ok) {
      const data = await res.json();
      lockTodayInitial = {
        products: (data?.products || []).map(({ descriptionHtml, ...p }) => p),
      };
    }
  } catch (e) {
    console.error("Failed to fetch pieces for Double Gold Rate Protection", e);
  }

  return (
    <div className="w-full">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }} />

      <DgrpHero />
      <WinWinSection />
      <HowItWorksSection />
      <LockTodaySection initialData={lockTodayInitial} />
      <BenefitsSection />

      <div id="dgrp-faq" className="scroll-mt-24">
        <HomeFAQSection
          title={DGRP_FAQ.title}
          subtitle={DGRP_FAQ.subtitle}
          items={DGRP_FAQ_ITEMS}
        />
      </div>
    </div>
  );
}
