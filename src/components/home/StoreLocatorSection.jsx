"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { motion, useReducedMotion } from "framer-motion";
import Link from "next/link";
import LazyImage from "../common/LazyImage";
import {
  MapPinned,
  Phone,
  CalendarDays,
  Clock3,
  Star,
  Circle,
  ArrowUpRight,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import Responsive from "@/components/common/Responsive";
import { pushPromoClick } from "@/lib/gtm";
import OpeningSoonOverlay from "@/components/common/OpeningSoonOverlay";
import { isStoreActive, isHeadOffice } from "@/data/stores";
import { storesForSurface, formatTimings, storeStatus, designsLink } from "@/lib/storeContent";

// Homepage stores section "Book Store Ride" CTA: opens WhatsApp with this message.
const STORE_SECTION_RIDE_MESSAGE = "Hi, please book my ride to the nearest Lucira store.";
const STORE_SECTION_RIDE_URL = `https://api.whatsapp.com/send/?phone=+917304464910&text=${encodeURIComponent(STORE_SECTION_RIDE_MESSAGE)}&type=phone_number&app_absent=0`;

function ServiceCard({ item }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-md bg-white px-3 py-4 text-center">
      {item.icon ? (
        <div className="relative mb-3 h-15 w-15">
          <LazyImage src={item.icon} alt={item.title} fill className="object-contain" />
        </div>
      ) : null}
      <p className="text-sm font-semibold text-primary">{item.title}</p>
    </div>
  );
}

/**
 * "Visit Lucira Stores Near You"
 *
 * Stores, their order, and images come directly from Dashboard → Stores via `storePages`.
 * On the homepage (`surface === "homepage"`), it displays a modern carousel of experience stores
 * with direct design links and a "BOOK A STORE VISIT" action.
 * On other surfaces (like PDP), it retains the tabbed details view.
 */
