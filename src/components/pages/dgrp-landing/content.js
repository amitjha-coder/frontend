// Copy, images, FAQ and T&Cs for /pages/double-gold-rate-protection (DGRP by Lucira —
// Double Gold Rate Protection). Everything editable lives here so marketing changes never
// touch the section components.

const SHOPIFY_FILES = "https://cdn.shopify.com/s/files/1/0739/8516/3482/files";

export const DGRP_PAGE_PATH = "/pages/double-gold-rate-protection";

// Lowest Shopify price that can be booked (same rule as the PDP: DGRP_MIN_PRICE).
export const DGRP_MIN_PRICE = 20000;

// Full-width hero, same component and size as the homepage banner:
// desktop 1920 x 823, mobile 1080 x 1350.
export const DGRP_BANNERS = [
  {
    id: "dgrp_banner_1",
    type: "image",
    name: "Double Gold Rate Protection",
    title: "",
    subtitle: "",
    alt: "Double Gold Rate Protection: lock today's gold rate with 10%",
    url: "/collections/dgrp-collection",
    desktopImage: `${SHOPIFY_FILES}/DGRP-Desktop_jpg_57ee9181-1dd1-4e3b-a0d4-f14c26b65089.jpg?v=1798631258`,
    mobileImage: `${SHOPIFY_FILES}/DGRP-Mobile_jpg_aa1661ac-1bf4-460d-a3ea-3fd5bb8a72a0.jpg?v=1798631258`,
  },
];

export const DGRP_IMAGES = {
  // Driftwood + pendant cut-outs either side of "A Win-Win for You" (Figma export, 2x, transparent PNG).
  winWinLeft: `${SHOPIFY_FILES}/dgrp-winwin-left.png?v=1795521502`,
  winWinRight: `${SHOPIFY_FILES}/dgrp-winwin-right-clean.png?v=1795521963`,
  // Free gift shown in the Benefits grid (silver diamond pendant PNG).
  pendant: `${SHOPIFY_FILES}/silver-pendant.png?v=1794659009`,
};

export const WIN_WIN = {
  title: "A Win-Win for You",
  subtitle: "Gold rises or falls. DGRP keeps you in today!",
  cards: [
    {
      trend: "up",
      label: "IF GOLD PRICES RISE",
      title: "Your Rate Stays Locked!",
      text: "Even if gold prices rise, you pay only the rate you locked on day one. No surprises, no price hikes.",
    },
    {
      trend: "down",
      label: "IF GOLD PRICES FALL",
      title: "Pay Less When Gold Falls!",
      text: "If gold prices dip below your locked rate, pre-close at the lower eligible rate and enjoy the savings.",
    },
  ],
};

// `image` is the 100x100 thumbnail (Figma export, 3x, Shopify Files); without one the card shows an icon tile.
export const HOW_IT_WORKS = {
  title: "A Smarter Way to Own Your Dream Piece!",
  subtitle:
    "If the applicable gold rate falls, you can choose to pre-close at the lower rate. Your eligible savings are calculated on the pending gold value, so you can settle early without a pre-closure penalty.",
  steps: [
    {
      title: "Choose a Piece You Love!",
      text: "Select your favorite piece and choose DGRP on its product page to see the 10% advance, installment schedule and benefits before enrolling.",
      icon: "gem",
      href: "#lock-today",
      image: `${SHOPIFY_FILES}/hoose_your_Piece_jpg.jpg?v=1796298508`,
    },
    {
      title: "Reserve It with Just 10%",
      text: "Pay 10% of the plan value to lock the applicable gold rate. Enter your delivery details or choose a participating Lucira store for pickup, then review your plan and confirm your enrollment with ease.",
      icon: "lock",
      href: "#lock-today",
      image: `${SHOPIFY_FILES}/reserve_with_10_image_jpg.jpg?v=1796298508`,
    },
    {
      title: "Pay the Balance in Parts",
      text: "Pay the remaining amount in monthly installments: over 6 months for gold and diamond jewelry, or 3 months for plain gold. Track upcoming payments and pay securely through My Account.",
      icon: "wallet",
      href: "#dgrp-faq",
      image: `${SHOPIFY_FILES}/Pay_the_Balance_jpg.jpg?v=1796298508`,
    },
    {
      title: "Collect Your Piece",
      text: "After you complete all installments or an eligible early pre-closure, Lucira will prepare your jewelry and complimentary silver diamond pendant for dispatch or pickup at your selected store.",
      icon: "package",
      href: "#dgrp-faq",
      image: `${SHOPIFY_FILES}/Collect_your_jewelry_jpg.jpg?v=1796298508`,
    },
  ],
};

