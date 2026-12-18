import { pushPromoClick } from "@/lib/gtm";
import { getCachedScratchConfig, hasDashboardScratchConfig } from "@/lib/scratchCardConfig";

// Signup popup: 100% scratch card on mobile; desktop gets it when the dashboard switch is on, else the wheel.
export const SIGNUP_EXPERIMENT_ID = "signup_popup_mobile_v1";
export const VARIANT_SPIN = "spin_wheel";
export const VARIANT_SCRATCH = "scratch_card";

const STORAGE_KEY = "lucira_signup_exp_v1";

// 0 = kill switch (everyone on the wheel), 100 = full rollout (default: 100% scratch card on mobile).
const SCRATCH_PERCENT = (() => {
  const envVal = process.env.NEXT_PUBLIC_SCRATCH_CARD_PERCENT;
  const n = envVal !== undefined && envVal !== "" ? Number(envVal) : 100;
  return Number.isFinite(n) ? Math.min(100, Math.max(0, n)) : 100;
})();

/**
 * Mobile signup variant: 100% Scratch Card.
 * `?signup_variant=spin_wheel|scratch_card` can still be used for QA.
 * Any legacy "spin_wheel" stored in localStorage from earlier tests is automatically updated.
 */
export function getSignupVariant() {
  if (typeof window === "undefined") return VARIANT_SCRATCH;
  try {
    const forced = new URLSearchParams(window.location.search).get("signup_variant");
    if (forced === VARIANT_SPIN) {
      localStorage.setItem(STORAGE_KEY, forced);
      return forced;
    }
    if (forced === VARIANT_SCRATCH) {
      localStorage.setItem(STORAGE_KEY, forced);
      return forced;
    }
    if (SCRATCH_PERCENT <= 0) return VARIANT_SPIN;
    // Dashboard kill switch (Scratch Card Studio → "Scratch card live").
    if (getCachedScratchConfig()?.enabled === false) return VARIANT_SPIN;
    // 100% rollout: always assign and return scratch_card on mobile
    localStorage.setItem(STORAGE_KEY, VARIANT_SCRATCH);
    return VARIANT_SCRATCH;
  } catch {
    return VARIANT_SCRATCH;
  }
}

/**
 * Desktop signup variant: the scratch card when the dashboard switch
 * (Scratch Card Studio → "Scratch card on desktop") is on, else the wheel.
 * `?signup_variant=spin_wheel|scratch_card` forces either for QA.
 */
export function getDesktopSignupVariant(config = getCachedScratchConfig()) {
  if (typeof window === "undefined") return VARIANT_SPIN;
  try {
    const forced = new URLSearchParams(window.location.search).get("signup_variant");
    if (forced === VARIANT_SPIN || forced === VARIANT_SCRATCH) return forced;
  } catch {}
  if (SCRATCH_PERCENT <= 0) return VARIANT_SPIN;
  return config?.desktop?.enabled === true ? VARIANT_SCRATCH : VARIANT_SPIN;
}

/**
 * Every signup surface (auto popup, "Register", Offers, /register) asks this
 * before choosing what to show: true → the dashboard scratch card, false → the
 * spin wheel (only when the dashboard turned the scratch card off for that
 * device, or QA forced `?signup_variant=spin_wheel`). If the dashboard
 * settings were never available here it is true, so an outage shows the
 * neutral scratch card instead of the old wheel.
 */
export function isScratchSignupOn(device) {
  const variant = device === "desktop" ? getDesktopSignupVariant() : getSignupVariant();
  if (variant === VARIANT_SCRATCH) return true;
  if (typeof window !== "undefined") {
    try {
      if (new URLSearchParams(window.location.search).get("signup_variant") === VARIANT_SPIN) return false;
    } catch {}
  }
  return !hasDashboardScratchConfig();
}

// Desktop scratch-card frequency ("day" / "week"); "session" relies on the
// session flag AutoAuthPopup already sets.
const DESKTOP_SHOWN_KEY = "lucira_scratch_desktop_last_shown";
const FREQUENCY_MS = { day: 86400000, week: 7 * 86400000 };

export function desktopFrequencyBlocks(frequency) {
  const span = FREQUENCY_MS[frequency];
  if (!span) return false;
  try {
    const last = Number(localStorage.getItem(DESKTOP_SHOWN_KEY));
    return Number.isFinite(last) && last > 0 && Date.now() - last < span;
  } catch {
    return false;
  }
}

export function markDesktopShown() {
  try {
    localStorage.setItem(DESKTOP_SHOWN_KEY, String(Date.now()));
  } catch {}
}

/**
 * The A/B test's success metric: ONE `promoClick` when a customer logs in or
 * signs up successfully through the auto popup, in the site's standard
 * 5-field promoClick shape:
 *   creative_name  "Signup Popup - Login Success"
 *   promo_id       which popup: "scratch_card" | "spin_wheel"
 *   promo_position reward value: "750_off" | "1000_off" | "1500_off" | "none"
 *   promo_name     "New User" (account created) | "Existing User" (logged in)
 *   location_id    page path the popup was on
 * Desktop gets the scratch card only when switched on in the dashboard —
 * split by GA4's device category.
 */
export function trackSignupSuccess({ variant, isNewUser, rewardValue } = {}) {
  if (!variant) return;
  pushPromoClick({
    creative_name: "Signup Popup - Login Success",
    promo_id: variant,
    promo_position: rewardValue || "none",
    promo_name: isNewUser ? "New User" : "Existing User",
    location_id: typeof window !== "undefined" ? window.location.pathname : "",
  });
}
