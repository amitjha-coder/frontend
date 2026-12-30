"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { ChevronUp } from "lucide-react";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

// true only in the browser after hydration; false on the server and during the
// hydration pass, so server HTML and the first client render always match.
const subscribeNoop = () => () => {};
const useIsClient = () => useSyncExternalStore(subscribeNoop, () => true, () => false);

export default function BackToTop() {
  const rawPathname = usePathname();
  // Static/ISR prerendering of the homepage can report "/index" on the server.
  const pathname = rawPathname === "/index" ? "/" : rawPathname || "";
  const isClient = useIsClient();

  // Scroll to top on pathname change
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  const [visible, setVisible] = useState(false);
  const [scrollDirection, setScrollDirection] = useState("up");

  const lastScrollY = useRef(0);

  // Allowed pages
  const allowedRoutes = [
    /^\/$/,
    /^\/collections\/[^/]+$/,
    /^\/products\/[^/]+$/,
    /^\/search$/,
  ];

  const shouldShowOnPage = allowedRoutes.some((route) =>
    route.test(pathname)
  );

  useEffect(() => {
    const handleScroll = () => {
      const currentScrollY = window.scrollY;
      
      if (currentScrollY > lastScrollY.current) {
        setScrollDirection("down");
      } else {
        setScrollDirection("up");
      }
      
      if (currentScrollY > 500) {
        setVisible(true);
      } else {
        setVisible(false);
      }

      lastScrollY.current = currentScrollY;
    };

    window.addEventListener("scroll", handleScroll, {
      passive: true,
    });

    return () =>
      window.removeEventListener("scroll", handleScroll);
  }, []);

  const scrollToTop = () => {
    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  };

  // Sits just above FloatingActionButton, centred on it: its bottom offset there,
  // plus one 50px button on phone product pages or two (110px) elsewhere, plus a gap.
  const position = pathname.startsWith("/products")
    ? "right-[35px] bottom-[84px] md:bottom-[144px] [body:has([data-bottom-bar=open])_&]:bottom-[152px] md:[body:has([data-bottom-bar=open])_&]:bottom-[212px] lg:[body:has([data-bottom-bar=open])_&]:bottom-[204px]"
    : pathname.startsWith("/collections")
      ? "right-[25px] md:right-[35px] bottom-[200px] md:bottom-[160px]"
      : "right-[35px] bottom-[160px]";

  // The button only appears after scrolling 500px, so rendering it client-side
  // only has no visible effect and avoids a hydration mismatch (React #418).
  if (!isClient || !shouldShowOnPage) return null;

  return (
    <button
      onClick={scrollToTop}
      aria-label="Back to top"
      className={cn(
        "group fixed z-40",
        position,
        "size-[40px] rounded-full",
        "bg-white text-primary border border-[#5A413F]/15",
        "shadow-[0_2px_10px_rgba(90,65,63,0.14)]",
        "hover:bg-primary hover:text-white",
        // The open support menu expands through this spot.
        "[body:has([data-fab-open=true])_&]:opacity-0 [body:has([data-fab-open=true])_&]:pointer-events-none",
        "flex items-center justify-center",
        "transition-all duration-300 ease-out",
        "active:scale-95",
        visible && scrollDirection === "up"
          ? "translate-y-0 opacity-100"
          : "translate-y-5 opacity-0 pointer-events-none"
      )}
    >
      <ChevronUp
        size={18}
        className="transition-transform duration-300 group-hover:-translate-y-0.5"
      />
    </button>
  );
}