export const LOCK_TODAY = {
  title: "Pieces to Lock in Today!",
  // Tab -> collection handle. Every tab is filtered to Shopify price >= DGRP_MIN_PRICE.
  tabs: [
    { label: "All", handle: "bestsellers", cta: "Explore More Pieces" },
    { label: "Diamond", handle: "lab-grown-diamond", cta: "Explore More Pieces" },
    { label: "Gold", handle: "gold-jewelry", cta: "Explore More Pieces" },
    { label: "Gemstone", handle: "gemstone-jewelry", cta: "Explore More Pieces" },
  ],
};

// API path for one tab's pieces (used by the server's first paint and by the client on tab change).
export function lockTodayUrl(handle, limit = 15) {
  const filters = encodeURIComponent(JSON.stringify([{ price: { min: DGRP_MIN_PRICE } }]));
  return `/api/collection?handle=${encodeURIComponent(handle)}&limit=${limit}&filters=${filters}`;
}

// Gold coins are never bookable, whatever their price.
export const isBookable = (p) => !/coin/i.test(`${p?.type || ""} ${p?.title || ""}`);

export const BENEFITS = {
  title: "Key Benefits",
  subtitle: "Enjoy rate protection, flexible installments and a gift.",
  gift: {
    title: "Free Silver Diamond Pendant!",
    text: "Get a certified silver diamond pendant worth ₹10,000, free today.",
  },
  items: [
    { icon: "shield", title: "Rate Protection", text: "Lock your gold rate at enrollment, even if market rates rise" },
    { icon: "lock", title: "Reserved Jewelry", text: "Secure your chosen jewelry piece with just 10% upfront." },
    { icon: "wallet", title: "Flexible Payment", text: "Pay over 3 or 6 months, based on your jewelry type today." },
    { icon: "percent", title: "No Interest or Fees Ever", text: "Pay in installments with no interest or processing fees." },
  ],
};

export const DGRP_FAQ = {
  title: "DGRP FAQs",
  subtitle:
    "Get clear answers about gold rate protection, enrollment, installments, early pre-closure, your complimentary pendant and jewelry collection.",
};

