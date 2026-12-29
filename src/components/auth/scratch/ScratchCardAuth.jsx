"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { toast } from "react-toastify";
import { AnimatePresence, motion, useAnimation, useReducedMotion } from "framer-motion";
import { AddEmailStep } from "@/components/auth/AddEmailStep";
import { sendOtpApi, verifyOtpApi, registerCustomer, rewardLookupApi, trackScratchCardView } from "@/lib/api";
import { getSessionId } from "@/redux/features/cart/cartSlice";
import { cleanPhoneInput } from "@/lib/phone";
import { useCompleteLogin } from "@/hooks/useCompleteLogin";
import { trackSignupSuccess, VARIANT_SCRATCH } from "@/lib/signupExperiment";
import {
  fillTemplate,
  getCachedScratchConfig,
  DEFAULT_DESKTOP,
  hasFreshScratchConfig,
  loadScratchConfig,
  resolveScratchTheme,
  themeForLayout,
} from "@/lib/scratchCardConfig";
import { RewardTicket } from "./RewardTicket";
import { ScratchSurface } from "./ScratchSurface";
import { AmbientEffects, CardGlow, Confetti, TextBadge } from "./ScratchEffects";

const DEFAULT_BADGE_RATIO = 232 / 350; // the Diwali badge PNG
const TEXT_BADGE_RATIO = 0.42;
const TEXT_BADGE_ICON_RATIO = 0.6;
const OTP_RESEND_SECONDS = 30;
const DESK_FRAME_PAD = 11; // white frame padding on desktop
const DESK_GAP = 15; // card ↔ form column on desktop
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const EMPTY_OTP = ["", "", "", ""];

// Only used if the backend has not been redeployed with the scratch-card
// reward yet — same odds as the wheel so the flow never dead-ends.
const FALLBACK_PRIZES = [
  { value: "1500_off", label: "₹1,500 OFF", amount: 1500, code: "GRAND1500" },
  { value: "1000_off", label: "₹1,000 OFF", amount: 1000, code: "GRAND1000" },
  { value: "750_off", label: "₹750 OFF", amount: 750, code: "GRAND750" },
];

// Card entrance styles selectable in the dashboard.
const ENTRANCES = {
  spring: { initial: { opacity: 0, scale: 0.8, y: 30 }, transition: { type: "spring", stiffness: 220, damping: 20 } },
  fade: { initial: { opacity: 0 }, transition: { duration: 0.5 } },
  zoom: { initial: { opacity: 0, scale: 0.3 }, transition: { type: "spring", stiffness: 180, damping: 14 } },
  drop: { initial: { opacity: 0, y: -260 }, transition: { type: "spring", stiffness: 160, damping: 13 } },
  flip: { initial: { opacity: 0, rotateY: 100, scale: 0.9 }, transition: { type: "spring", stiffness: 140, damping: 16 } },
};

// A/B success metric: one promoClick per successful popup login/sign-up.
const trackSuccess = (isNewUser, rewardValue) => trackSignupSuccess({ variant: VARIANT_SCRATCH, isNewUser, rewardValue });

function splitFullName(value) {
  const parts = String(value ?? "").trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return { firstName: parts[0] || "", lastName: "" };
  const lastName = parts.pop();
  return { firstName: parts.join(" "), lastName };
}

// A fresh or "reactivated" reward shows the full window; one still inside its
// window shows what is left of it.
function withDaysLeft(r, windowDays = 7) {
  if (!r) return r;
  const full = r.windowDays || windowDays;
  if (r.fresh || r.status === "expired" || !r.expiresAt) return { ...r, daysLeft: full };
  const days = Math.max(1, Math.ceil((new Date(r.expiresAt).getTime() - Date.now()) / 86400000));
  return { ...r, daysLeft: days };
}

function friendlyError(message = "") {
  const m = message.toLowerCase();
  if (m.includes("email") && (m.includes("taken") || m.includes("exists"))) {
    return "This email is already linked to another number. Please use a different email.";
  }
  return message || "Something went wrong. Please try again.";
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const el = document.createElement("textarea");
    el.value = text;
    el.style.position = "fixed";
    el.style.opacity = "0";
    document.body.appendChild(el);
    el.select();
    document.execCommand("copy");
    document.body.removeChild(el);
  }
}

/*
 * Demo mode (dashboard live preview): the whole flow runs with fake APIs —
 * any 4-digit OTP works, a number ending in 0000 behaves like an existing
 * customer who already won, nothing is sent, logged in or tracked.
 */
function demoPrize(prizes, i = 0) {
  const list = prizes?.length ? prizes : FALLBACK_PRIZES;
  const p = list[i % list.length];
  return { value: p.value, label: p.label, amount: p.amount, code: `PREVIEW${p.amount}` };
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
function makeDemoApi(prizes) {
  const isExisting = (m) => String(m).endsWith("0000");
  return {
    rewardLookup: async (m) =>
      isExisting(m) ? { exists: true, reward: { ...demoPrize(prizes), status: "active" } } : { exists: false, reward: null },
    sendOtp: async () => wait(400),
    verifyOtp: async (m) => {
      await wait(400);
      return isExisting(m)
        ? { status: "LOGIN", reward: { ...demoPrize(prizes), status: "active", expiresAt: new Date(Date.now() + 4 * 86400000).toISOString() } }
        : { status: "REGISTER_REQUIRED" };
    },
    register: async () => {
      await wait(400);
      const i = Math.floor(Math.random() * (prizes?.length || 3));
      return { status: "REGISTER_SUCCESS", reward: { ...demoPrize(prizes, i), status: "active", fresh: true } };
    },
  };
}
const LIVE_API = { rewardLookup: rewardLookupApi, sendOtp: sendOtpApi, verifyOtp: verifyOtpApi, register: registerCustomer };

// Keeps the overlay inside the visible area when the mobile keyboard opens.
function useVisualViewportBox() {
  const [box, setBox] = useState(null);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    // Every time focus moves to another field, Android's keyboard drops its
    // autofill strip (~60px) for a couple of frames and puts it back, so the
    // viewport grows and shrinks again. Shrinking (keyboard opening) is applied
    // at once; a small grow while the keyboard is up only once it has held.
    // The site uses interactive-widget=resizes-content, so window.innerHeight
    // shrinks with the keyboard too — "open" is measured against the tallest
    // (keyboard-closed) height seen instead.
    let closedHeight = Math.max(window.innerHeight, vv.height);
    let shown = null;
    let growTimer = null;
    const apply = (height, top) => {
      if (shown && shown.height === height && shown.top === top) return;
      shown = { height, top };
      setBox(shown);
    };
    const update = () => {
      clearTimeout(growTimer);
      const height = vv.height;
      closedHeight = Math.max(closedHeight, height);
      const keyboardOpen = closedHeight - height > 120;
      if (shown && keyboardOpen && height > shown.height && height - shown.height < 150) {
        growTimer = setTimeout(() => apply(vv.height, vv.offsetTop), 250);
        return;
      }
      apply(height, vv.offsetTop);
    };
    update();
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    return () => {
      clearTimeout(growTimer);
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
    };
  }, []);
  return box;
}

