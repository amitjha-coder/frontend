/**
 * Signup scratch-card config, edited in the dashboard (Scratch Card Studio)
 * and served by GET /api/settings/signup-scratch-card.
 *
 * DEFAULT_THEME is the Diwali card that used to be hard-coded here; it is the
 * fallback whenever the backend is unreachable, and every theme from the
 * backend is merged over it so a missing field can never break the popup.
 *
 * Loading is stale-while-revalidate: the last config is kept in localStorage
 * so the popup renders instantly, and a fresh copy is fetched once per page
 * load (AutoAuthPopup prefetches it long before the popup shows).
 */

const CDN = "https://cdn.shopify.com/s/files/1/0739/8516/3482/files";
const STORAGE_KEY = "lucira_scratch_cfg_v1";

export const DEFAULT_THEME = {
  id: "diwali",
  name: "Diwali",
  enabled: true,
  startAt: null,
  endAt: null,
  badge: {
    mode: "image",
    image: `${CDN}/Group_1400004297.png?v=1793791532`,
    alt: "Happy Diwali – Scratch & Win",
    widthPct: 70,
    overlapPct: 12,
    text: "Happy Diwali",
    subtext: "SCRATCH & WIN",
    textColor: "#5a413f",
    bgColor: "#ffffff",
    font: "script",
    style: "pill",
    icon: "",
    // Desktop only: where the badge sits in the space above the form.
    deskAlign: "center", // top | center | bottom
    deskSpaceTop: 0,
    deskSpaceBottom: 0,
  },
  cover: {
    image: `${CDN}/Frame_1437258093.png?v=1793776116`,
    fillColor: "#5a413f",
    borderColor: "#ffffff",
    borderWidth: 3,
    radius: 12,
  },
  ticket: {
    topColor: "#5a413f",
    bottomColor: "#ffffff",
    textColor: "#5a413f",
    subTextColor: "#5B5B5B",
    perforationColor: "#3a2826",
    logo: `${CDN}/logo.svg`,
    logoWhite: true,
  },
  backdrop: { color: "#1f1f1f", opacity: 92, image: "" },
  sheet: { primaryColor: "#5a413f", primaryTextColor: "#ffffff", buttonRadius: 4 },
  effects: {
    ambient: { type: "fireworks", colors: ["#f5c76a", "#ffe2a8", "#f0a868"], density: 6, speed: 1 },
    glow: { enabled: true, color: "#f5c76a", intensity: 1 },
    float: { enabled: true },
    shimmer: { enabled: true },
    entrance: "spring",
    confetti: { enabled: true, colors: ["#5a413f", "#e6b85c", "#f3d9b1", "#b77766", "#ffffff", "#d4a373"], count: 44 },
    sparks: { enabled: true, colors: ["#f3d9b1", "#e6b85c", "#ffffff", "#d4a373"] },
    haptics: { enabled: true },
  },
  scratch: {
    brushSize: 22,
    threshold: 50,
    tapRevealAfterSecs: 6,
    hintText: "Scratch here to reveal",
    lockedText: "Verify to scratch",
    tapRevealText: "Tap to reveal instead",
  },
  copy: {
    phoneTitle: "Scratch & Win Assured Rewards",
    phoneSubtitle: "Verify your number to unlock your Lucira scratch card",
    continueCta: "Continue",
    otpWelcomeNew: "Welcome to Lucira Jewelry",
    otpWelcomeExisting: "Welcome back to Lucira Jewelry",
    verifyCta: "Verify",
    revealCta: "Reveal My Code",
    reactivateCta: "Reactivate My Code",
    detailsTitle: "Welcome to Lucira Jewelry",
    detailsSubtitle: "Enter your details to create your account",
    createAccountCta: "Create Account",
    verifiedTitle: "Verified Successfully",
    verifiedNewSubtitle: "Your Account has been created Successfully",
    verifiedExistingSubtitle: "Welcome back! Your scratch card is ready",
    scratchCta: "Scratch The Card",
    wonTitle: "You Won ₹{amount} OFF",
    validityText: "Coupon Valid For Next {days} Day{s} at Checkout",
    wonFootnote: "Your Reward is Ready to use at Checkout. *T&C Applicable",
    continueShoppingCta: "Continue Shopping",
    ticketWonTitle: "You Won",
    ticketWonSubtitle: "on Your Next Purchase",
    ticketAlreadyTitle: "You Have Already Won",
    ticketRevealSubtitle: "Enter OTP to Reveal your Code",
    ticketReactivateSubtitle: "Enter OTP to Reactivate your Code",
  },
};

// Desktop popup (Scratch Card Studio → Visibility & trigger). Off → desktop keeps the spin wheel.
export const DEFAULT_DESKTOP = {
  enabled: false,
  width: 730,
  delaySeconds: 15,
  pdpDelaySeconds: 10,
  frequency: "session",
};

export const DEFAULT_CONFIG = {
  enabled: true,
  activeThemeId: "diwali",
  themes: [DEFAULT_THEME],
  rewards: {
    windowDays: 7,
    prizes: [
      { value: "1500_off", label: "₹1,500 OFF", amount: 1500 },
      { value: "1000_off", label: "₹1,000 OFF", amount: 1000 },
      { value: "750_off", label: "₹750 OFF", amount: 750 },
    ],
  },
  trigger: { delaySeconds: 15, pdpDelaySeconds: 10, excludedPaths: [] },
  desktop: DEFAULT_DESKTOP,
};