// Answers mirror the booking drawer's terms (FALLBACK_TERMS in DgrpDrawer.jsx); keep them in step.
export const DGRP_FAQ_ITEMS = [
  {
    id: "dgrp-faq-1",
    question: "What is DGRP by Lucira?",
    answer:
      "<p>DGRP is Lucira's Double Gold Rate Protection Program that lets you lock the applicable gold rate on your chosen jewelry with just 10% upfront. Pay the remaining amount in easy monthly installments and receive a complimentary certified silver diamond pendant worth ₹10,000.</p>",
  },
  {
    id: "dgrp-faq-2",
    question: "How does Gold Rate Protection work?",
    answer:
      "<p>When you enroll and pay your 10% advance, the applicable gold rate is locked for your plan. Even if gold prices increase during your installment period, your agreed rate remains protected.</p>",
  },
  {
    id: "dgrp-faq-3",
    question: "What happens if gold prices increase after I enroll?",
    answer:
      "<p>You stay protected! Your gold rate remains locked at the rate applicable on the day of enrollment. Any subsequent increase in gold prices will not increase your agreed installment amount.</p>",
  },
  {
    id: "dgrp-faq-4",
    question: "What if gold prices fall after I enroll?",
    answer:
      "<p>You can choose to pre-close your plan at the lower applicable gold rate. The eligible savings are calculated against your pending gold value and adjusted against your outstanding balance.</p>",
  },
  {
    id: "dgrp-faq-5",
    question: "Can I close my plan before completing all installments?",
    answer:
      "<p>Yes! You can use the Pre-Close &amp; Save option in My Account to settle your outstanding balance at the eligible lower gold rate, if applicable. There is no pre-closure penalty.</p>",
  },
  {
    id: "dgrp-faq-6",
    question: "How many months do I get to complete my payments?",
    answer:
      "<p>Gold and diamond jewelry plans can be completed over 6 months, while plain gold jewelry plans have a 3-month installment tenure.</p>",
  },
  {
    id: "dgrp-faq-7",
    question: "How much do I need to pay to enroll?",
    answer:
      "<p>You only need to pay 10% of the displayed plan value upfront to lock your applicable gold rate and activate your DGRP plan.</p>",
  },
  {
    id: "dgrp-faq-8",
    question: "What payment methods can I use for my installments?",
    answer:
      "<p>You can make installment payments through the secure payment gateway in your My Account portal using supported UPI apps, credit cards, debit cards and net banking.</p>",
  },
  {
    id: "dgrp-faq-9",
    question: "When will I receive my jewelry?",
    answer:
      "<p>Your jewelry and complimentary silver diamond pendant will be prepared for dispatch or store pickup once you complete all your installments or successfully pre-close your plan.</p>",
  },
  {
    id: "dgrp-faq-10",
    question: "Can I collect my jewelry from a Lucira store?",
    answer:
      "<p>Absolutely! You can select Store Pickup during enrollment and choose your preferred participating Lucira showroom.</p>",
  },
  {
    id: "dgrp-faq-11",
    question: "Is the complimentary silver diamond pendant included with every DGRP plan?",
    answer:
      "<p>Yes! Every successfully enrolled DGRP plan includes a complimentary certified silver diamond pendant worth ₹10,000.</p>",
  },
  {
    id: "dgrp-faq-12",
    question: "Do I have to pay interest or a pre-closure penalty?",
    answer:
      "<p>DGRP is designed to let you pay in installments without interest or processing fees. You can also pre-close your plan without any pre-closure penalty.</p>",
  },
  {
    id: "dgrp-faq-13",
    question: "Where can I track my DGRP plan?",
    answer:
      "<p>Log in to your Lucira account and visit the My DGRP Plans section to view your locked rate, installment schedule, payment status and available pre-closure savings.</p>",
  },
  {
    id: "dgrp-faq-14",
    question: "What happens if I miss a monthly installment due date?",
    answer:
      "<p>Each monthly installment includes a 10-day grace period from its due date. If an installment is not paid within the 10-day grace period, you are marked as a defaulter, the lower-rate benefit will not apply, and the higher of your locked rate or the current gold rate on the day of payment will apply.</p>",
  },
  {
    id: "dgrp-faq-15",
    question: "What is the cancellation and refund policy for DGRP?",
    answer:
      "<p>You get free cancellation within 48 hours of booking. After 48 hours, 10% of the order value is deducted as a cancellation fee and the remaining paid amount is refunded. Once the plan is completed and your jewelry is delivered, DGRP orders are eligible for exchange only; money-back refunds do not apply.</p>",
  },
];

export const DGRP_TERMS = {
  title: "DGRP by Lucira : Terms & Conditions",
  items: [
    "Pay 10% of the order value today to book the selected piece and lock today's gold rate.",
    "Pay the balance within 3 months for gold jewelry or 6 months for diamond jewelry. Each monthly installment includes a 10-day grace period from its due date.",
    "If the gold rate increases, you pay only the locked rate on the gold weight.",
    "If the gold rate falls below your locked rate, you can pre-close (pay the full balance) and get the lower rate. There is no penalty for early pre-closure.",
    "Missed payment (defaulter): if an installment is not paid within the 10-day grace period after its due date, you are marked as a defaulter, the lower-rate benefit will not apply, and the higher of your locked rate or the current gold rate on the day of payment will apply.",
    "Cancellation: Free cancellation within 48 hours of booking. After 48 hours, 10% of the order value is deducted as a cancellation fee and the remaining paid amount will be refunded.",
    "Exchange only (no refund): After plan completion and delivery, DGRP orders are eligible for exchange only; money-back refunds do not apply.",
    "No interest and no processing fee.",
    "The DGRP plan is linked to the selected jewelry product and cannot be modified or transferred unless expressly permitted by Lucira.",
    "Your jewelry and complimentary Silver Diamond Pendant are dispatched or handed over only after the full amount is paid.",
    "The brand reserves the right to change or cancel any order at any stage due to unforeseen circumstances, including natural calamities, COVID-19 or similar pandemic-related events, or other exceptional situations beyond its control.",
  ],
};
