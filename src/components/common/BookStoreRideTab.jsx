"use client";

import { usePathname } from "next/navigation";
import { pushPromoClick } from "@/lib/gtm";

// WhatsApp prefilled message for the "Book Store Ride" side tab.
const BOOK_STORE_RIDE_MESSAGE = "Hi, can you book a free ride to the nearest store?";
export const BOOK_STORE_RIDE_URL = `https://api.whatsapp.com/send/?phone=+917304029488&text=${encodeURIComponent(BOOK_STORE_RIDE_MESSAGE)}&type=phone_number&app_absent=0`;

const CAR_ICON_URL =
  "https://cdn.shopify.com/s/files/1/0739/8516/3482/files/Car_svg_1_2.svg?v=1794999918";

/**
 * Vertical "Book Store Ride" tab fixed to the right edge of the viewport.
 * Mounted next to FloatingActionButton in the (frontend) and schemes layouts,
 * so it shows wherever the FAB does; the checkout flow has its own layout and
 * never renders it. Hidden on the same routes the FAB hides itself on.
 *
 * Sits where it used to on the homepage hero: just below the full header
 * (header bottom + 12px mobile / 20px desktop / 24px 2xl). It may overlap page
 * content (e.g. the PLP filter bar), which is accepted. z-40 matches the FAB:
 * under the header (z-100), sheets, modals and the signup popup.
 */
export default function BookStoreRideTab() {
  const pathname = usePathname() || "";

  if (pathname.includes("store-giveaway") || pathname.includes("exhibition")) return null;

  const handleClick = () => {
    pushPromoClick({
      creative_name: "Book Store Ride",
      location_id: pathname,
      promo_id: "book_store_ride",
      promo_name: "Book Store Ride",
    });
  };

  return (
    <a
      href={BOOK_STORE_RIDE_URL}
      target="_blank"
      rel="noopener noreferrer"
      onClick={handleClick}
      aria-label="Book a store ride on WhatsApp"
      // Base on Figma (37.63 x 142.44, #FFEFE9, left radius 4px like the rest of the site). Height
      // comes from equal top/bottom padding so the icon and text sit evenly
      // inside the pill at every size.
      className="fixed right-0 top-[165px] md:top-[161px] 2xl:top-[185px] z-40 flex flex-col items-center gap-[10px] md:gap-[12px] w-[32px] md:w-[36px] 2xl:w-[40px] py-[14px] md:py-[16px] 2xl:py-[18px] rounded-l-[4px] bg-[#FFEFE9] shadow-[-2px_2px_12px_rgba(90,65,63,0.12)] transition-colors duration-300 hover:bg-[#FBE2D9] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
    >
      {/* The CDN SVG is drawn in white, so it is used as a mask and filled
          with the brand cocoa (#5A413F) to match the text. */}
      <span
        aria-hidden="true"
        className="block shrink-0 w-[23px] h-[9px] md:w-[26px] md:h-[10px] 2xl:w-[29px] 2xl:h-[11px] bg-primary"
        style={{
          WebkitMaskImage: `url(${CAR_ICON_URL})`,
          maskImage: `url(${CAR_ICON_URL})`,
          WebkitMaskRepeat: "no-repeat",
          maskRepeat: "no-repeat",
          WebkitMaskSize: "contain",
          maskSize: "contain",
          WebkitMaskPosition: "center",
          maskPosition: "center",
        }}
      />
      {/* Figtree SemiBold, uppercase, cocoa #5A413F. Lightly spaced so the vertical capitals stay readable. */}
      <span className="font-figtree text-[11px] md:text-[12px] 2xl:text-[13px] font-semibold uppercase tracking-[0.02em] text-primary [writing-mode:vertical-rl] rotate-180 whitespace-nowrap leading-none">
        Book Store Ride
      </span>
    </a>
  );
}