const isObj = (v) => v && typeof v === "object" && !Array.isArray(v);

/** Deep-merge `src` over `base`; arrays and primitives from `src` replace. */
function mergeDeep(base, src) {
  if (!isObj(src)) return base;
  const out = { ...base };
  for (const [k, v] of Object.entries(src)) {
    if (v === undefined) continue;
    out[k] = isObj(base?.[k]) && isObj(v) ? mergeDeep(base[k], v) : v;
  }
  return out;
}

export function normalizeTheme(theme) {
  return mergeDeep(DEFAULT_THEME, theme || {});
}

// theme.desktop: partial theme laid over the theme on desktop (Scratch Card
// Studio → Desktop). Themes saved before it existed get a lighter backdrop and
// a smaller badge (it sits at the top of the form column).
export const DEFAULT_DESKTOP_OVERRIDES = { backdrop: { opacity: 60 }, badge: { widthPct: 57 } };

/** The theme as a given layout shows it ("desktop" applies theme.desktop). */
export function themeForLayout(theme, layout = "mobile") {
  const t = normalizeTheme(theme);
  if (layout !== "desktop") return t;
  const ov = isObj(theme?.desktop) ? theme.desktop : DEFAULT_DESKTOP_OVERRIDES;
  return mergeDeep(t, ov);
}

export function normalizeConfig(cfg) {
  if (!isObj(cfg)) return DEFAULT_CONFIG;
  const themes = Array.isArray(cfg.themes) && cfg.themes.length ? cfg.themes.map(normalizeTheme) : DEFAULT_CONFIG.themes;
  return {
    ...DEFAULT_CONFIG,
    ...cfg,
    themes,
    rewards: mergeDeep(DEFAULT_CONFIG.rewards, cfg.rewards),
    trigger: mergeDeep(DEFAULT_CONFIG.trigger, cfg.trigger),
    desktop: mergeDeep(DEFAULT_DESKTOP, cfg.desktop),
  };
}

/**
 * Theme live right now. `?scratch_theme=<id>` previews any theme on the real
 * site (QA a scheduled festival theme before it goes live).
 */
export function resolveScratchTheme(config, now = Date.now()) {
  const cfg = config || DEFAULT_CONFIG;
  const themes = (cfg.themes || []).filter((t) => t.enabled !== false);
  if (typeof window !== "undefined") {
    try {
      const forced = new URLSearchParams(window.location.search).get("scratch_theme");
      const hit = forced && (cfg.themes || []).find((t) => t.id === forced);
      if (hit) return normalizeTheme(hit);
    } catch {}
  }
  const scheduled = themes.find((t) => {
    if (!t.startAt && !t.endAt) return false;
    const s = t.startAt ? new Date(t.startAt).getTime() : -Infinity;
    const e = t.endAt ? new Date(t.endAt).getTime() : Infinity;
    return now >= s && now < e;
  });
  return normalizeTheme(scheduled || themes.find((t) => t.id === cfg.activeThemeId) || themes[0] || DEFAULT_THEME);
}

/** "{amount}" / "{days}" / "{s}" placeholders in dashboard copy. */
export function fillTemplate(text, vars = {}) {
  return String(text ?? "").replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined ? String(vars[k]) : m));
}

let memory = null;
let inflight = null;

function readStored() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? normalizeConfig(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

/** Synchronous best guess: this page load's fetch, else the last stored copy, else defaults. */
export function getCachedScratchConfig() {
  if (memory) return memory;
  if (typeof window === "undefined") return DEFAULT_CONFIG;
  return readStored() || DEFAULT_CONFIG;
}

export function hasFreshScratchConfig() {
  return !!memory;
}

/** Fetches once per page load; resolves to defaults on any failure (never rejects). */
export function loadScratchConfig() {
  if (memory) return Promise.resolve(memory);
  if (inflight) return inflight;
  if (typeof window === "undefined") return Promise.resolve(DEFAULT_CONFIG);
  const raw = process.env.NEXT_PUBLIC_BACKEND_URL && process.env.NEXT_PUBLIC_BACKEND_URL.trim() !== "" ? process.env.NEXT_PUBLIC_BACKEND_URL : "http://localhost:8080";
  let base = raw.replace(/\/$/, "");
  if (window.location.protocol === "https:" && base.startsWith("http://") && !/localhost|127\.0\.0\.1/.test(base)) {
    base = base.replace(/^http:\/\//i, "https://");
  }
  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timeout = setTimeout(() => controller?.abort(), 6000);
  // no-cache: revalidate with the backend on every page load. The response is
  // marked cacheable (max-age=60, stale-while-revalidate=300), so without this
  // the browser can keep showing settings from before a Studio save for minutes.
  inflight = fetch(`${base}/api/settings/signup-scratch-card`, { signal: controller?.signal, cache: "no-cache" })
    .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
    .then((data) => {
      memory = normalizeConfig(data);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
      } catch {}
      return memory;
    })
    .catch(() => {
      memory = readStored() || DEFAULT_CONFIG;
      return memory;
    })
    .finally(() => {
      clearTimeout(timeout);
      inflight = null;
    });
  return inflight;
}