// Tallest viewport seen (keyboard closed). The card is laid out against this so
// it never shrinks or moves when the keyboard opens or the sheet hides.
function useBaselineHeight() {
  const [h, setH] = useState(() => (typeof window === "undefined" ? 700 : window.innerHeight));
  useEffect(() => {
    const vv = window.visualViewport;
    // The keyboard never changes the width, so a width change (rotation,
    // resizing the window) is a real new viewport: start the baseline over.
    // The height often lands in a later resize event (iOS rotation does this),
    // so follow it both ways for a moment after the width changes.
    let lastWidth = window.innerWidth;
    let followUntil = 0;
    const update = () => {
      const current = Math.max(vv?.height || 0, window.innerHeight);
      if (window.innerWidth !== lastWidth) {
        lastWidth = window.innerWidth;
        followUntil = Date.now() + 700;
      }
      setH((prev) => (Date.now() < followUntil ? current : Math.max(prev, current)));
    };
    update();
    vv?.addEventListener("resize", update);
    window.addEventListener("resize", update);
    return () => {
      vv?.removeEventListener("resize", update);
      window.removeEventListener("resize", update);
    };
  }, []);
  return h;
}

function useViewportWidth() {
  const [w, setW] = useState(() => (typeof window === "undefined" ? 375 : window.innerWidth));
  useEffect(() => {
    const update = () => setW(window.innerWidth);
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);
  return w;
}

// One real input drawn as four boxes. Hopping focus between four inputs made
// Android restart the keyboard on every digit (and every backspace), which
// briefly resized the viewport and shook the sheet.
function OtpBoxes({ otp, setOtp, onComplete, firstRef, error }) {
  const [focused, setFocused] = useState(false);
  const code = otp.join("");
  const active = Math.min(code.length, 3);

  const handleChange = (raw) => {
    const digits = raw.replace(/\D/g, "").slice(0, 4);
    setOtp([0, 1, 2, 3].map((i) => digits[i] || ""));
    if (digits.length === 4 && code.length < 4) onComplete(digits);
  };

  // Keep the caret at the end so typing and backspace always act on the last box.
  const caretToEnd = (e) => {
    const len = e.currentTarget.value.length;
    e.currentTarget.setSelectionRange?.(len, len);
  };

  return (
    <div className="relative grid grid-cols-4 gap-3">
      {otp.map((digit, i) => (
        <div
          key={i}
          aria-hidden="true"
          className={`h-[46px] w-full flex items-center justify-center text-[18px] font-semibold border bg-[#FAFAFA] rounded-[4px] ${
            error ? "border-[#D92D20]" : focused && i === active ? "border-[color:var(--sc-primary)]" : "border-[#E2E2E2]"
          } ${digit ? "text-black" : "text-[#9a9a9a]"}`}
        >
          {digit || (focused && i === active ? <span className="lucira-otp-caret w-px h-[20px] bg-black" /> : "-")}
        </div>
      ))}
      <input
        ref={firstRef}
        type="tel"
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={4}
        aria-label="Enter the 4-digit OTP"
        className="absolute inset-0 w-full h-full opacity-0 text-[16px] border-none outline-none bg-transparent"
        value={code}
        onChange={(e) => handleChange(e.target.value)}
        onFocus={(e) => {
          setFocused(true);
          caretToEnd(e);
        }}
        onBlur={() => setFocused(false)}
        onClick={caretToEnd}
        onKeyUp={caretToEnd}
      />
      <style>{`
        .lucira-otp-caret { animation: luciraOtpCaret 1s steps(1) infinite; }
        @keyframes luciraOtpCaret { 50% { opacity: 0; } }
      `}</style>
    </div>
  );
}

const PrimaryButton = ({ children, style, ...props }) => (
  <button
    type="button"
    className="w-full h-[46px] text-[16px] tracking-[0.3px] uppercase border-none cursor-pointer disabled:opacity-60 active:scale-[0.99] transition-transform"
    style={{
      background: "var(--sc-primary)",
      color: "var(--sc-primary-text)",
      borderRadius: "var(--sc-btn-radius)",
      ...style,
    }}
    {...props}
  >
    {children}
  </button>
);

const CheckIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#16a34a" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="12" cy="12" r="10" />
    <path d="m8 12.5 2.5 2.5L16 9.5" />
  </svg>
);

// Initial state for a demo preview jumped straight to a given step.
function demoInitialState(step, prizes) {
  const prize = demoPrize(prizes);
  const base = { step: "phone", userType: null, lookupReward: null, reward: null, mobile: "", mobileVerified: false, revealed: false, timer: 0 };
  switch (step) {
    case "otp":
      return { ...base, step: "otp", userType: "new", mobile: "9876543210", timer: OTP_RESEND_SECONDS };
    case "existing":
      return { ...base, step: "otp", userType: "existing", mobile: "9876500000", lookupReward: { ...prize, status: "active" }, timer: OTP_RESEND_SECONDS };
    case "details":
      return { ...base, step: "details", userType: "new", mobile: "9876543210", mobileVerified: true };
    case "verified":
      return { ...base, step: "verified", userType: "new", mobile: "9876543210", reward: withDaysLeft({ ...prize, status: "active", fresh: true }) };
    case "won":
      return { ...base, step: "won", userType: "new", mobile: "9876543210", revealed: true, reward: withDaysLeft({ ...prize, status: "active", fresh: true }) };
    default:
      return base;
  }
}

