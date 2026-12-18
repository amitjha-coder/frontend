"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import Image from "next/image";
import { Gem, Lock, Wallet, Package } from "lucide-react";
import shopifyLoader from "@/utils/shopifyLoader";
import { HOW_IT_WORKS } from "./content";

const ICONS = { gem: Gem, lock: Lock, wallet: Wallet, package: Package };
const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

function StepThumb({ step }) {
  if (step.image) {
    return (
      <div className="relative h-16 w-16 md:h-[100px] md:w-[100px] shrink-0 overflow-hidden rounded-sm bg-zinc-200">
        <Image loader={shopifyLoader} src={step.image} alt="" fill sizes="100px" className="object-cover" />
      </div>
    );
  }
  const Icon = ICONS[step.icon] || Gem;
  return (
    <div className="flex h-16 w-16 md:h-[100px] md:w-[100px] shrink-0 items-center justify-center rounded-sm bg-white">
      <Icon size={26} strokeWidth={1.5} className="text-primary" aria-hidden="true" />
    </div>
  );
}

const px = (el, name) => parseFloat(getComputedStyle(el).getPropertyValue(name)) || 0;

/*
 * Stacking steps (Figma prototype). The card list pins under the site header while the page
 * scrolls; step 1 folds to its title bar as step 2 slides up over it, then step 2 under step 3,
 * then step 3 under step 4. Every pixel scrolled folds one pixel of card, so the content below
 * rises in step, and once the stack is folded it scrolls away as one block.
 *
 * Geometry (H = card height, g = gap, s = title-bar step, all measured):
 *   folded:   card i at i*s                       -> stack height  3s + H4
 *   unfolded: card i at sum(H_k + g, k < i)
 *   scroll length D = sum(H_k + g - s, k = 1..3); fold k runs over its own share of D.
 * Before measuring (server render, reduced motion) the cards are a plain list.
 */
export default function HowItWorksSection() {
  const steps = HOW_IT_WORKS.steps;
  const sectionRef = useRef(null);
  const wrapRef = useRef(null);
  const cardRefs = useRef([]);
  const geo = useRef(null);
  const [layout, setLayout] = useState(null); // { stackH, D } once measured

  // Measure cards and CSS vars; re-run when sizes change (fonts, images, breakpoints).
  useIsoLayoutEffect(() => {
    const section = sectionRef.current;
    if (!section) return undefined;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");

    const measure = () => {
      if (reduce.matches) {
        geo.current = null;
        setLayout(null);
        return;
      }
      const cards = cardRefs.current.filter(Boolean);
      if (cards.length !== steps.length) return;
      const s = px(section, "--stack-step");
      const g = px(section, "--stack-gap");
      const top = px(section, "--stack-top");
      const H = cards.map((c) => c.offsetHeight);
      const folds = H.slice(0, -1).map((h) => Math.max(0, h + g - s));
      const D = folds.reduce((a, b) => a + b, 0);
      const stackH = s * (steps.length - 1) + H[H.length - 1];
      geo.current = { s, g, top, H, folds, D };
      setLayout((prev) => (prev && prev.stackH === stackH && prev.D === D ? prev : { stackH, D }));
    };

    measure();
    const ro = new ResizeObserver(measure);
    cardRefs.current.forEach((c) => c && ro.observe(c));
    window.addEventListener("resize", measure);
    reduce.addEventListener?.("change", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
      reduce.removeEventListener?.("change", measure);
    };
  }, [steps.length]);

  // Scroll -> fold progress, written straight to the cards' transforms (no React re-render).
  useEffect(() => {
    if (!layout) return undefined;
    let frame = 0;
    const apply = () => {
      frame = 0;
      const g0 = geo.current;
      const wrap = wrapRef.current;
      if (!g0 || !wrap) return;
      let scrolled = Math.min(Math.max(g0.top - wrap.getBoundingClientRect().top, 0), g0.D);
      // Fold k gets its own slice of the scroll; remaining (unfolded) part of each fold:
      const remaining = g0.folds.map((f) => {
        const used = Math.min(scrolled, f);
        scrolled -= used;
        return f - used;
      });
      cardRefs.current.forEach((card, i) => {
        if (!card) return;
        const offset = remaining.slice(0, i).reduce((a, b) => a + b, 0);
        card.style.transform = `translate3d(0, ${offset}px, 0)`;
      });
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(apply);
    };
    apply();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [layout]);

  const pinned = Boolean(layout);

  return (
    <section
      ref={sectionRef}
      id="how-it-works"
      className="w-full scroll-mt-24 bg-white py-10 md:py-16 [--stack-gap:12px] [--stack-step:52px] [--stack-top:64px] md:[--stack-gap:16px] md:[--stack-step:60px] lg:[--stack-top:96px]"
    >
      <div className="container-main grid gap-6 md:gap-10 lg:grid-cols-2">
        {/* As tall as the folded stack, so heading and stack unpin together on desktop */}
        <div
          className="lg:sticky lg:top-[var(--stack-top)] lg:self-start lg:min-h-[var(--stack-h,0px)]"
          style={pinned ? { "--stack-h": `${layout.stackH}px` } : undefined}
        >
          <h2 className="text-2xl lg:text-4xl font-extrabold font-abhaya text-black mb-1">{HOW_IT_WORKS.title}</h2>
          <p className="text-sm md:text-base text-zinc-600">{HOW_IT_WORKS.subtitle}</p>
        </div>

        <div ref={wrapRef} style={pinned ? { height: layout.stackH + layout.D } : undefined}>
          <ol
            className={pinned ? "sticky top-[var(--stack-top)]" : "flex flex-col gap-[var(--stack-gap)]"}
            style={pinned ? { height: layout.stackH } : undefined}
          >
            {steps.map((step, i) => (
              <li
                key={step.title}
                ref={(el) => {
                  cardRefs.current[i] = el;
                }}
                className={pinned ? "absolute inset-x-0 will-change-transform" : "relative"}
                style={pinned ? { top: `calc(${i} * var(--stack-step))`, zIndex: i + 1 } : undefined}
              >
                <a
                  href={step.href}
                  className={`group block rounded-sm bg-[#F6F6F6] p-4 md:p-5 transition-colors hover:bg-[#EEEEEE] ${
                    i > 0 ? "shadow-[0_-8px_18px_-10px_rgba(0,0,0,0.22)]" : ""
                  }`}
                >
                  <div className="flex h-[calc(var(--stack-step)-24px)] items-center justify-between gap-3 md:h-[calc(var(--stack-step)-28px)]">
                    <h3 className="text-base md:text-xl font-medium text-black">
                      {i + 1}. {step.title}
                    </h3>
                  </div>
                  <div className="mt-3 flex items-start gap-3 md:gap-4">
                    <StepThumb step={step} />
                    <p className="text-xs md:text-base leading-snug text-zinc-700">{step.text}</p>
                  </div>
                </a>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
