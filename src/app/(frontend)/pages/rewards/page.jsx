import Image from "next/image";
import ReferralLinkBox from "@/components/pages/rewards/ReferralLinkBox";
import {
  REWARDS_HERO,
  HOW_IT_WORKS,
  WAYS_TO_EARN,
  REFERRAL,
  REWARDS_FAQ,
} from "@/data/luciraRewards";

// Lucira Rewards (loyalty program). Native build of Shopify's "loyalty-page"
// theme template, which /pages/loyalty-1 now 308s to (src/lib/legacyRedirects.mjs).
// Everything is server-rendered from src/data/luciraRewards.js; only the
// referral link box is a client component.

const TITLE = "Lucira Rewards: Earn & Redeem Lucira Coins | Lucira Jewelry";
const DESCRIPTION =
  "Join Lucira Rewards and earn Lucira Coins on every purchase, review and referral. Get 500 coins on sign-up and redeem them for savings on lab grown diamond jewelry.";

export const metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/pages/rewards" },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    url: "/pages/rewards",
    images: [{ url: REWARDS_HERO.desktopImage }],
  },
};

const faqSchema = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: REWARDS_FAQ.items.map((f) => ({
    "@type": "Question",
    name: f.question,
    acceptedAnswer: {
      "@type": "Answer",
      text: f.list ? `${f.answer} ${f.list.join(", ")}.` : f.answer,
    },
  })),
};

// Shopify CDN resizes by query param; the URLs already carry ?v=.
const sized = (src, width) => `${src}&width=${width}`;

const H2 = "font-abhaya text-2xl font-extrabold text-black lg:text-4xl";
const INTRO = "mx-auto mt-2 max-w-[660px] text-sm font-normal leading-[1.4] text-black md:text-base";

function SectionHeading({ id, title, intro }) {
  return (
    <div className="mb-8 text-center md:mb-10">
      <h2 id={id} className={H2}>
        {title}
      </h2>
      {intro && <p className={INTRO}>{intro}</p>}
    </div>
  );
}

function RewardCard({ card, imageSide }) {
  const left = imageSide === "left";
  return (
    <div
      className={`relative flex h-[180px] flex-col justify-center overflow-hidden rounded-lg bg-[#F3E0CF] p-6 xl:p-9 ${
        left ? "items-end text-right" : "items-start text-left"
      }`}
    >
      <Image
        src={sized(card.image, 700)}
        alt=""
        width={left ? 560 : 470}
        height={left ? 313 : 345}
        unoptimized
        className={`absolute bottom-0 h-auto ${
          left ? "left-0 w-[64%] max-w-[350px]" : "right-0 w-[56%] max-w-[285px]"
        }`}
      />
      <p className="relative z-10 text-sm font-normal text-black md:text-base xl:text-lg">{card.label}</p>
      <p className="relative z-10 mt-4 text-[22px] font-semibold leading-tight text-black md:text-2xl xl:text-[32px]">
        {card.value}
        <span className="block text-sm font-normal md:text-base xl:text-xl">{card.sub}</span>
      </p>
    </div>
  );
}