/**
 * Scratch-card signup popup (mobile; desktop when switched on in the dashboard).
 *
 *   phone ─► otp ─┬─ new user:      name + email + OTP → account → verified → scratch → won
 *                 ├─ existing, prize: ticket "already won" → OTP → won (reveal / "reactivate")
 *                 └─ existing, none:  OTP → verified → scratch a fresh card → won
 *
 * Everything visual (badge, cover, ticket, colours, effects, copy) comes from
 * the dashboard's Scratch Card Studio via lib/scratchCardConfig.
 *
 * `layout`: "mobile" (card over a bottom sheet) or "desktop" (one horizontal
 * white frame: the card on the left, badge + the same form steps on the right;
 * frame width from config.desktop, styling from theme.desktop overrides).
 *
 * Props for the dashboard preview: `theme` (draft theme, bypasses the config
 * fetch), `demo` (fake APIs, see makeDemoApi), `demoStep` (start at a step),
 * `demoPrizes` (amounts to show), `desktop` (draft desktop settings) and
 * `onLayoutMetrics` (desktop: reports how tall the badge + form column is
 * next to the card, so the Studio can warn when settings don't fit).
 *
 * "Reactivate" is display-only: GRAND codes are shared, so the backend just
 * reports the reward as expired when the account is older than the window.
 */
