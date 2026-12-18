import Image from "next/image";
import SizeGuideTabs from "@/components/pages/size-guide/SizeGuideTabs";
import {
  SIZE_GUIDE_HERO,
  SIZE_GUIDE_TABS,
  SIZE_GUIDE_FAQS,
  SIZE_GUIDE_CONTACT,
} from "@/data/jewelrySizeGuide";

// Native build of the size guide. This static segment takes precedence over
// pages/[handle], which used to scrape the Shopify theme section and lost its
// CSS and tab script along the way. Content lives in src/data/jewelrySizeGuide.js.

const TITLE = "Jewelry Size Guide: Ring, Bracelet, Bangle & Necklace Sizes | Lucira Jewelry";
const DESCRIPTION =
  "Find your perfect fit with Lucira's jewelry size guide. Ring size chart (India, US, UK), bracelet, bangle and necklace size charts, plus easy DIY ways to measure at home.";

export const metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/pages/jewelry-size-guide" },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    url: "/pages/jewelry-size-guide",
    images: [{ url: SIZE_GUIDE_HERO.image }],
  },
};

const faqSchema = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: SIZE_GUIDE_FAQS.map((f) => ({
    "@type": "Question",
    name: f.question,
    acceptedAnswer: { "@type": "Answer", text: f.answer },
  })),
};

export default function JewelrySizeGuidePage() {
  const hero = SIZE_GUIDE_HERO;

  return (
    <div className="w-full bg-white font-figtree">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema).replace(/</g, "\\u003c") }}
      />

      {/* Hero */}
      <section className="relative flex h-[340px] w-full items-end justify-center overflow-hidden md:h-[480px] lg:h-[600px]">
        <Image
          src={`${hero.image}?width=1920`}
          alt=""
          fill
          priority
          unoptimized
          className="object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/20 to-transparent" />
        <div className="relative z-10 px-4 pb-8 text-center text-white md:pb-12">
          <h1 className="font-abhaya text-[28px] font-semibold leading-tight md:text-[42px]">{hero.title}</h1>
          <p className="mx-auto mt-2 max-w-[640px] text-sm font-normal leading-[1.4] md:text-base">{hero.subtitle}</p>
        </div>
      </section>

      <div className="container-main py-10 md:py-16 lg:py-24">
        <SizeGuideTabs tabs={SIZE_GUIDE_TABS} contact={SIZE_GUIDE_CONTACT} />

        {/* FAQs: native <details> so answers are in the HTML and work without JS */}
        <section aria-labelledby="size-guide-faq" className="mt-14 md:mt-24">
          <div className="mx-auto max-w-[850px] text-center">
            <h2
              id="size-guide-faq"
              className="font-abhaya text-2xl font-extrabold text-black lg:text-4xl"
            >
              FAQs
            </h2>
            <p className="mt-2 text-sm font-normal leading-[1.4] text-black md:mt-3 md:text-base">
              Quick answers to the questions we hear most about finding the right size.
            </p>
          </div>
          <div className="mt-6 border-t border-[#9a9a9a] md:mt-10">
            {SIZE_GUIDE_FAQS.map((faq) => (
              <details key={faq.question} className="group border-b border-[#9a9a9a]">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-0 py-5 text-left text-sm text-black md:px-11 md:text-base [&::-webkit-details-marker]:hidden">
                  <h3 className="font-semibold">{faq.question}</h3>
                  <span
                    aria-hidden="true"
                    className="relative h-4 w-4 shrink-0 before:absolute before:left-0 before:top-1/2 before:h-px before:w-4 before:bg-black after:absolute after:left-1/2 after:top-0 after:h-4 after:w-px after:bg-black after:transition-transform group-open:after:scale-y-0"
                  />
                </summary>
                <p className="pb-5 pr-8 text-sm font-normal leading-relaxed text-black md:px-11 md:text-base">
                  {faq.answer}
                </p>
              </details>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
