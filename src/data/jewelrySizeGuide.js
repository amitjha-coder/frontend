/**
 * Content for /pages/jewelry-size-guide.
 *
 * Everything on the page is driven from this file: edit copy, chart rows,
 * images, PDFs and videos here. Images and files live on the Shopify Files CDN
 * (Shopify admin > Content > Files) - upload there, then paste the file name
 * into `cdn()` below.
 *
 * Per-tab sections are optional: leave `diagram`, `pdf`, `video`, `steps` or
 * `measureGuide` out (or null) and that block is simply not rendered.
 *
 * Ring rows are not duplicated here - they come from the single source of
 * truth in ./ringSizes.js.
 */
import { WHOLE_IND_SIZES } from "./ringSizes";

const CDN_FILES = "https://cdn.shopify.com/s/files/1/0739/8516/3482/files";
const cdn = (file) => `${CDN_FILES}/${file}`;

const WHATSAPP_NUMBER = "+917304464910";
const whatsapp = (text) =>
  `https://api.whatsapp.com/send?phone=${WHATSAPP_NUMBER}&text=${encodeURIComponent(text)}`;

export const SIZE_GUIDE_HERO = {
  title: "Jewelry Size Guide",
  subtitle:
    "Find your perfect fit for rings, bracelets, bangles and necklaces in a few simple steps.",
  image: cdn("e333316c5f38b381e52e1fcc0f4d182df8d6b2bb.jpg"),
};

export const SIZE_GUIDE_CONTACT = {
  phoneHref: "tel:+919004436052",
  whatsappHref: whatsapp("Hi, I need help finding my jewelry size."),
};

// Videos uploaded to Shopify Files: `id` is the hash in the file's CDN URL,
// `rendition` the 720p MP4 Shopify generated, `posterV` the version on the
// auto-generated preview image (shown before the video plays).
const shopifyVideo = (id, rendition, posterV, title) => ({
  src: `https://cdn.shopify.com/videos/c/vp/${id}/${id}.${rendition}.mp4`,
  poster: cdn(`preview_images/${id}.thumbnail.0000000000.jpg?v=${posterV}`),
  title,
});