export default function StoreLocatorSection({ locationId = "homepage", storePages = null, surface = "homepage" }) {
  const [activeIndex, setActiveIndex] = useState(0);
  // Homepage "Book Store Ride" CTA: the car + label slide in as soon as the
  // stores section starts entering the screen, using the Figma timing (300ms
  // delay, spring mass 1 / stiffness 45 / damping 15). A callback ref (not useInView) so
  // the observer attaches even when the section renders after first mount.
  const reduceMotion = useReducedMotion();
  const [rideCtaInView, setRideCtaInView] = useState(false);
  const rideObserverRef = useRef(null);
  const rideSectionRef = useCallback((node) => {
    rideObserverRef.current?.disconnect();
    rideObserverRef.current = null;
    if (!node || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setRideCtaInView(true);
          observer.disconnect();
        }
      },
      // Fire once the section's top is 15% up from the bottom of the viewport.
      { rootMargin: "0px 0px -15% 0px", threshold: 0 }
    );
    observer.observe(node);
    rideObserverRef.current = observer;
  }, []);
  const [isDraggingState, setIsDraggingState] = useState(false);

  // `isStoreActive` is the site-wide kill switch in src/data/stores.js;
  // the dashboard's own `published` flag is applied by `storesForSurface`.
  const stores = storesForSurface(storePages, surface).filter((s) => isStoreActive(s.handle) && !isHeadOffice(s)); // Malad (head office) not listed

  const handleStoreCtaClick = (action, storeCity) => {
    pushPromoClick({
      creative_name: `visit store section ${locationId}`,
      location_id: locationId,
      promo_id: storeCity || "all",
      promo_name: action,
    });
  };

  // Ensure each group has at least 5 stores so that 1 set is always > viewport width
  const baseStores = stores.length > 0 && stores.length < 5 ? [...stores, ...stores] : stores;

  const containerRef = useRef(null);
  const trackRef = useRef(null);
  const group1Ref = useRef(null);

  const xPosRef = useRef(0);
  const isDraggingRef = useRef(false);
  const hasDraggedRef = useRef(false);
  const isHoveredRef = useRef(false);
  const startXRef = useRef(0);
  const startYRef = useRef(0);
  const lastMoveXRef = useRef(0);
  const lastMoveTimeRef = useRef(0);
  const dragVelocityRef = useRef(0);
  const momentumRef = useRef(0);
  const isDirectionDeterminedRef = useRef(false);
  const isScrollingVerticalRef = useRef(false);

  // Unified Drag Handlers
  const onDragStart = (clientX, clientY) => {
    isDraggingRef.current = true;
    setIsDraggingState(true);
    hasDraggedRef.current = false;
    isDirectionDeterminedRef.current = false;
    isScrollingVerticalRef.current = false;
    momentumRef.current = 0;
    startXRef.current = clientX;
    startYRef.current = clientY;
    lastMoveXRef.current = clientX;
    lastMoveTimeRef.current = performance.now();
    dragVelocityRef.current = 0;
  };

  const onDragMove = (clientX, clientY, e) => {
    if (!isDraggingRef.current) return;

    const dx = clientX - startXRef.current;
    const dy = clientY - startYRef.current;

    // For touch devices, verify whether this gesture is vertical page scrolling or horizontal carousel drag
    if (!isDirectionDeterminedRef.current) {
      if (Math.abs(dx) > 6 || Math.abs(dy) > 6) {
        isDirectionDeterminedRef.current = true;
        if (Math.abs(dy) > Math.abs(dx)) {
          // Vertical page scroll: release horizontal drag immediately
          isScrollingVerticalRef.current = true;
          isDraggingRef.current = false;
          setIsDraggingState(false);
          return;
        }
      } else {
        return;
      }
    }

    if (isScrollingVerticalRef.current) return;

    if (e && e.cancelable) {
      e.preventDefault();
    }

    if (Math.abs(dx) > 5) {
      hasDraggedRef.current = true;
    }

    const stepDx = clientX - lastMoveXRef.current;
    xPosRef.current += stepDx;

    const singleWidth = group1Ref.current?.offsetWidth || 0;
    if (singleWidth > 0) {
      while (xPosRef.current <= -singleWidth) xPosRef.current += singleWidth;
      while (xPosRef.current > 0) xPosRef.current -= singleWidth;
    }

    if (trackRef.current) {
      trackRef.current.style.transform = `translate3d(${xPosRef.current}px, 0, 0)`;
    }

    const now = performance.now();
    const dt = Math.max(now - lastMoveTimeRef.current, 8);
    const v = (stepDx / dt) * 16.67;
    dragVelocityRef.current = dragVelocityRef.current * 0.3 + v * 0.7;
    lastMoveXRef.current = clientX;
    lastMoveTimeRef.current = now;
  };

  const onDragEnd = () => {
    if (!isDraggingRef.current && !isScrollingVerticalRef.current) return;
    isDraggingRef.current = false;
    setIsDraggingState(false);

    const timeSinceLast = performance.now() - lastMoveTimeRef.current;
    if (hasDraggedRef.current && timeSinceLast < 100 && Math.abs(dragVelocityRef.current) > 0.8) {
      momentumRef.current = Math.max(Math.min(dragVelocityRef.current, 28), -28);
    } else {
      momentumRef.current = 0;
    }

    if (hasDraggedRef.current) {
      setTimeout(() => {
        hasDraggedRef.current = false;
      }, 150);
    }
  };

  // Hardware-accelerated 60/120fps auto-scroll + momentum loop
  useEffect(() => {
    if (surface !== "homepage") return;

    let animId;
    let lastTime = performance.now();
    const autoSpeed = 1.8; // Brisk and lively speed (~110px/sec)

    const tick = (now) => {
      const dt = Math.min(now - lastTime, 50);
      const factor = dt / 16.67;
      lastTime = now;

      const singleWidth = group1Ref.current?.offsetWidth || 0;

      if (singleWidth > 0 && trackRef.current) {
        if (!isDraggingRef.current) {
          if (Math.abs(momentumRef.current) > 0.1) {
            xPosRef.current += momentumRef.current * factor;
            momentumRef.current *= Math.pow(0.92, factor);
          } else {
            momentumRef.current = 0;
            if (!isHoveredRef.current) {
              xPosRef.current -= autoSpeed * factor;
            }
          }

          while (xPosRef.current <= -singleWidth) {
            xPosRef.current += singleWidth;
          }
          while (xPosRef.current > 0) {
            xPosRef.current -= singleWidth;
          }

          trackRef.current.style.transform = `translate3d(${xPosRef.current}px, 0, 0)`;
        }
      }

      animId = requestAnimationFrame(tick);
    };

    animId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(animId);
  }, [surface, stores.length]);

  // Global mouse event listeners for desktop drag outside container bounds
  useEffect(() => {
    if (surface !== "homepage") return;

    const onWindowMouseMove = (e) => {
      if (isDraggingRef.current) {
        onDragMove(e.clientX, e.clientY, e);
      }
    };

    const onWindowMouseUp = () => {
      if (isDraggingRef.current) {
        onDragEnd();
      }
    };

    window.addEventListener("mousemove", onWindowMouseMove);
    window.addEventListener("mouseup", onWindowMouseUp);

    return () => {
      window.removeEventListener("mousemove", onWindowMouseMove);
      window.removeEventListener("mouseup", onWindowMouseUp);
    };
  }, [surface]);

  // Touch event listeners attached directly with { passive: false } for 1:1 mobile tracking
  useEffect(() => {
    if (surface !== "homepage") return;
    const container = containerRef.current;
    if (!container) return;

    const handleTouchStart = (e) => {
      if (e.touches.length === 1) {
        onDragStart(e.touches[0].clientX, e.touches[0].clientY);
      }
    };

    const handleTouchMove = (e) => {
      if (e.touches.length === 1 && isDraggingRef.current) {
        onDragMove(e.touches[0].clientX, e.touches[0].clientY, e);
      }
    };

    const handleTouchEnd = () => {
      onDragEnd();
    };

    container.addEventListener("touchstart", handleTouchStart, { passive: true });
    container.addEventListener("touchmove", handleTouchMove, { passive: false });
    container.addEventListener("touchend", handleTouchEnd, { passive: true });
    container.addEventListener("touchcancel", handleTouchEnd, { passive: true });

    return () => {
      container.removeEventListener("touchstart", handleTouchStart);
      container.removeEventListener("touchmove", handleTouchMove);
      container.removeEventListener("touchend", handleTouchEnd);
      container.removeEventListener("touchcancel", handleTouchEnd);
    };
  }, [surface]);

  const renderStoreCard = (store, key) => {
    const storeStatusObj = storeStatus(store);
    const storeImage = store.images?.homepage || store.images?.locator || store.images?.collection?.[0] || "";
    const storeLabel = store.experienceLabel || (store.city ? `${store.city} Store` : store.name);
    const targetHref = designsLink(store);

    return (
      <div
        key={key}
        className="flex-shrink-0 w-[82vw] sm:w-[45vw] lg:w-[31vw] xl:w-[29vw] pr-3.5 sm:pr-4 lg:pr-5 select-none"
      >
        <Link
          href={targetHref}
          draggable={false}
          onDragStart={(e) => e.preventDefault()}
          onClick={(e) => {
            if (hasDraggedRef.current) {
              e.preventDefault();
              e.stopPropagation();
              return;
            }
            handleStoreCtaClick("Store Card", store.city);
          }}
          className="group block relative w-full aspect-[16/10] select-none cursor-pointer"
        >
          {/* Masked Card Visual (Image + Gradient + Store Name) */}
          <div className="store-card-inverted-mask absolute inset-0 w-full h-full overflow-hidden bg-neutral-100">
            {/* Store Photo */}
            {storeImage ? (
              <LazyImage
                src={storeImage}
                alt={storeLabel}
                fill
                sizes="(max-width: 640px) 85vw, (max-width: 1024px) 45vw, 30vw"
                className="object-cover transition-transform duration-700 ease-out group-hover:scale-105 pointer-events-none select-none"
                draggable={false}
              />
            ) : (
              <div className="w-full h-full bg-neutral-200" />
            )}

            {/* Localized dark shadow overlay only around the h2 heading */}
            <div
              className="absolute bottom-0 left-0 w-[75%] sm:w-[65%] h-[48%] pointer-events-none"
              style={{
                background: "radial-gradient(ellipse at 0% 100%, rgba(0, 0, 0, 0.75) 0%, rgba(0, 0, 0, 0.38) 40%, rgba(0, 0, 0, 0.08) 70%, transparent 100%)",
              }}
            />

            {/* Opening Soon Overlay */}
            {storeStatusObj.openingSoon && <OpeningSoonOverlay />}

            {/* Bottom-Left: Store Name */}
            <div className="absolute bottom-4 sm:bottom-5 left-4 sm:left-[18px] z-10 pr-16 pointer-events-none select-none">
              <p className="font-figtree font-medium text-white text-[16px] leading-[100%] tracking-normal drop-shadow-[0_1px_2px_rgba(0,0,0,0.25)]">
                {storeLabel}
              </p>
            </div>
          </div>

          {/* Bottom-Right Circular Action Button synced edge-to-edge */}
          <div className="arrow-parent absolute right-[2px] bottom-[2px] z-20 pointer-events-auto">
            <div className="w-[44px] h-[44px] rounded-full border border-primary flex items-center justify-center bg-white text-primary transition-colors duration-300 group-hover:bg-primary group-hover:border-primary group-hover:text-white shadow-sm box-border cursor-pointer">
              <ArrowUpRight className="w-[18px] h-[18px] stroke-[1.8]" style={{ width: "18px", height: "18px" }} />
            </div>
          </div>
        </Link>
      </div>
    );
  };

  // HOMEPAGE: Modern visual slider view matching Figma mockup & continuous marquee
  if (surface === "homepage") {
    if (!stores.length) return null;

    return (
      <section ref={rideSectionRef} className="w-full bg-white pt-10 md:pt-16 pb-[30px] md:pb-[30px] overflow-hidden">
        {/* Section Heading inside container-main */}
        <div className="container-main">
          <div className="text-center mb-6 sm:mb-8 lg:mb-10">
            <h2 className="text-2xl lg:text-4xl font-extrabold font-abhaya mb-1 text-black">
              Lucira Jewelry Stores Near You
            </h2>
            <p className="text-black font-normal md:text-base text-sm leading-[1.4] tracking-normal align-middle">
              Visit Lucira in Mumbai, Pune and Delhi NCR
            </p>
          </div>
        </div>

        {/* Stores Marquee Carousel: Full-width edge-to-edge with smooth drag */}
        <div
          ref={containerRef}
          onMouseDown={(e) => {
            if (e.button === 0) {
              onDragStart(e.clientX, e.clientY);
            }
          }}
          onMouseEnter={() => {
            isHoveredRef.current = true;
          }}
          onMouseLeave={() => {
            if (!isDraggingRef.current) {
              isHoveredRef.current = false;
            }
          }}
          className={`w-full relative overflow-hidden select-none ${
            isDraggingState ? "cursor-grabbing" : "cursor-grab"
          }`}
          style={{ touchAction: "pan-y" }}
          aria-label="Lucira stores"
        >
          <div
            ref={trackRef}
            className="flex w-max"
            style={{ willChange: "transform" }}
          >
            {/* Group 1 */}
            <div ref={group1Ref} className="flex shrink-0">
              {baseStores.map((store, idx) => renderStoreCard(store, `g1-${store.handle || store.id}-${idx}`))}
            </div>

            {/* Group 2: an exact duplicate for seamless infinite loop */}
            <div className="flex shrink-0" aria-hidden="true">
              {baseStores.map((store, idx) => renderStoreCard(store, `g2-${store.handle || store.id}-${idx}`))}
            </div>
          </div>
        </div>

        {/* Centered CTA - opens WhatsApp with a prefilled store-ride request */}
        <div className="container-main relative z-10">
          <div className="mt-8 sm:mt-10 flex justify-center">
            <a
              href={STORE_SECTION_RIDE_URL}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => handleStoreCtaClick("Book Store Ride")}
              aria-label="Book a store ride on WhatsApp"
              className="inline-flex items-center justify-center overflow-hidden w-fit md:w-auto px-7 py-3 h-auto text-sm md:text-base font-bold uppercase rounded-sm bg-primary hover:bg-[#4A3934] text-white transition-colors cursor-pointer shadow-sm"
            >
              {/* The button shows first; the car + label then slide in from the
                  right once the section is on screen (runs once). */}
              <motion.span
                className="inline-flex items-center gap-2.5"
                initial={reduceMotion ? false : { x: "140%", opacity: 0 }}
                animate={rideCtaInView || reduceMotion ? { x: 0, opacity: 1 } : undefined}
                transition={{ type: "spring", mass: 1, stiffness: 45, damping: 15, delay: 0.3 }}
              >
              {/* Car icon (Shopify CDN SVG) used as a mask so it takes the text colour */}
              <span
                aria-hidden="true"
                className="block w-[26px] h-[10px] md:w-[30px] md:h-[11px] bg-current shrink-0"
                style={{
                  WebkitMaskImage: "url(https://cdn.shopify.com/s/files/1/0739/8516/3482/files/Car_svg_1_2.svg?v=1794999918)",
                  maskImage: "url(https://cdn.shopify.com/s/files/1/0739/8516/3482/files/Car_svg_1_2.svg?v=1794999918)",
                  WebkitMaskRepeat: "no-repeat",
                  maskRepeat: "no-repeat",
                  WebkitMaskSize: "contain",
                  maskSize: "contain",
                  WebkitMaskPosition: "center",
                  maskPosition: "center",
                }}
              />
              BOOK STORE RIDE
              </motion.span>
            </a>
          </div>
        </div>

        {/* Scoped and global styles for store section */}
        <style>{`
          .no-scrollbar::-webkit-scrollbar {
            display: none !important;
          }
          .no-scrollbar {
            -ms-overflow-style: none !important;
            scrollbar-width: none !important;
          }

          /* Inverted Radius Cutout Mask */
          .store-card-inverted-mask {
            --r: 12px;
            --s: 30px;
            --x: 12px;
            --y: 12px;

            border-radius: var(--r);
            --_m: /calc(2 * var(--r)) calc(2 * var(--r)) radial-gradient(#000 70%, #0000 72%);
            --_g: conic-gradient(from 90deg at calc(100% - var(--r)) calc(100% - var(--r)), #0000 25%, #000 0);
            --_d: (var(--s) + var(--r));
            mask:
              calc(100% - var(--_d) - var(--x)) 100% var(--_m),
              100% calc(100% - var(--_d) - var(--y)) var(--_m),
              radial-gradient(var(--s) at 100% 100%, #0000 99%, #000 calc(100% + 1px))
                calc(-1 * var(--r) - var(--x)) calc(-1 * var(--r) - var(--y)),
              var(--_g) calc(-1 * var(--_d) - var(--x)) 0,
              var(--_g) 0 calc(-1 * var(--_d) - var(--y));
            mask-repeat: no-repeat;
            -webkit-mask:
              calc(100% - var(--_d) - var(--x)) 100% var(--_m),
              100% calc(100% - var(--_d) - var(--y)) var(--_m),
              radial-gradient(var(--s) at 100% 100%, #0000 99%, #000 calc(100% + 1px))
                calc(-1 * var(--r) - var(--x)) calc(-1 * var(--r) - var(--y)),
              var(--_g) calc(-1 * var(--_d) - var(--x)) 0,
              var(--_g) 0 calc(-1 * var(--_d) - var(--y));
            -webkit-mask-repeat: no-repeat;
          }
        `}</style>
      </section>
    );
  }

  // OTHER SURFACES (e.g. PDP): Detailed tabbed view remains intact
  const activeStore = stores[Math.min(activeIndex, stores.length - 1)];
  if (!activeStore) return null;

  const status = storeStatus(activeStore);
  const isOpenTone = status.tone === "open";
  const timings = formatTimings(activeStore);
  const facilities = activeStore.facilities || [];
  const services = activeStore.services || [];
  const links = activeStore.links || {};
  const image = activeStore.images?.homepage || "";
  const designs = designsLink(activeStore);

  const mobileView = (
      <section className="w-full bg-[#FEF5F1] py-6.5 mt-10 overflow-hidden">
        <div className="container-main">
          <div className="text-center mb-2 px-1 md:px-0">
            <h2 className="text-2xl lg:text-4xl font-extrabold font-abhaya mb-1 text-black">Visit Lucira Store Near You</h2>
          </div>

          <div className="mb-8 w-full overflow-x-auto pb-3">
            <div className="flex gap-1.5 min-w-max px-1">
              {stores.map((store, index) => (
                <button
                  key={store.handle}
                  type="button"
                  onClick={() => setActiveIndex(index)}
                  className={`relative py-2.25 px-3.5 text-base text-black transition-all ${
                    activeIndex === index ? "font-semibold" : "font-normal"
                  }`}
                >
                  {store.city}
                  {activeIndex === index && <div className="absolute bottom-0 left-0 w-full h-[2px] bg-zinc-900" />}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-8">
            <div className="relative overflow-hidden rounded-2xl shadow-xl">
              <div className="relative aspect-[4/3.5] w-full">
                <LazyImage src={image} alt={activeStore.name} fill className="object-cover" />
                <div
                  className="absolute inset-0 pointer-events-none"
                  style={{ background: "linear-gradient(180deg, #000000 -25.71%, rgba(0, 0, 0, 0.751968) 3.02%, rgba(0, 0, 0, 0) 18.55%)" }}
                />
                {status.openingSoon && <OpeningSoonOverlay />}
              </div>

              <div className="absolute left-5 right-5 top-5 flex items-start justify-between">
                <h3 className="font-figtree text-xl italic font-black text-white">{activeStore.name}</h3>
                {activeStore.rating && (
                  <div className="flex items-center gap-1 bg-black/20 backdrop-blur-sm px-2 py-1 rounded-lg">
                    <Star size={12} className="fill-[#f5c518] text-[#f5c518]" />
                    <span className="text-sm font-black text-white">{activeStore.rating}</span>
                  </div>
                )}
              </div>

              <div className="absolute right-4 bottom-18">
                <div className={`inline-flex items-center gap-2 rounded-full ${isOpenTone ? "border-success bg-[#E8F5E9] text-[#28a745]" : "border-danger bg-[#f5e8e8] text-[#dc2626]"} border px-4 py-1.5 text-xs font-bold shadow-lg`}>
                  <Circle size={8} className={isOpenTone ? "fill-[#28a745]" : "fill-[#dc2626]"} />
                  {status.label}
                </div>
              </div>

              <div className="absolute bottom-4 left-4 right-4 bg-white/95 backdrop-blur-sm rounded-full px-5 py-3 flex items-center gap-3">
                <Clock3 size={18} className="text-[#5B4740]" />
                <div className="text-[11px] font-bold text-zinc-800 uppercase tracking-tighter leading-tight">
                  <span className="text-zinc-500 mr-1">Timings:</span> {timings}
                </div>
              </div>
            </div>

            {facilities.length > 0 && (
              <div>
                <h4 className="mb-3 text-base font-semibold text-black">Facilities at Store:</h4>
                <div className="flex flex-wrap gap-2.5">
                  {facilities.map((item) => (
                    <span key={item} className="inline-block rounded-full bg-[#F7EEEA] py-1.25 px-[13.5px] text-black text-sm font-normal">{item}</span>
                  ))}
                </div>
              </div>
            )}

            {services.length > 0 && (
              <div>
                <h4 className="mb-3 text-base font-semibold text-black">Services Offered at Store:</h4>
                <div className="grid grid-cols-2 gap-4">
                  {services.map((item) => (
                    <div key={item.title} className="flex flex-col items-center justify-center rounded-lg bg-white py-2.5 px-9 text-center">
                       <div className="relative mb-3 h-10 w-10">
                          <LazyImage src={item.icon} alt={item.title} fill className="object-contain" />
                       </div>
                       <p className="text-sm text-primary">{item.title}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div>
              <h4 className="mb-3 text-base font-semibold text-black">Address:</h4>
              <p className="text-base font-normal text-black">{activeStore.address}</p>
            </div>

            <div className="space-y-3">
               <div className="grid grid-cols-2 gap-3">
                 {links.map && (
                   <Button asChild variant="outline" className="h-12 rounded-sm border-primary bg-transparent text-black font-medium text-sm sm:text-base uppercase shadow-sm">
                     <a href={links.map} target="_blank" rel="noopener noreferrer" onClick={() => handleStoreCtaClick("Direct Me")}><MapPinned className="mr-2 h-4 w-4" /> DIRECT ME</a>
                   </Button>
                 )}
                 {links.call && (
                   <Button asChild variant="outline" className="h-12 rounded-sm border-primary bg-transparent text-black font-medium text-sm sm:text-base uppercase shadow-sm">
                     <a href={links.call} onClick={() => handleStoreCtaClick("Call Us")}><Phone className="mr-2 h-4 w-4" /> CALL US</a>
                   </Button>
                 )}
               </div>
               <Button asChild variant="outline" className="h-12 w-full rounded-sm border-primary bg-transparent text-black font-medium text-sm sm:text-base uppercase shadow-sm">
                 <a href={designs} onClick={() => handleStoreCtaClick("View Available Designs")}>VIEW AVAILABLE DESIGNS</a>
               </Button>
               {links.appointment && (
                 <Button asChild className="h-12 w-full rounded-sm bg-[#5A413F] text-white font-medium text-sm sm:text-base uppercase shadow-lg">
                   <a href={links.appointment} target="_blank" onClick={() => handleStoreCtaClick("Book Appointment")}><CalendarDays className="mr-2 h-4 w-4" />BOOK APPOINTMENT</a>
                 </Button>
               )}
            </div>
          </div>
        </div>
      </section>
  );

  // DESKTOP VIEW
  const desktopView = (
    <section className="w-full bg-[#FEF5F1] py-14 mt-15">
      <div className="container-main max-w-360">
        <div className="text-left mb-4">
          <h2 className="text-3xl md:text-4xl font-extrabold font-abhaya mb-4">Visit Lucira Store Near You</h2>
        </div>

        <div className="mb-6 flex flex-wrap gap-8">
          {stores.map((store, index) => (
            <button
              key={store.handle}
              type="button"
              onClick={() => setActiveIndex(index)}
              className={`relative py-2.25 px-3.5 text-base text-black transition ${
                activeIndex === index ? "font-semibold" : "font-normal"
              }`}
            >
              {store.city}
              {activeIndex === index && <span className="absolute bottom-0 left-0 h-0.5 w-full bg-black" />}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 xl:gap-6 lg:gap-4 lg:grid-cols-[minmax(0,45fr)_minmax(0,55fr)]">
          <div className="relative overflow-hidden rounded-sm">
            <div className="relative aspect-[4/4.3] w-full h-full">
              <LazyImage src={image} alt={activeStore.name} fill className="object-cover" />
              <div
                className="absolute inset-0 pointer-events-none"
                style={{ background: "linear-gradient(180deg, #000000 -25.71%, rgba(0, 0, 0, 0.751968) 3.02%, rgba(0, 0, 0, 0) 18.55%)" }}
              />
              {status.openingSoon && <OpeningSoonOverlay />}
            </div>

            <div className="absolute left-4 right-4 top-4 flex items-start justify-between gap-4">
              <h3 className="font-figtree text-2xl italic leading-none font-semibold text-white drop-shadow-md">{activeStore.name}</h3>
              {activeStore.rating && (
                <div className="mt-0.5 flex items-center gap-1 text-white">
                  <div className="flex items-center gap-0.5">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <Star key={i} size={14} className={i < Math.floor(activeStore.rating) ? "fill-[#f5c518] text-[#f5c518]" : "text-white/50"} />
                    ))}
                  </div>
                  <span className="text-sm font-medium">{activeStore.rating}</span>
                </div>
              )}
            </div>

            <div className="absolute bottom-6 left-3 right-3 flex flex-wrap items-center xl:justify-between gap-2 lg:justify-center rounded-full bg-[#f7efec] px-4 py-3 shadow-sm">
              <div className="flex items-center gap-2 xl:text-sm lg:text-xs uppercase">
                <Clock3 size={16} />
                <span className="font-medium">
                  <span className="font-semibold">Timings:</span> {timings}
                </span>
              </div>

              <div className={`inline-flex items-center gap-2 rounded-full border ${isOpenTone ? "border-success bg-success/10 text-[#28a745]" : "border-danger bg-danger/10 text-[#dc2626]"} px-3 py-1 text-base font-bold`}>
                <Circle size={8} className={isOpenTone ? "fill-[#28a745]" : "fill-[#dc2626]"} />
                {status.label}
              </div>
            </div>
          </div>

          <div className="min-w-0">
            {facilities.length > 0 && (
              <div className="mb-6">
                <h4 className="mb-3 text-base font-semibold text-black">Facilities at Store:</h4>
                <div className="flex flex-wrap gap-3">
                  {facilities.map((item) => (
                    <span key={item} className="rounded-full bg-[#F7EEEA] px-4 py-2 text-base text-black">{item}</span>
                  ))}
                </div>
              </div>
            )}

            {services.length > 0 && (
              <div className="mb-6">
                <h4 className="mb-3 text-base font-semibold text-black">Services Offered at Store:</h4>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {services.map((item) => (
                    <ServiceCard key={item.title} item={item} />
                  ))}
                </div>
              </div>
            )}

            <div className="mb-6">
              <h4 className="mb-3 text-base font-semibold text-black">Address:</h4>
              <p className="max-w-120 text-base leading-7 text-black">{activeStore.address}</p>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {links.map && (
                <Button asChild variant="outline" className="h-12 border-primary bg-transparent text-black font-medium text-sm sm:text-base uppercase shadow-sm">
                  <a href={links.map} target="_blank" rel="noopener noreferrer" onClick={() => handleStoreCtaClick("Direct Me")}><MapPinned className="mr-2 h-6 w-6" /> DIRECT ME</a>
                </Button>
              )}
              {links.call && (
                <Button asChild variant="outline" className="h-12 border-primary bg-transparent text-black font-medium text-sm sm:text-base uppercase shadow-sm">
                  <a href={links.call} onClick={() => handleStoreCtaClick("Call Us")}><Phone className="mr-2 h-6 w-6" /> CALL US</a>
                </Button>
              )}
            </div>

            <div className="mt-3">
              <Button asChild variant="outline" className="h-12 w-full border-primary bg-transparent text-black font-medium text-sm sm:text-base uppercase shadow-sm">
                <a href={designs} onClick={() => handleStoreCtaClick("View Available Designs")}>VIEW AVAILABLE DESIGNS</a>
              </Button>
            </div>

            {links.appointment && (
              <div className="mt-3">
                <Button asChild className="h-12 w-full text-white font-medium text-sm sm:text-base uppercase">
                  <a href={links.appointment} target="_blank" onClick={() => handleStoreCtaClick("Book Appointment")}><CalendarDays className="mr-2 h-6 w-6" /> BOOK APPOINTMENT</a>
                </Button>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );

  return <Responsive maxMobilePx={1023} mobile={mobileView} desktop={desktopView} />;
}