export default function RewardsPage() {
  const hero = REWARDS_HERO;

  return (
    <div className="w-full bg-white font-figtree">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema).replace(/</g, "\\u003c") }}
      />

      {/* Hero: portrait banner with centred text over a dark fade on phones,
          landscape banner with left-aligned text from md up (as on Shopify). */}
      <section className="relative h-[535px] overflow-hidden md:h-[calc(100vh-128px)] md:max-h-[860px] md:min-h-[560px]">
        <Image
          src={sized(hero.mobileImage, 1080)}
          alt=""
          fill
          priority
          unoptimized
          className="object-cover object-top md:hidden"
        />
        <Image
          src={sized(hero.desktopImage, 1920)}
          alt=""
          fill
          priority
          unoptimized
          className="hidden object-cover object-right-top md:block"
        />
        <div className="absolute inset-0 bg-[linear-gradient(180deg,transparent_37.64%,#000_81.77%)] md:hidden" />
        <div className="container-main relative z-10 flex h-full items-end pb-10 md:items-center md:pb-0">
          <div className="w-full text-center md:w-1/2 md:text-left">
            <h1 className="mb-3 font-abhaya text-[28px] font-semibold leading-tight text-white md:mb-8 md:text-[42px]">
              {hero.title}
            </h1>
            <p className="mx-auto mb-8 max-w-[600px] text-xs font-normal leading-[1.4] text-white md:mx-0 md:mb-14 md:text-base md:leading-[1.5]">
              {hero.text}
            </p>
            <a
              href="#refer-and-earn"
              className="inline-block rounded-[20px] bg-primary px-[50px] py-4 text-xs font-medium uppercase text-white transition-colors hover:bg-[#4A312F] md:w-full md:max-w-[360px] md:bg-white md:px-8 md:text-center md:text-base md:text-primary md:hover:bg-[#F3E0CF]"
            >
              {hero.cta}
            </a>
          </div>
        </div>
      </section>

      <div className="container-main space-y-14 py-10 md:space-y-20 md:py-16">
        {/* How it works */}
        <section aria-labelledby="how-it-works">
          <SectionHeading id="how-it-works" title={HOW_IT_WORKS.title} intro={HOW_IT_WORKS.intro} />
          <ol className="grid grid-cols-1 gap-5 md:grid-cols-3">
            {HOW_IT_WORKS.steps.map((step) => (
              <li
                key={step.title}
                className="flex flex-col items-start rounded-xl border border-black px-6 py-5 md:min-h-[250px]"
              >
                <Image
                  src={step.icon}
                  alt=""
                  width={60}
                  height={60}
                  unoptimized
                  className="h-10 w-10 md:h-[52px] md:w-[52px] 2xl:h-[60px] 2xl:w-[60px]"
                />
                <h3 className="mb-1.5 mt-5 text-lg font-medium uppercase leading-[1.5] text-black md:text-xl">
                  {step.title}
                </h3>
                <p className="text-sm font-normal leading-[1.4] text-black md:text-base md:leading-[22px]">
                  {step.text}
                </p>
              </li>
            ))}
          </ol>
        </section>

        {/* Ways to earn */}
        <section aria-labelledby="ways-to-earn">
          <SectionHeading id="ways-to-earn" title={WAYS_TO_EARN.title} intro={WAYS_TO_EARN.intro} />
          <ul className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4 lg:gap-5">
            {WAYS_TO_EARN.items.map((item) => (
              <li key={item.title}>
                <Image
                  src={sized(item.image, 830)}
                  alt={item.title}
                  width={415}
                  height={415}
                  unoptimized
                  className="h-auto w-full"
                />
                <h3 className="mb-2 mt-5 text-base font-medium uppercase leading-[1.5] text-black 2xl:text-lg">
                  {item.title}
                </h3>
                <p className="text-sm font-normal leading-[1.5] text-black">{item.text}</p>
              </li>
            ))}
          </ul>
        </section>

        {/* Referral program */}
        <section id="refer-and-earn" aria-labelledby="referral-program" className="scroll-mt-32">
          <SectionHeading id="referral-program" title={REFERRAL.title} intro={REFERRAL.intro} />
          <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-[minmax(0,31fr)_minmax(0,33fr)_minmax(0,33fr)] lg:gap-5">
            <ReferralLinkBox label={REFERRAL.linkLabel} />
            <RewardCard card={REFERRAL.theyGet} imageSide="left" />
            <RewardCard card={REFERRAL.youGet} imageSide="right" />
          </div>
        </section>

        {/* FAQs: native <details> so answers are in the HTML and work without JS */}
        <section aria-labelledby="rewards-faq">
          <SectionHeading id="rewards-faq" title={REWARDS_FAQ.title} intro={REWARDS_FAQ.intro} />
          <div className="border-t border-[#66666652]">
            {REWARDS_FAQ.items.map((faq) => (
              <details key={faq.question} className="group border-b border-[#66666652]">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-5 py-[22px] pr-1 text-left [&::-webkit-details-marker]:hidden">
                  <h3 className="text-base font-semibold text-black md:text-lg">{faq.question}</h3>
                  <span
                    aria-hidden="true"
                    className="relative h-4 w-4 shrink-0 transition-transform before:absolute before:left-0 before:top-1/2 before:h-px before:w-4 before:bg-black after:absolute after:left-1/2 after:top-0 after:h-4 after:w-px after:bg-black group-open:rotate-45"
                  />
                </summary>
                <div className="pb-[30px] pr-8 text-sm font-normal leading-[1.6] text-black md:text-base">
                  <p>{faq.answer}</p>
                  {faq.list && (
                    <ul className="mt-2 list-disc space-y-1 pl-5">
                      {faq.list.map((li) => (
                        <li key={li}>{li}</li>
                      ))}
                    </ul>
                  )}
                </div>
              </details>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