export function ScratchCardAuth({
  onClose,
  onSuccess,
  theme: themeOverride,
  demo = false,
  demoStep,
  demoPrizes,
  layout = "mobile",
  desktop: desktopOverride,
  onLayoutMetrics, // dashboard preview: desktop column vs card fit, see below
  initialMobile = "", // number already typed elsewhere (login modal → signup), pre-filled
  initialVerified = false, // that number already passed its OTP there: start at name + email
}) {
  const isDesktop = layout === "desktop";
  const router = useRouter();
  const reduce = useReducedMotion();
  const completeLogin = useCompleteLogin();
  const vvBox = useVisualViewportBox();
  const baseHeight = useBaselineHeight();
  const shake = useAnimation();

  // ---------- config / theme ----------
  const [config, setConfig] = useState(getCachedScratchConfig);
  const [ready, setReady] = useState(() => demo || !!themeOverride || hasFreshScratchConfig());
  useEffect(() => {
    if (demo || themeOverride || hasFreshScratchConfig()) return;
    let shown = false;
    // Normally prefetched by AutoAuthPopup; a manual open waits at most 1.2s,
    // then shows the cached/default theme. A fetch landing after that is
    // ignored so the card never swaps under the shopper.
    const t = setTimeout(() => {
      shown = true;
      setReady(true);
    }, 1200);
    loadScratchConfig().then((cfg) => {
      if (shown) return;
      clearTimeout(t);
      setConfig(cfg);
      setReady(true);
    });
    return () => {
      shown = true;
      clearTimeout(t);
    };
  }, [demo, themeOverride]);

  const theme = useMemo(
    () => themeForLayout(themeOverride || resolveScratchTheme(config), layout),
    [themeOverride, config, layout]
  );
  const { badge, cover, ticket, backdrop, sheet, effects, scratch: scratchCfg, copy } = theme;
  const desk = useMemo(() => ({ ...DEFAULT_DESKTOP, ...(config?.desktop || {}), ...(desktopOverride || {}) }), [config, desktopOverride]);
  const windowDays = config?.rewards?.windowDays || 7;
  const prizesForDemo = demoPrizes || config?.rewards?.prizes;
  const api = useMemo(() => (demo ? makeDemoApi(prizesForDemo) : LIVE_API), [demo, prizesForDemo]);

  // ---------- flow state ----------
  const [init] = useState(() => (demo && demoStep ? demoInitialState(demoStep, prizesForDemo) : demoInitialState("phone")));
  const startMobile = cleanPhoneInput(String(initialMobile || "")).slice(-10);
  const startVerified = !demo && initialVerified && startMobile.length === 10;
  const [step, setStep] = useState(startVerified ? "details" : init.step); // phone | otp | details | verified | won
  const [userType, setUserType] = useState(startVerified ? "new" : init.userType); // new | existing
  const [lookupReward, setLookupReward] = useState(init.lookupReward);
  const [reward, setReward] = useState(init.reward);
  const [mobile, setMobile] = useState(() => init.mobile || (demo ? "" : startMobile));
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [otp, setOtpDigits] = useState(EMPTY_OTP);
  // Wrong/expired OTP is shown inline (red boxes + message above the button), not as a toast.
  const [otpError, setOtpError] = useState("");
  const setOtp = (next) => {
    setOtpDigits(next);
    setOtpError("");
  };
  const [timer, setTimer] = useState(init.timer);
  const [loading, setLoading] = useState(false);
  const [mobileVerified, setMobileVerified] = useState(startVerified || init.mobileVerified);
  const [loggedIn, setLoggedIn] = useState(false);
  const [scratching, setScratching] = useState(false);
  const [revealed, setRevealed] = useState(init.revealed);
  const [showTapReveal, setShowTapReveal] = useState(false);
  const [copied, setCopied] = useState(false);
  const [badgeRatio, setBadgeRatio] = useState(DEFAULT_BADGE_RATIO);
  // Width-led, capped by the keyboard-closed height so card + badge
  // (~1.41× card) sit clear of the sheet (~220px) on short screens; never below
  // 180 so the card stays readable. Follows resizes (baseHeight only grows, so
  // the keyboard opening never shrinks it).
  const viewportWidth = useViewportWidth();
  // Desktop: horizontal frame, card on the left and an equally wide form
  // column on the right, so the card is half the frame's inner width; it
  // shrinks to fit narrow or short windows.
  const deskInner = (w) => (w - DESK_FRAME_PAD * 2 - DESK_GAP) / 2;
  // Widths under 560 come from the earlier stacked layout (370px frame) and
  // would shrink the card below the form column, so use the default instead.
  const deskWidth = Number(desk.width) >= 560 ? Number(desk.width) : DEFAULT_DESKTOP.width;
  const cardSize = isDesktop
    ? Math.round(Math.max(240, Math.min(deskInner(deskWidth), deskInner(viewportWidth - 48), baseHeight - 80)))
    : Math.round(Math.max(180, Math.min(viewportWidth * 0.68, 290, (baseHeight - 280) / 1.41)));
  const titleCls = "text-[16px]";
  const subCls = "text-[12px]";

  const [profile, setProfile] = useState(null); // PROFILE_REQUIRED answer, for the email step
  const phoneRef = useRef(null);
  const nameRef = useRef(null);
  const otpFirstRef = useRef(null);

  // How long the card was on screen: sent once, on close/unmount or tab hide.
  const themeIdRef = useRef(theme.id);
  useEffect(() => {
    themeIdRef.current = theme.id;
  }, [theme.id]);
  useEffect(() => {
    if (demo) return;
    const start = Date.now();
    let sent = false;
    const flush = () => {
      if (sent) return;
      sent = true;
      trackScratchCardView(getSessionId(), Math.round((Date.now() - start) / 1000), { themeId: themeIdRef.current });
    };
    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, [demo]);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  useEffect(() => {
    if (!isDesktop || demo) return;
    const t = setTimeout(() => phoneRef.current?.focus({ preventScroll: true }), 400);
    return () => clearTimeout(t);
  }, [isDesktop, demo]);

  useEffect(() => {
    if (timer <= 0) return;
    const t = setTimeout(() => setTimer((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [timer]);

  useEffect(() => {
    if (step !== "otp" && step !== "details") return;
    if (demo && demoStep) return; // don't pop the keyboard in the dashboard preview
    const t = setTimeout(() => {
      (step === "details" ? nameRef : otpFirstRef).current?.focus();
    }, 350);
    return () => clearTimeout(t);
  }, [step, demo, demoStep]);

  // Fallback for people who don't scratch: offer a plain tap-to-reveal.
  const tapRevealMs = (scratchCfg.tapRevealAfterSecs ?? 6) * 1000;
  useEffect(() => {
    if (!scratching || revealed || tapRevealMs <= 0) return;
    const t = setTimeout(() => setShowTapReveal(true), tapRevealMs);
    return () => clearTimeout(t);
  }, [scratching, revealed, tapRevealMs]);

  const [highlightInput, setHighlightInput] = useState(false);
  const keyboardOpen = !!vvBox && baseHeight - vvBox.height > 120;
  const hasStoredPrize = userType === "existing" && !!lookupReward && !reward?.fresh;
  const scratchEnabled = step === "verified" && !!reward;
  const cardLocked = step === "phone" || step === "otp" || step === "email" || step === "details";

  const nudgeCard = (e) => {
    e?.preventDefault?.();
    e?.stopPropagation?.();
    const target = { phone: phoneRef, otp: otpFirstRef, details: nameRef }[step]?.current ?? null;

    // Shake the locked card to indicate it needs verification
    if (!reduce) {
      shake.start({ x: [0, -9, 9, -6, 6, -2, 0], transition: { duration: 0.45 } });
    }

    // Highlight the typing input box to guide user's attention without triggering focus fight
    setHighlightInput(true);
    setTimeout(() => setHighlightInput(false), 1200);

    // If not already typing, safely focus target without stealing or causing scroll jump
    if (target && document.activeElement !== target && !keyboardOpen) {
      try {
        target.focus({ preventScroll: true });
      } catch (_) {}
    }
  };

  const handleContinue = async () => {
    if (mobile.length !== 10) return toast.error("Please enter a valid 10-digit mobile number");
    if (!/^[6-9]/.test(mobile)) return toast.error("Please enter a valid Indian mobile number");
    setLoading(true);
    try {
      const [lookup] = await Promise.all([api.rewardLookup(mobile).catch(() => null), api.sendOtp(mobile)]);
      const type = lookup?.exists ? "existing" : "new";
      setUserType(type);
      setLookupReward(lookup?.reward || null);
      setOtp(EMPTY_OTP);
      setMobileVerified(false);
      setTimer(OTP_RESEND_SECONDS);
      setStep("otp");
    } catch (err) {
      toast.error(err.message || "Failed to send OTP");
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    try {
      await api.sendOtp(mobile);
      setOtp(EMPTY_OTP);
      setTimer(OTP_RESEND_SECONDS);
      toast.success("OTP sent");
    } catch (err) {
      toast.error(err.message || "Failed to resend OTP");
    }
  };

  const editNumber = () => {
    setStep("phone");
    setUserType(null);
    setLookupReward(null);
    setOtp(EMPTY_OTP);
    setMobileVerified(false);
    setTimeout(() => phoneRef.current?.focus(), 300);
  };

  const finishExisting = async (data) => {
    const r = withDaysLeft(data.reward || null, windowDays);
    setReward(r);
    setLoggedIn(true);
    if (!demo) trackSuccess(false, r?.value);
    if (r?.fresh) {
      setStep("verified");
    } else {
      setRevealed(true);
      setStep("won");
    }
    if (!demo) await completeLogin(data, { isSignup: false, mobile });
  };

  const handleVerify = async (override) => {
    if (loading) return;
    const code = typeof override === "string" ? override : otp.join("");
    const { firstName, lastName } = splitFullName(fullName);

    // Flow: number → OTP → (new users only) name + email.
    if (mobileVerified) {
      if (!firstName) {
        nameRef.current?.focus();
        return toast.error("Please enter your full name");
      }
      if (!EMAIL_RE.test(email.trim())) {
        return toast.error("Please enter a valid email address");
      }
    } else if (code.length !== 4) {
      return setOtpError("Enter the 4-digit OTP");
    }

    setLoading(true);
    try {
      const sessionId = demo ? "demo" : getSessionId();
      if (!mobileVerified) {
        const data = await api.verifyOtp(mobile, code, sessionId, { rewardSource: "scratch_card" });
        if (data?.status === "LOGIN" || data?.type === "success") {
          await finishExisting(data);
          return;
        }
        if (data?.status === "PROFILE_REQUIRED") {
          setProfile(data);
          setStep("email");
          return;
        }
        if (!(data?.status === "REGISTER_REQUIRED" || data?.status === "REGISTER" || data?.type === "register")) {
          throw new Error("Verification failed. Please try again.");
        }
        // OTP is good and this is a new customer: collect name + email next.
        setMobileVerified(true);
        setUserType("new");
        setStep("details");
        return;
      }

      const regData = await api.register({
        firstName,
        lastName,
        email: email.trim(),
        mobile,
        sessionId,
        rewardSource: "scratch_card",
        tags: `signup_scratch_card, signup_popup_${isDesktop ? "desktop" : "mobile"}`,
      });
      if (!(regData?.status === "REGISTER_SUCCESS" || regData?.status === "SUCCESS" || regData?.type === "success")) {
        throw new Error("Could not create your account. Please try again.");
      }
      const r = withDaysLeft(
        regData.reward || { ...FALLBACK_PRIZES[Math.floor(Math.random() * FALLBACK_PRIZES.length)], status: "active", fresh: true },
        windowDays
      );
      setReward(r);
      setLoggedIn(true);
      setStep("verified");
      if (!demo) {
        trackSuccess(true, r.value);
        await completeLogin(regData, { isSignup: true, mobile, email: email.trim(), name: fullName.trim() });
      }
    } catch (err) {
      if (mobileVerified) {
        toast.error(friendlyError(err.message));
        // Too long since the OTP: the backend wants the number verified again.
        if (/verify your mobile number/i.test(err.message || "")) editNumber();
      }
      else setOtpError(err.message || "Invalid or expired OTP");
    } finally {
      setLoading(false);
    }
  };

  const handleOtpComplete = (code) => {
    setTimeout(() => handleVerify(code), 60);
  };

  const handleScratchStart = () => {
    setScratching(true);
  };

  const handleScratchComplete = () => {
    if (revealed) return;
    setRevealed(true);
    setShowTapReveal(false);
    setTimeout(() => {
      setScratching(false);
      setStep("won");
    }, reduce ? 0 : 1200);
  };

  // The button reveals the card directly (same as "tap to reveal"); scratching
  // the card by hand still works too.
  const startScratchMode = () => {
    setScratching(true);
    handleScratchComplete();
  };

  const handleCopy = async () => {
    if (!reward?.code) return;
    await copyText(reward.code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleClose = () => {
    if (loggedIn && !demo) router.refresh();
    onClose?.();
  };

  // Track pointerdown on the overlay itself so dragging out of the card (e.g.
  // while scratching or selecting input text) doesn't accidentally dismiss it.
  const backdropPointerDownRef = useRef(false);
  const handleBackdropPointerDown = (e, selfOnly = false) => {
    if (selfOnly && e.target !== e.currentTarget) {
      backdropPointerDownRef.current = false;
      return;
    }
    e.stopPropagation();
    backdropPointerDownRef.current = true;
  };
  const handleBackdropClick = (e, selfOnly = false) => {
    if (selfOnly && e.target !== e.currentTarget) {
      backdropPointerDownRef.current = false;
      return;
    }
    const shouldClose = backdropPointerDownRef.current;
    backdropPointerDownRef.current = false;
    if (shouldClose) {
      e.stopPropagation();
      handleClose();
    }
  };

  const handleContinueShopping = () => {
    handleClose();
  };

  // Desktop: Esc closes (mobile has no hardware keyboard to speak of).
  const closeRef = useRef(handleClose);
  useEffect(() => {
    closeRef.current = handleClose;
  });
  useEffect(() => {
    if (!isDesktop) return;
    const onKey = (e) => {
      if (e.key === "Escape") closeRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isDesktop]);

  // Desktop fit report for the Studio preview: the column always matches the
  // card's height, so the badge shrinks below its set size when badge + form
  // don't fit; the Studio shows by how much. offsetHeight ignores the
  // entrance animation's scale.
  const columnRef = useRef(null);
  const metricsCb = useRef(onLayoutMetrics);
  useEffect(() => {
    metricsCb.current = onLayoutMetrics;
  });
  useEffect(() => {
    const el = columnRef.current;
    if (!isDesktop || !el || !metricsCb.current || typeof ResizeObserver === "undefined") return;
    let last = "";
    const report = () => {
      const columnHeight = el.offsetHeight;
      const formHeight = el.lastElementChild?.offsetHeight || 0;
      const box = el.querySelector("[data-badge-box]");
      const badgeWanted = Number(box?.dataset.want) || 0;
      const badgeShown = box?.offsetHeight || 0;
      const key = `${columnHeight}:${formHeight}:${cardSize}:${badgeWanted}:${badgeShown}`;
      if (key === last) return;
      last = key;
      metricsCb.current?.({
        step,
        cardSize,
        columnHeight,
        formHeight,
        badgeWanted,
        badgeShown,
        overflow: Math.max(0, formHeight - cardSize), // form alone taller than the card
      });
    };
    const ro = new ResizeObserver(report);
    ro.observe(el);
    if (el.lastElementChild) ro.observe(el.lastElementChild);
    const box = el.querySelector("[data-badge-box]");
    if (box) ro.observe(box);
    report();
    return () => ro.disconnect();
  }, [isDesktop, step, cardSize, ready]);

  const days = reward?.daysLeft ?? windowDays;
  const validityText = fillTemplate(copy.validityText, { days, s: days > 1 ? "s" : "" });

  if (typeof document === "undefined" || !ready) return null;

  const ticketMode = step === "won" ? "won" : lookupReward?.status === "expired" ? "reactivate" : "reveal";
  const ticketAmount = reward?.amount ?? lookupReward?.amount ?? 0;
  const radius = cover.radius ?? 12;
  const entrance = ENTRANCES[effects.entrance] || ENTRANCES.spring;
  // Desktop: the whole frame does the entrance; the card sits still inside it.
  const floatOn = effects.float?.enabled !== false && !isDesktop;

  // Badge overlaps the card's top edge slightly; the card gets a top margin for
  // the part that sticks out so badge + card are centred as one block.
  const showBadge = badge.mode === "text" ? !!badge.text : badge.mode === "image" ? !!badge.image : false;
  const ratio = badge.mode === "text" ? (badge.icon ? TEXT_BADGE_ICON_RATIO : TEXT_BADGE_RATIO) : badgeRatio;
  const badgeWidth = Math.round(cardSize * ((badge.widthPct ?? 70) / 100));
  const badgeHeight = showBadge ? Math.round(badgeWidth * ratio) : 0;
  const badgeOverlap = Math.round(badgeHeight * ((badge.overlapPct ?? 12) / 100));
  const badgeAbove = showBadge ? badgeHeight - badgeOverlap : 0;

  const rootVars = {
    "--sc-primary": sheet.primaryColor,
    "--sc-primary-text": sheet.primaryTextColor,
    "--sc-btn-radius": `${sheet.buttonRadius ?? 4}px`,
  };

  const badgeContent =
    badge.mode === "image" ? (
      <Image
        src={badge.image}
        alt={badge.alt || ""}
        width={Math.max(1, badgeWidth)}
        height={Math.max(1, badgeHeight)}
        unoptimized
        draggable={false}
        className="w-full h-full object-contain"
        onLoad={(e) => {
          const { naturalWidth: w, naturalHeight: h } = e.currentTarget;
          if (w && h) setBadgeRatio(h / w);
        }}
      />
    ) : (
      <TextBadge
        text={badge.text}
        subtext={badge.subtext}
        textColor={badge.textColor}
        bgColor={badge.bgColor}
        font={badge.font}
        badgeStyle={badge.style}
        icon={badge.icon}
        width={badgeWidth}
      />
    );

  const card = (
    <motion.div
      className="relative"
      style={{ width: cardSize, height: cardSize, marginTop: isDesktop ? 0 : badgeAbove, perspective: 1000 }}
      initial={reduce || isDesktop ? false : entrance.initial}
      animate={{ opacity: 1, scale: 1, y: 0, rotateY: 0 }}
      transition={entrance.transition}
    >
      <motion.div
        className="absolute inset-0"
        animate={!reduce && floatOn && cardLocked && !keyboardOpen ? { y: [0, -6, 0] } : { y: 0 }}
        transition={cardLocked && floatOn ? { duration: 3, repeat: Infinity, ease: "easeInOut" } : { duration: 0.3 }}
      >
        {!isDesktop && !reduce && !revealed && effects.glow?.enabled !== false && (
          <CardGlow color={effects.glow?.color} intensity={effects.glow?.intensity ?? 1} radius={radius} />
        )}
        {showBadge && !isDesktop && (
          <div
            className="absolute left-1/2 -translate-x-1/2 z-20 pointer-events-none select-none"
            style={{ width: badgeWidth, height: badgeHeight, top: -badgeAbove }}
          >
            {badgeContent}
          </div>
        )}
        <motion.div
          animate={shake}
          className={`absolute inset-0 ${isDesktop ? "ring-1 ring-black/10" : "shadow-[0_18px_40px_rgba(0,0,0,0.45)]"}`}
          style={{ perspective: 900, borderRadius: radius }}
        >
          {hasStoredPrize ? (
            <motion.div
              key="stored-ticket"
              className="absolute inset-0"
              initial={reduce ? false : { rotateY: 90, opacity: 0 }}
              animate={{ rotateY: 0, opacity: 1 }}
              transition={{ type: "spring", stiffness: 160, damping: 18 }}
            >
              <RewardTicket
                amount={ticketAmount}
                mode={ticketMode}
                countUp={step === "won"}
                stamp={step === "won" && reward?.status === "expired" ? "REACTIVATED" : ""}
                theme={ticket}
                copy={copy}
                radius={radius}
              />
            </motion.div>
          ) : (
            <>
              {reward && (
                <motion.div
                  className="absolute inset-0"
                  animate={revealed && !reduce ? { scale: [1, 1.07, 1] } : { scale: 1 }}
                  transition={{ duration: 0.6, delay: 0.25 }}
                >
                  <RewardTicket amount={reward.amount} mode="won" countUp={revealed} theme={ticket} copy={copy} radius={radius} />
                </motion.div>
              )}
              <ScratchSurface
                coverSrc={cover.image}
                enabled={scratchEnabled}
                revealed={revealed}
                threshold={(scratchCfg.threshold ?? 50) / 100}
                brushRadius={scratchCfg.brushSize ?? 22}
                fillColor={cover.fillColor}
                borderColor={cover.borderColor}
                borderWidth={cover.borderWidth}
                radius={radius}
                shimmer={effects.shimmer?.enabled !== false}
                sparks={effects.sparks?.enabled !== false}
                sparkColors={effects.sparks?.colors}
                haptics={effects.haptics?.enabled !== false}
                hintText={scratchCfg.hintText}
                onStart={handleScratchStart}
                onComplete={handleScratchComplete}
              />
            </>
          )}

          {/* Locked: tapping the card nudges toward the phone / OTP field */}
          {cardLocked && !hasStoredPrize && (
            <button
              type="button"
              aria-label="Verify your number to scratch the card"
              className="absolute inset-0 bg-transparent border-none cursor-pointer flex items-end justify-center pb-3"
              style={{ touchAction: "manipulation", borderRadius: radius }}
              onPointerDown={(e) => e.preventDefault()}
              onClick={nudgeCard}
            >
              {scratchCfg.lockedText && (
                <span className="flex items-center gap-1.5 px-3 py-1 whitespace-nowrap rounded-full bg-black/45 backdrop-blur-sm text-white text-[11px] tracking-[0.4px]">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <rect x="4" y="11" width="16" height="10" rx="2" />
                    <path d="M8 11V7a4 4 0 0 1 8 0v4" />
                  </svg>
                  {scratchCfg.lockedText}
                </span>
              )}
            </button>
          )}
        </motion.div>
      </motion.div>

      {revealed && !reduce && effects.confetti?.enabled !== false && (
        <Confetti colors={effects.confetti?.colors} count={effects.confetti?.count ?? 44} />
      )}

      {!isDesktop && <button
        type="button"
        onClick={handleClose}
        aria-label="Close"
        className="absolute -top-[14px] -right-[14px] w-[26px] h-[26px] rounded-full bg-[#E9E9E9] border-none flex items-center justify-center cursor-pointer z-30"
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#111" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true">
          <path d="M18 6 6 18M6 6l12 12" />
        </svg>
      </button>}
    </motion.div>
  );

  const panelMotion = {
    // Fade only — sliding panels made the sheet jump while typing
    initial: { opacity: 0 },
    animate: { opacity: 1 },
    exit: { opacity: 0 },
    transition: { duration: 0.12 },
  };

  const otpHeader = (
    <>
      <div className="flex items-center gap-1.5">
        <p className={`m-0 ${titleCls} font-semibold text-black`}>OTP Sent to +91 {mobile}</p>
        <button type="button" onClick={editNumber} aria-label="Edit mobile number" className="p-1 bg-transparent border-none cursor-pointer text-black">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M17 3a2.83 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
          </svg>
        </button>
      </div>
      <p className={`m-0 mt-0.5 mb-4 ${subCls} text-black`}>
        {userType === "existing" ? copy.otpWelcomeExisting : copy.otpWelcomeNew}
      </p>
    </>
  );

  const resendRow = (
    <p className="text-center text-[11px] text-[#333] my-3">
      {timer > 0 ? (
        <>Resend OTP in <b>00:{String(timer).padStart(2, "0")}</b></>
      ) : (
        <button type="button" onClick={handleResend} className="bg-transparent border-none underline font-semibold cursor-pointer text-[12px]" style={{ color: "var(--sc-primary)" }}>
          Resend OTP
        </button>
      )}
    </p>
  );

  const inputClass =
    "w-full h-[46px] px-3 text-[14px] border border-[#E2E2E2] bg-[#FAFAFA] rounded-[4px] outline-none focus:border-[color:var(--sc-primary)] placeholder:text-[#8a8a8a]";

  let panel = null;
  if (step === "phone") {
    panel = (
      <motion.div key="phone" {...panelMotion}>
        <p className={`m-0 ${titleCls} font-semibold text-black`}>{copy.phoneTitle}</p>
        <p className={`m-0 mt-0.5 mb-4 ${subCls} text-black`}>{copy.phoneSubtitle}</p>
        <div
          onClick={() => phoneRef.current?.focus()}
          className={`flex items-center h-[46px] px-3 border bg-[#FAFAFA] rounded-[4px] cursor-text transition-all duration-200 focus-within:border-[color:var(--sc-primary)] ${
            highlightInput ? "border-[color:var(--sc-primary)] ring-2 ring-black/10" : "border-[#E2E2E2]"
          }`}
        >
          <span className="text-[14px] pr-2.5 mr-2.5 border-r border-[#bdbdbd] select-none text-black">+91</span>
          <input
            ref={phoneRef}
            type="tel"
            inputMode="numeric"
            autoComplete="tel-national"
            maxLength={10}
            placeholder="Enter Mobile Number"
            className="flex-1 h-full bg-transparent border-none outline-none text-[14px] text-black placeholder:text-[#8a8a8a]"
            value={mobile}
            onChange={(e) => setMobile(cleanPhoneInput(e.target.value))}
            onKeyDown={(e) => e.key === "Enter" && handleContinue()}
          />
        </div>
        <p className="text-center text-[10px] text-black my-3">
          By proceeding you accept Lucira&apos;s{" "}
          <a href="/pages/terms-condition" target="_blank" className="underline text-black">Terms &amp; Conditions</a> &amp;{" "}
          <a href="/pages/privacy-policy" target="_blank" className="underline text-black">Privacy Policy</a>
        </p>
        <PrimaryButton onClick={handleContinue} disabled={loading}>
          {loading ? "Sending OTP..." : copy.continueCta}
        </PrimaryButton>
      </motion.div>
    );
  } else if (step === "otp") {
    panel = (
      <motion.div key="otp" {...panelMotion}>
        {otpHeader}
        <OtpBoxes otp={otp} setOtp={setOtp} onComplete={handleOtpComplete} firstRef={otpFirstRef} error={!!otpError} />
        {resendRow}
        {otpError && (
          <p role="alert" className="m-0 -mt-1 mb-2 text-center text-[12px] text-[#D92D20]">
            {otpError}
          </p>
        )}
        <PrimaryButton onClick={() => handleVerify()} disabled={loading}>
          {loading
            ? "Verifying..."
            : hasStoredPrize
              ? lookupReward.status === "expired" ? copy.reactivateCta : copy.revealCta
              : copy.verifyCta}
        </PrimaryButton>
      </motion.div>
    );
  } else if (step === "email") {
    panel = (
      <motion.div key="email" {...panelMotion}>
        <AddEmailStep
          profile={profile}
          mobile={mobile}
          rewardSource="scratch_card"
          onDone={finishExisting}
          titleClassName={`m-0 ${titleCls} font-semibold text-black`}
          textClassName={`m-0 mt-0.5 mb-4 ${subCls} text-black`}
          inputClassName={inputClass}
          buttonClassName="mt-4 w-full h-[46px] border-none text-[14px] font-semibold cursor-pointer disabled:opacity-60"
          buttonStyle={{ background: "var(--sc-primary)", color: "var(--sc-primary-text)", borderRadius: "var(--sc-btn-radius)" }}
        />
      </motion.div>
    );
  } else if (step === "details") {
    panel = (
      <motion.div key="details" {...panelMotion}>
        <p className={`m-0 ${titleCls} font-semibold text-black`}>{copy.detailsTitle}</p>
        <p className={`m-0 mt-0.5 mb-4 ${subCls} text-black`}>{copy.detailsSubtitle}</p>
        <div className="space-y-3 mb-4">
          <input
            ref={nameRef}
            type="text"
            autoComplete="name"
            placeholder="Enter Your Full Name"
            className={inputClass}
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
          />
          <input
            type="email"
            autoComplete="email"
            inputMode="email"
            placeholder="Enter Your Mail Id"
            className={inputClass}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleVerify()}
          />
        </div>
        <PrimaryButton onClick={() => handleVerify()} disabled={loading}>
          {loading ? "Verifying..." : copy.createAccountCta}
        </PrimaryButton>
      </motion.div>
    );
  } else if (step === "verified") {
    panel = (
      <motion.div key="verified" {...panelMotion}>
        <div className="flex items-center gap-2">
          <CheckIcon />
          <p className={`m-0 ${titleCls} font-semibold text-black`}>{copy.verifiedTitle}</p>
        </div>
        <p className={`m-0 mt-1 mb-4 ${subCls} text-black`}>
          {userType === "existing" ? copy.verifiedExistingSubtitle : copy.verifiedNewSubtitle}
        </p>
        <PrimaryButton onClick={startScratchMode}>{copy.scratchCta}</PrimaryButton>
      </motion.div>
    );
  } else if (step === "won") {
    panel = (
      <motion.div key="won" {...panelMotion}>
        {reward ? (
          <>
            <div className="flex items-center gap-2">
              <CheckIcon />
              <p className={`m-0 ${titleCls} font-semibold text-black`}>{fillTemplate(copy.wonTitle, { amount: reward.amount })}</p>
            </div>
            <p className={`m-0 mt-1 mb-4 ${subCls} text-black`}>{validityText}</p>
            <motion.div
              initial={reduce ? false : { scale: 0.96, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ delay: 0.15, type: "spring", stiffness: 300, damping: 20 }}
              className="flex items-center justify-between h-[48px] px-3 rounded-[4px] border-[1.5px] border-dashed border-[#22c55e] bg-[#EFFCF1]"
            >
              <span className="text-[15px] font-bold tracking-[1px] text-[#16a34a]">{reward.code}</span>
              <button type="button" onClick={handleCopy} aria-label={copied ? "Copied" : "Copy coupon code"} className="p-1 bg-transparent border-none cursor-pointer text-[#16a34a]">
                {copied ? (
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg>
                ) : (
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <rect x="9" y="9" width="13" height="13" rx="2" />
                    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                  </svg>
                )}
              </button>
            </motion.div>
            <p className="text-center text-[10px] text-black my-3">
              {copied ? "Code copied! " : ""}{copy.wonFootnote}
            </p>
          </>
        ) : (
          <>
            <div className="flex items-center gap-2 mb-4">
              <CheckIcon />
              <p className={`m-0 ${titleCls} font-semibold text-black`}>{copy.otpWelcomeExisting}</p>
            </div>
          </>
        )}
        <PrimaryButton onClick={handleContinueShopping}>{copy.continueShoppingCta}</PrimaryButton>
      </motion.div>
    );
  }

  const backdropOpacity = Math.max(0, Math.min(100, backdrop.opacity ?? 92)) / 100;

  const tapRevealButton = (
    <AnimatePresence>
      {showTapReveal && !revealed && scratchCfg.tapRevealText && (
        <motion.button
          type="button"
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0 }}
          onClick={handleScratchComplete}
          className="absolute bottom-6 bg-transparent border-none text-white/85 underline text-[13px] cursor-pointer"
        >
          {scratchCfg.tapRevealText}
        </motion.button>
      )}
    </AnimatePresence>
  );

  if (isDesktop) {
    // Horizontal white frame: the card on the left; on the right a column of
    // the same height with the badge on top and the form steps at the bottom
    // (the button lines up with the card's bottom edge). Close sits inside the
    // frame's top-right corner.
    const frameWidth = cardSize * 2 + DESK_FRAME_PAD * 2 + DESK_GAP;
    return createPortal(
      <motion.div
        className="fixed inset-0 z-[2000] flex overflow-y-auto py-6 pointer-events-auto"
        style={rootVars}
        role="dialog"
        aria-modal="true"
        aria-label="Scratch card rewards"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onPointerDown={(e) => handleBackdropPointerDown(e, true)}
        onClick={(e) => handleBackdropClick(e, true)}
      >
        {backdrop.image && (
          <div
            className="fixed inset-0 bg-center bg-cover"
            aria-hidden="true"
            style={{ backgroundImage: `url("${backdrop.image}")` }}
            onPointerDown={(e) => handleBackdropPointerDown(e)}
            onClick={(e) => handleBackdropClick(e)}
          />
        )}
        <div
          className="fixed inset-0"
          aria-hidden="true"
          style={{ background: backdrop.color, opacity: backdropOpacity }}
          onPointerDown={(e) => handleBackdropPointerDown(e)}
          onClick={(e) => handleBackdropClick(e)}
        />
        {!reduce && !revealed && <AmbientEffects ambient={effects.ambient} />}

        {/* m-auto centres without clipping on short windows */}
        <motion.div
          className="relative z-10 m-auto flex items-center bg-white rounded-[12px] shadow-[0_24px_60px_rgba(0,0,0,0.35)]"
          style={{ width: frameWidth, padding: DESK_FRAME_PAD, gap: DESK_GAP }}
          initial={reduce ? false : entrance.initial}
          animate={{ opacity: 1, scale: 1, y: 0, rotateY: 0 }}
          transition={entrance.transition}
        >
          <div className="relative shrink-0 select-none">{card}</div>
          {/* Column is exactly the card's height, so the button always lines up
              with the card. The badge's set width is its maximum: it renders at
              that size when it fits above the form (positioned by
              badge.deskAlign / spacing) and shrinks only when it doesn't; the
              Studio preview reports any shrink (onLayoutMetrics). */}
          <div ref={columnRef} className="relative flex flex-col" style={{ width: cardSize, height: cardSize }}>
            {showBadge && (
              <div
                className="flex-1 min-h-0 flex justify-center pointer-events-none select-none"
                style={{
                  alignItems: { top: "flex-start", bottom: "flex-end" }[badge.deskAlign] || "center",
                  paddingTop: badge.deskSpaceTop || 0,
                  paddingBottom: badge.deskSpaceBottom || 0,
                }}
              >
                <div data-badge-box data-want={badgeHeight} className="max-h-full" style={{ width: badgeWidth, height: badgeHeight }}>
                  {badgeContent}
                </div>
              </div>
            )}
            <div className="relative shrink-0 mt-auto pt-4">
              <AnimatePresence mode="wait" initial={false}>
                {panel}
              </AnimatePresence>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            aria-label="Close"
            className="absolute top-[11px] right-[11px] w-[22px] h-[22px] rounded-full bg-[#E9E9E9] hover:bg-[#dcdcdc] border-none flex items-center justify-center cursor-pointer z-30 transition-colors"
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#111" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </motion.div>
        <div className="fixed bottom-0 left-0 right-0 flex justify-center pointer-events-none [&>*]:pointer-events-auto">{tapRevealButton}</div>
      </motion.div>,
      document.body
    );
  }

  return createPortal(
    <motion.div
      className="fixed left-0 right-0 top-0 z-[2000] pointer-events-auto"
      style={{ height: "100dvh", ...rootVars }}
      role="dialog"
      aria-modal="true"
      aria-label="Scratch card rewards"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
    >
      {/* Optional festive backdrop image, tinted by the backdrop colour on top */}
      {backdrop.image && (
        <div
          className="absolute inset-0 bg-center bg-cover"
          aria-hidden="true"
          style={{ backgroundImage: `url("${backdrop.image}")` }}
          onPointerDown={(e) => handleBackdropPointerDown(e)}
          onClick={(e) => handleBackdropClick(e)}
        />
      )}
      <div
        className="absolute inset-0"
        aria-hidden="true"
        style={{ background: backdrop.color, opacity: backdropOpacity }}
        onPointerDown={(e) => handleBackdropPointerDown(e)}
        onClick={(e) => handleBackdropClick(e)}
      />

      {/* Sized from the keyboard-closed height so the card stays put */}
      <div
        className="absolute z-10 left-0 right-0 top-0 flex flex-col items-center justify-center"
        style={{ height: Math.max(cardSize + badgeAbove + 40, baseHeight - 220) }}
        onPointerDown={(e) => handleBackdropPointerDown(e, true)}
        onClick={(e) => handleBackdropClick(e, true)}
      >
        {/* Paused while typing: the keyboard covers most of it and it shouldn't distract */}
        {!reduce && !revealed && !keyboardOpen && <AmbientEffects ambient={effects.ambient} />}
        {card}
        {tapRevealButton}
      </div>

      {/* Only the sheet follows the keyboard; the card layer above never moves */}
      <div
        className="absolute left-0 right-0 z-40 flex flex-col justify-end pointer-events-none"
        style={{ top: vvBox?.top ?? 0, height: vvBox ? vvBox.height : "100%" }}
      >
        <motion.div
          className="pointer-events-auto bg-white rounded-t-[20px] px-4 pt-5 pb-[max(16px,env(safe-area-inset-bottom))] overflow-hidden"
          initial={reduce ? false : { y: "100%" }}
          animate={{ y: 0 }}
          transition={{ type: "spring", stiffness: 260, damping: 30 }}
        >
          <AnimatePresence mode="wait" initial={false}>
            {panel}
          </AnimatePresence>
        </motion.div>
      </div>
    </motion.div>,
    document.body
  );
}
