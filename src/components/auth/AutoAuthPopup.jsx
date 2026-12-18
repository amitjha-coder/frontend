"use client";

import { useState, useEffect } from "react";
import { useSelector } from "react-redux";
import { usePathname } from "next/navigation";
import { AuthDialog } from "./AuthDialog";
import { selectIsAuthenticated, selectIsAuthModalOpen } from "@/redux/features/user/userSlice";
import {
  desktopFrequencyBlocks,
  getDesktopSignupVariant,
  getSignupVariant,
  markDesktopShown,
  VARIANT_SPIN,
  VARIANT_SCRATCH,
} from "@/lib/signupExperiment";
import { hasDashboardScratchConfig, loadScratchConfig, primeScratchConfig } from "@/lib/scratchCardConfig";

/**
 * The automatic signup popup. `initialConfig` is the dashboard's signup
 * settings fetched by the server (frontend layout), so what shows never
 * depends on the browser's own request succeeding in time.
 */
export function AutoAuthPopup({ initialConfig = null }) {
  // Seed the settings before any effect reads them (runs once per mount).
  useState(() => {
    primeScratchConfig(initialConfig);
    return null;
  });
  const [open, setOpen] = useState(false);
  const [experiment, setExperiment] = useState({ variant: null, device: null });
  const isAuthenticated = useSelector(selectIsAuthenticated);
  const isAuthModalOpen = useSelector(selectIsAuthModalOpen);
  const pathname = usePathname();

  // If user becomes authenticated, mark popup as seen
  useEffect(() => {
    if (isAuthenticated) {
      sessionStorage.setItem("lucira_login_popup_seen", "true");
    }
  }, [isAuthenticated]);

  useEffect(() => {
    const cleanPath = pathname?.replace(/\/$/, "") || "";
    const isPdp = cleanPath.startsWith("/products/");
    const isMobileView = window.matchMedia("(max-width: 768px)").matches;

    // `?scratch_preview=1` (dashboard "Open on storefront"): show the popup
    // after 1s, even if it was already seen this session (desktop: also
    // ignores the frequency cap; it still needs the desktop switch on or
    // `signup_variant=scratch_card` to show the scratch card).
    let forcePreview = false;
    try {
      forcePreview = new URLSearchParams(window.location.search).get("scratch_preview") === "1";
    } catch {}

    // 10 seconds delay for PDP, 15 seconds for others (scratch card: from the dashboard)
    let showDelay = isPdp ? 10000 : 15000;

    // Exclude account pages and specific paths
    if (
      cleanPath.startsWith("/account") ||
      cleanPath === "/login" ||
      cleanPath === "/register" ||
      cleanPath === "/account/login" ||
      cleanPath === "/account/register" ||
      cleanPath === "/pages/privacy-policy" ||
      cleanPath === "/pages/terms-condition" ||
      cleanPath === "/pages/store-giveaway" ||
      cleanPath.includes("exhibition") ||
      /\/[a-z-]+-silver-rate-today$/.test(cleanPath)
    ) {
      return;
    }

    // Check if already seen in session
    const hasSeenPopup = sessionStorage.getItem("lucira_login_popup_seen") === "true";
    if (hasSeenPopup && !forcePreview) return;

    // Check if authenticated or modal already open
    if ((isAuthenticated && !forcePreview) || isAuthModalOpen) return;

    let timer = null;
    let cancelled = false;

    const schedule = (delay) => {
      if (cancelled) return;
      timer = setTimeout(() => {
        // Re-check conditions inside timeout
        if ((isAuthenticated && !forcePreview) || isAuthModalOpen) return;

        const manuallyOpened = sessionStorage.getItem("lucira_login_manually_opened") === "true";
        if (manuallyOpened && !forcePreview) return;

        // Signup popup: mobile gets 100% scratch card; desktop gets it when the
        // dashboard switch is on, else the wheel. Checkout paths render
        // CheckoutAuthForm instead, so they stay out of the test.
        const isCheckout = cleanPath.startsWith("/checkout");
        const isMobile = window.matchMedia("(max-width: 768px)").matches;
        const device = isMobile ? "mobile" : "desktop";
        const variant = isCheckout ? null : isMobile ? getSignupVariant() : getDesktopSignupVariant();
        setExperiment({ variant, device });

        setOpen(true);
        sessionStorage.setItem("lucira_login_popup_seen", "true");
        if (!isMobile && variant === VARIANT_SCRATCH) markDesktopShown();
      }, delay);
    };

    // Delays, excluded paths and (desktop) frequency come from the dashboard
    // (Scratch Card Studio → Visibility & trigger). Fetching now — long before
    // the popup shows — also means the card renders instantly with the live theme.
    const startedAt = Date.now();
    loadScratchConfig().then((cfg) => {
      // Never auto-open on built-in fallback settings: without the dashboard's
      // settings (server copy, fetch and stored copy all unavailable) wait for
      // the next page view rather than show something the dashboard didn't
      // choose. This used to show the old spin wheel on desktop.
      if (!hasDashboardScratchConfig() && !forcePreview) return;
      const trig = cfg?.trigger || {};
      const excluded = (trig.excludedPaths || []).some((p) => {
        const base = String(p || "").replace(/\/$/, "");
        return base && (cleanPath === base || cleanPath.startsWith(`${base}/`));
      });
      let secs;
      if (isMobileView) {
        if (excluded && !forcePreview) return;
        secs = isPdp ? trig.pdpDelaySeconds : trig.delaySeconds;
      } else if (getDesktopSignupVariant(cfg) === VARIANT_SCRATCH) {
        const desk = cfg?.desktop || {};
        if (!forcePreview && (excluded || desktopFrequencyBlocks(desk.frequency))) return;
        secs = isPdp ? desk.pdpDelaySeconds : desk.delaySeconds;
      } else if (!forcePreview) {
        // Desktop spin wheel: timing unchanged (15s / 10s on product pages).
        schedule(Math.max(0, showDelay - (Date.now() - startedAt)));
        return;
      }
      if (Number.isFinite(Number(secs))) showDelay = Number(secs) * 1000;
      if (forcePreview) showDelay = 1000;
      schedule(Math.max(0, showDelay - (Date.now() - startedAt)));
    });

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [pathname, isAuthenticated, isAuthModalOpen]);

  // When manually opened, we should mark it so auto-popup doesn't trigger
  // This is usually handled by the manual buttons setting 'lucira_login_manually_opened'
  // But we can also listen to the open state here if it was opened via this component

  return (
    <AuthDialog
      open={open}
      onOpenChange={(val) => {
        setOpen(val);
        if (val) {
          sessionStorage.setItem("lucira_login_popup_seen", "true");
        }
      }}
      initialStep="register"
      forceShowWheel={true}
      experimentVariant={experiment.variant || (typeof window !== "undefined" && window.innerWidth <= 768 ? VARIANT_SCRATCH : VARIANT_SPIN)}
      experimentDevice={experiment.device || (typeof window !== "undefined" && window.innerWidth <= 768 ? "mobile" : "desktop")}
    />
  );
}
