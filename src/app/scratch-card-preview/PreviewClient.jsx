"use client";

import { useEffect, useState } from "react";
import { ScratchCardAuth } from "@/components/auth/scratch/ScratchCardAuth";
import { loadScratchConfig, resolveScratchTheme } from "@/lib/scratchCardConfig";

const MSG = "lucira-scratch-preview";
const STEPS = ["phone", "otp", "existing", "details", "verified", "won"];

/**
 * Message protocol (dashboard → iframe):
 *   { type: "lucira-scratch-preview", theme, prizes?, step?, nonce?, layout?, desktop? }
 * `theme` / `desktop` (draft desktop settings) update live; a new `step`,
 * `nonce` or `layout` ("mobile" | "desktop") restarts the flow at that step.
 * The iframe posts { type: "lucira-scratch-preview-ready" } once listening,
 * and on desktop { type: "lucira-scratch-preview-metrics", step, cardSize,
 * columnHeight, formHeight, overflow } whenever the badge + form column is
 * measured (overflow > 0: it is taller than the card, so the popup grew).
 *
 * Opened directly (no parent), it shows the saved live theme, or
 * `?theme=<id>` / `?step=<step>` / `?layout=desktop` from the URL.
 */
export default function PreviewClient() {
  const [theme, setTheme] = useState(null);
  const [prizes, setPrizes] = useState(null);
  const [step, setStep] = useState(() => {
    if (typeof window === "undefined") return "phone";
    const qs = new URLSearchParams(window.location.search).get("step");
    return qs && STEPS.includes(qs) ? qs : "phone";
  });
  const [nonce, setNonce] = useState(0);
  const [layout, setLayout] = useState(() => {
    if (typeof window === "undefined") return "mobile";
    return new URLSearchParams(window.location.search).get("layout") === "desktop" ? "desktop" : "mobile";
  });
  const [desktop, setDesktop] = useState(null);

  useEffect(() => {
    let gotMessage = false;
    const onMessage = (e) => {
      const d = e.data;
      if (!d || d.type !== MSG) return;
      gotMessage = true;
      if (d.theme) setTheme(d.theme);
      if (Array.isArray(d.prizes)) setPrizes(d.prizes);
      if (d.step && STEPS.includes(d.step)) setStep(d.step);
      if (d.nonce !== undefined) setNonce((n) => n + 1);
      if (d.layout === "desktop" || d.layout === "mobile") setLayout(d.layout);
      if (d.desktop && typeof d.desktop === "object") setDesktop(d.desktop);
    };
    window.addEventListener("message", onMessage);
    window.parent?.postMessage({ type: `${MSG}-ready` }, "*");

    // Standalone: fall back to the saved config.
    const params = new URLSearchParams(window.location.search);
    const standalone = window.parent === window;
    if (standalone) {
      loadScratchConfig().then((cfg) => {
        if (gotMessage) return; // a pushed draft always wins over the saved config
        const id = params.get("theme");
        const hit = id && cfg.themes.find((t) => t.id === id);
        setTheme(hit || resolveScratchTheme(cfg));
        setPrizes(cfg.rewards?.prizes || null);
        setDesktop(cfg.desktop || null);
      });
    }
    return () => window.removeEventListener("message", onMessage);
  }, []);

  if (!theme) {
    return <div className="fixed inset-0 flex items-center justify-center text-[13px] text-[#8a7b78]">Loading preview…</div>;
  }

  return (
    <ScratchCardAuth
      key={`${layout}-${step}-${nonce}`}
      layout={layout}
      desktop={desktop}
      demo
      demoStep={step}
      demoPrizes={prizes}
      theme={theme}
      onClose={() => setTimeout(() => setNonce((n) => n + 1), 500)}
      onLayoutMetrics={(m) => window.parent?.postMessage({ type: `${MSG}-metrics`, layout, ...m }, "*")}
    />
  );
}
