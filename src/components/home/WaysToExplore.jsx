"use client";

// Homepage "More Ways To Explore".
//
// The same three booking journeys as /pages/book-an-appointment, running the
// same cards from AppointmentCards — pincode gate, OTP, lead webhook and all.
// They used to be WhatsApp links, which handed the shopper to a chat and left
// the booking to be arranged by hand; the flows now complete on the site, and
// the leads reach the store teams verified.
//
// The layout stays the homepage's own: a carousel on mobile, a grid on desktop.
// That is the whole reason AppointmentCards takes a render prop rather than
// owning its wrapper — the behaviour is shared, the presentation is not.

import React, { useEffect, useRef } from "react";
import { Swiper, SwiperSlide } from "swiper/react";
import { Pagination } from "swiper/modules";
import { ChevronLeft, ChevronRight } from "lucide-react";
import Responsive from "@/components/common/Responsive";
import AppointmentCards from "@/components/pages/book-appointment/AppointmentCards";

import "swiper/css";
import "swiper/css/navigation";
import "swiper/css/pagination";

// The homepage's own wording, which is longer and more inviting than the
// appointment page's — that page has already been chosen, this section is still
// selling the idea.
const CARDS = {
  video: {
    title: "Virtual Shop",
    desc: "Shop live over a video call. View designs up close, compare pieces and get expert guidance.",
    cta: "Schedule Video Call",
    image: "https://cdn.shopify.com/s/files/1/0739/8516/3482/files/Homepage_Explore_VirtualTryOn.jpg",
  },
  home: {
    title: "Try At Home",
    desc: "Select your favorite pieces & try them at home before you decide, see the fit, finish in your own space.",
    cta: "Book Home Trial",
    image: "https://cdn.shopify.com/s/files/1/0739/8516/3482/files/Homepage_Explore_TryAtHome.jpg",
  },
  store: {
    title: "Visit Our Store",
    desc: "Explore and try your favorite designs in person, with expert guidance from our in-store team.",
    cta: "Book Appointment",
    image: "https://cdn.shopify.com/s/files/1/0739/8516/3482/files/Homepage_Explore_LuciraStore.jpg",
  },
};

function SectionHeader() {
  return (
    <div className="text-left lg:text-center mb-8 px-0">
      <h2 className="text-2xl lg:text-4xl font-extrabold font-abhaya mb-1 text-black">More Ways To Explore Lucira</h2>
      <p className="text-black font-normal md:text-base text-sm leading-[1.4] tracking-normal align-middle">
        Shop online, on video call or in store
      </p>
    </div>
  );
}

// Mobile slide order of the three cards.
const SLIDE_ORDER = ["video", "home", "store"];

/**
 * Mobile only: when a card opens into its form, centre it on screen (the
 * carousel normally sits left-aligned with the next card peeking in), bring it
 * into view, and stop swiping until the form is closed. Closing restores the
 * normal left-aligned carousel on the same card.
 */
function CentreOpenCard({ swiperRef, active }) {
  useEffect(() => {
    const swiper = swiperRef.current;
    if (!swiper || swiper.destroyed) return undefined;
    const index = SLIDE_ORDER.indexOf(active);
    const open = index >= 0;
    swiper.params.centeredSlides = open;
    swiper.allowTouchMove = !open;
    swiper.update();
    swiper.slideTo(open ? index : swiper.activeIndex, 300);
    if (!open) return undefined;
    const slide = swiper.slides?.[index];
    if (!slide) return undefined;
    // Centre the card vertically, or align its top just below the screen edge
    // when it is taller than the screen. Runs once the slide has settled and
    // again whenever the card changes height (each step of the form).
    const place = () => {
      const rect = slide.getBoundingClientRect();
      const gap = 16;
      const top =
        rect.height + gap * 2 <= window.innerHeight
          ? rect.top + window.scrollY - (window.innerHeight - rect.height) / 2
          : rect.top + window.scrollY - gap;
      window.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
    };
    let timer = setTimeout(place, 320);
    let lastHeight = slide.offsetHeight;
    const observer = new ResizeObserver(() => {
      if (Math.abs(slide.offsetHeight - lastHeight) < 2) return;
      lastHeight = slide.offsetHeight;
      clearTimeout(timer);
      timer = setTimeout(place, 150);
    });
    observer.observe(slide);
    return () => {
      clearTimeout(timer);
      observer.disconnect();
    };
  }, [swiperRef, active]);
  return null;
}