export const SIZE_GUIDE_TABS = [
  {
    id: "rings",
    label: "Rings",
    icon: cdn("caf887c9478a8e0581e7d77066888a57c304212a.png"),
    chart: {
      title: "Ring Size Chart",
      intro:
        "Match your ring's inner diameter or your finger's circumference to find your size in Indian, US and UK sizing.",
      columns: ["Diameter (mm)", "Circumference (mm)", "India", "USA / Canada", "UK"],
      rows: WHOLE_IND_SIZES.map((s) => [
        s.diameterMm.toFixed(1),
        s.circumferenceMm.toFixed(1),
        s.indLabel,
        s.us,
        s.uk ?? "-",
      ]),
    },
    diagram: {
      src: cdn("Group_1321316742.png"),
      alt: "Ring circumference and inner diameter explained",
      width: 1000,
      height: 440,
    },
    diy: {
      intro:
        "No ring to measure? All you need is a strip of paper and a ruler. Measure in the evening with warm hands for the most accurate result.",
      steps: [
        { title: "Wrap a paper strip around your finger", image: cdn("ring-size-guide-step-1.jpg?v=1795519624") },
        { title: "Mark where the ends meet", image: cdn("ring-size-guide-step-2.jpg?v=1795519626") },
        { title: "Measure the length in millimetres", image: cdn("ring-size-guide-step-3.jpg?v=1795519628") },
        { title: "Match it to the circumference column", image: cdn("ring-size-guide-step-4.jpg?v=1795519630") },
      ],
      video: shopifyVideo("8f8c052114bd40d8841bb2db91fb0752", "HD-720p-4.5Mbps-102550952", 1795519650, "How to measure your ring size"),
    },
    help: {
      title: "Still unsure about your ring size?",
      text: "Our jewelry experts can help you find the right size over chat or a quick call. If your knuckle is larger than the base of your finger, choose a size that slides on comfortably.",
    },
  },
  {
    id: "bracelets",
    label: "Bracelets",
    icon: cdn("6a71874b510644426ca8c83260713e8689f304c5.png"),
    chart: {
      title: "Bracelet Size Chart",
      intro:
        "A well-fitted bracelet sits comfortably without sliding over your hand. Find your wrist size below.",
      columns: ["Size (cm)", "Size (inches)"],
      rows: [
        ["12.70", '5"'],
        ["13.97", '5.5"'],
        ["15.24", '6"'],
        ["16.51", '6.5"'],
        ["17.78", '7"'],
        ["19.05", '7.5"'],
        ["20.32", '8"'],
        ["21.59", '8.5"'],
        ["22.86", '9"'],
      ],
    },
    diy: {
      intro:
        "All you need is a piece of thread and a ruler. Keep it comfortable around your wrist: not too tight, not too loose.",
      steps: [
        { title: "Wrap a thread around your wrist", image: cdn("bracelet-size-guide-step-1.jpg?v=1795519602") },
        { title: "Mark where the ends meet", image: cdn("bracelet-size-guide-step-2.jpg?v=1795519603") },
        { title: "Measure the length with a ruler", image: cdn("bracelet-size-guide-step-3.jpg?v=1795519604") },
        { title: "Find that number in the size chart", image: cdn("bracelet-size-guide-step-4.jpg?v=1795519606") },
      ],
      video: shopifyVideo("910e76f0520c40829d871a28d1706356", "HD-720p-3.0Mbps-102550903", 1795519628, "How to measure your bracelet size"),
    },
    help: {
      title: "Still unsure about your bracelet size?",
      text: "Our jewelry experts can help you choose between a snug and a relaxed fit over chat or a quick call.",
    },
  },
  {
    id: "bangles",
    label: "Bangles",
    icon: cdn("92a14a90569779873bddf7d62c58c19990ec76cf.png"),
    chart: {
      title: "Bangle Size Chart",
      intro:
        "Say goodbye to tight or loose bangles. Bangles must slide over the widest part of your hand, so measure your hand, not just your wrist.",
      // Aana format, from the Lucira bangle size chart (Nov 2026 size guide assets).
      columns: [
        "Bangle Size",
        "Diameter (in)",
        "Diameter (mm)",
        "Circumference (in)",
        "Circumference (mm)",
      ],
      rows: [
        ["2-2", "2.125", "54.0", "6.68", "169.6"],
        ["2-3", "2.1875", "55.5", "6.86", "174.4"],
        ["2-4", "2.25", "57.2", "7.07", "179.6"],
        ["2-5", "2.3125", "58.7", "7.26", "184.5"],
        ["2-6", "2.375", "60.3", "7.46", "189.5"],
        ["2-7", "2.4375", "61.9", "7.66", "194.5"],
        ["2-8", "2.5", "63.5", "7.85", "199.5"],
        ["2-9", "2.5625", "65.1", "8.05", "204.5"],
        ["2-10", "2.625", "66.7", "8.25", "209.5"],
        ["2-11", "2.6875", "68.3", "8.44", "214.5"],
        ["2-12", "2.75", "69.8", "8.64", "219.4"],
        ["2-13", "2.8125", "71.4", "8.84", "224.4"],
        ["2-14", "2.875", "73.0", "9.03", "229.4"],
      ],
    },
    diy: {
      intro: "The easiest way is to measure a bangle that already fits you well.",
      steps: [
        { title: "Take a bangle that fits you well", image: cdn("bangle-size-guide-step-1.jpg?v=1795519589") },
        { title: "Mark its inner edges on paper", image: cdn("bangle-size-guide-step-2.jpg?v=1795519592") },
        { title: "Measure the inner diameter", image: cdn("bangle-size-guide-step-3.jpg?v=1795519593") },
        { title: "Match it to the size chart", image: cdn("bangle-size-guide-step-4.jpg?v=1795519595") },
      ],
      video: shopifyVideo("95417621eade48189975c6b927cf7089", "HD-720p-3.0Mbps-102550892", 1795519617, "How to measure your bangle size"),
    },
    help: {
      title: "Still unsure about your bangle size?",
      text: "Our jewelry experts can help you find a bangle that slides on easily and sits well over chat or a quick call.",
    },
  },
  {
    id: "necklaces",
    label: "Necklaces",
    icon: cdn("9e4373469b49bfa18ecfe1e2963e6a57033e149c.png"),
    chart: {
      title: "Necklace Length Guide",
      intro:
        "Choosing the right necklace length enhances your personal style and outfit. Here is where each length sits.",
      columns: ["Length", "Style", "How it sits"],
      rows: [
        ['14"', "Choker", "Sits snugly at the base of the neck. Ideal for off-shoulder and V-neck outfits."],
        ['16"', "Collarbone", "Versatile and perfect for layering with pendants."],
        ['18"', "Princess (most popular)", "Sits just below the collarbone, complementing most outfits."],
        ['20"', "Matinee", "Falls around the top of the bust, perfect for professional wear."],
        ['24"', "Opera", "Elegant and suited for formal occasions. Can be doubled for a layered look."],
        ['30"+', "Rope", "A bold statement piece, ideal for layering."],
      ],
    },
    diy: {
      intro: "Measure with a flexible tape or a piece of string where you'd like the necklace to sit.",
      steps: [
        { title: "Drape a tape where the necklace will sit", image: cdn("necklace-size-guide-step-1.jpg?v=1795519613") },
        { title: "Read the length where the ends meet", image: cdn("necklace-size-guide-step-2.jpg?v=1795519614") },
        { title: "Add 2 inches for comfort, 4 for a looser drape", image: cdn("necklace-size-guide-step-3.jpg?v=1795519617") },
        { title: "Compare with the length guide above", image: cdn("necklace-size-guide-step-4.jpg?v=1795519619") },
      ],
      video: shopifyVideo("2e5ec0a4f72f499f9c50ef1bf0e76b9a", "HD-720p-1.6Mbps-102550936", 1795519640, "How to measure your necklace length"),
    },
    help: {
      title: "Still unsure about your necklace length?",
      text: "Our jewelry experts can suggest the right length for your outfit and neckline over chat or a quick call.",
    },
  },
];

