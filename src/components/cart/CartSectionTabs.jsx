"use client";

import { useEffect, useState } from "react";

// Mobile cart: Items · Coupons & Offers · Price Details. Sticks under the
// mobile checkout header (h-16, sticky top-0); a tap scrolls to the section,
// and the underline follows the section being read while scrolling.
const HEADER_HEIGHT = 64; // CheckoutHeader mobile bar (h-16)
const TABS_HEIGHT = 48;
const OFFSET = HEADER_HEIGHT + TABS_HEIGHT + 8;

export default function CartSectionTabs({ sections }) {
  const [active, setActive] = useState(sections[0]?.key || "");

  useEffect(() => {
    const onScroll = () => {
      let current = sections[0]?.key || "";
      for (const section of sections) {
        const el = section.ref?.current;
        if (el && el.getBoundingClientRect().top - OFFSET <= 1) current = section.key;
      }
      // At the very bottom the last section may never reach the top: select it.
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2) {
        current = sections[sections.length - 1]?.key || current;
      }
      setActive(current);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [sections]);

  const scrollTo = (section) => {
    const el = section.ref?.current;
    if (!el) return;
    setActive(section.key);
    const top = el.getBoundingClientRect().top + window.scrollY - OFFSET;
    window.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
  };

  return (
    <div
      className="lg:hidden sticky z-[90] bg-white border-b border-zinc-100 shadow-[0_2px_6px_rgba(0,0,0,0.04)]"
      style={{ top: HEADER_HEIGHT, height: TABS_HEIGHT }}
    >
      <div className="flex h-full items-stretch justify-around px-2" role="tablist">
        {sections.map((section) => {
          const isActive = active === section.key;
          return (
            <button
              key={section.key}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => scrollTo(section)}
              className={`relative flex-1 font-figtree text-[14px] transition-colors cursor-pointer ${
                isActive ? "font-semibold text-black" : "font-normal text-zinc-500"
              }`}
            >
              {section.label}
              {isActive && <span className="absolute bottom-0 left-1/2 h-[3px] w-8 -translate-x-1/2 rounded-full bg-[#5A413F]" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}