export default function WaysToExplore() {
  const swiperRef = useRef(null);

  return (
    <section className="w-full mt-12 bg-[#FEF5F1] py-12 min-[769px]:mt-0 min-[769px]:py-16 overflow-hidden">
      <div className="container-main mx-auto">
        <SectionHeader />

        <AppointmentCards locationId="homepage" cards={CARDS}>
          {(cards, { anyOpen, active }) =>
            <Responsive
              maxMobilePx={768}
              mobile={(
              <div className="relative group">
                <CentreOpenCard swiperRef={swiperRef} active={active} />
                <Swiper
                  modules={[Pagination]}
                  onSwiper={(swiper) => {
                    swiperRef.current = swiper;
                  }}
                  pagination={{ clickable: true, el: ".explore-pagination" }}
                  slidesPerView={1.1}
                  spaceBetween={12}
                  centeredSlides={false}
                  loop={false}
                  // No `autoHeight`: it fixes the carousel to the active card's
                  // height at swipe time, so a card that grows mid-form (store
                  // found, Change Store) was clipped by the section and hid its
                  // Continue button. Without it the slides (`h-auto`) stretch to
                  // the tallest card: collapsed cards are all the same height
                  // (CardShell fills the slide), and an open card grows the
                  // carousel with it.
                  className={`explore-swiper overflow-visible! ${anyOpen ? "explore-open" : ""}`}
                  // Swiper's own CSS gives the carousel z-index 1, which traps
                  // the open card's z-[120] below the focus scrim (z-[110]) and
                  // blurs the form. Lift the carousel above the scrim while a
                  // card is open; the dots and arrows stay under it.
                  style={anyOpen ? { zIndex: 120 } : undefined}
                >
                  {[cards.video, cards.home, cards.store].map((card, index) => (
                    <SwiperSlide key={index} className="h-auto">
                      {card}
                    </SwiperSlide>
                  ))}
                </Swiper>

                <div className="flex items-center justify-between mt-8">
                  <div className="explore-pagination flex gap-2" />
                  <div className="flex gap-3">
                    <button
                      type="button"
                      aria-label="Previous"
                      onClick={() => swiperRef.current?.slidePrev()}
                      className="w-11 h-11 rounded-full border border-zinc-200 flex items-center justify-center text-zinc-900 bg-white shadow-sm active:scale-90 transition-all"
                    >
                      <ChevronLeft size={22} />
                    </button>
                    <button
                      type="button"
                      aria-label="Next"
                      onClick={() => swiperRef.current?.slideNext()}
                      className="w-11 h-11 rounded-full border border-zinc-200 flex items-center justify-center text-zinc-900 bg-white shadow-sm active:scale-90 transition-all"
                    >
                      <ChevronRight size={22} />
                    </button>
                  </div>
                </div>
              </div>
              )}
              desktop={(
              <div className="grid grid-cols-1 md:grid-cols-3 gap-8 md:gap-6 lg:gap-8 items-start">
                {cards.video}
                {cards.home}
                {cards.store}
              </div>
              )}
            />
          }
        </AppointmentCards>
      </div>

      <style>{`
        .explore-pagination .swiper-pagination-bullet {
          width: 8px;
          height: 8px;
          background: #D1D1D1;
          opacity: 1;
          border-radius: 4px;
          transition: all 0.3s ease;
        }
        .explore-pagination .swiper-pagination-bullet-active {
          width: 24px;
          background: #000;
        }
        /* Card open: the carousel sits above the focus scrim, so soften the
           neighbouring slides the way the scrim softens the rest of the page.
           Taps on them pass through to the scrim, which closes the form. */
        .explore-swiper.explore-open .swiper-slide:not(:has([class*="z-[120]"])) {
          filter: blur(3px);
          opacity: 0.6;
          pointer-events: none;
        }
        @media (min-width: 768px) {
          .explore-pagination .swiper-pagination-bullet-active {
            width: 24px;
          }
        }
      `}</style>
    </section>
  );
}