export const SIZE_GUIDE_FAQS = [
  {
    question: "How do I find my ring size at home?",
    answer:
      "Wrap a strip of paper or string around the base of your finger, mark where the ends meet and measure the length in millimetres. Match that number to the circumference column in our ring size chart. If you already own a ring that fits, measure its inner diameter instead.",
  },
  {
    question: "When is the best time to measure my finger?",
    answer:
      "Measure in the evening, when your fingers are slightly larger, and make sure your hands are warm. Avoid measuring after alcohol or salty food, as both can cause swelling.",
  },
  {
    question: "What if I am between two ring sizes?",
    answer:
      "Choose the larger size. If your knuckle is larger than the base of your finger, measure both and pick a size that slides over the knuckle comfortably.",
  },
  {
    question: "How do I choose the right bracelet size?",
    answer:
      "Measure your wrist where the bracelet will sit and add about 1 inch for a comfortable fit if the bracelet has a clasp. For bangles and cuffs, measure the widest part of your hand instead.",
  },
  {
    question: "Which necklace length is the most popular?",
    answer:
      "The 18-inch princess length is our most popular. It sits just below the collarbone and suits most necklines and outfits.",
  },
  {
    question: "Can someone help me find my size?",
    answer:
      "Yes. Chat with our jewelry experts on WhatsApp or call us, and we will help you find the right size. You can also visit a Lucira store to get professionally sized.",
  },
];
