"use client";

import { Swiper, SwiperSlide } from "swiper/react";
import { Navigation, Pagination, Autoplay } from "swiper/modules";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useId, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import shopifyLoader from "@/utils/shopifyLoader";
import { pushPromoClick } from "@/lib/gtm";

import "swiper/css";
import "swiper/css/navigation";
import "swiper/css/pagination";

// Desktop = Tailwind `lg` (64rem / 1024px), the same split as the `hidden lg:block` / `block lg:hidden` boxes below.
const DESKTOP_MQ = "(min-width: 64rem)";
const MOBILE_MQ = "(max-width: 63.99rem)";
// 1×1 transparent GIF: what the <picture> shows on the screen size a poster is NOT for, so it is never downloaded.
const BLANK_IMG = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

/** Poster URL at the size it is shown (Shopify CDN `width` param); the URL unchanged if it can't be resized. */
function posterAt(src, width) {
  if (!src) return "";
  try {
    return shopifyLoader({ src, width });
  } catch {
    return src;
  }
}

/** true / false once mounted (does this screen match `desktop`?), null during the server render. Follows resize/rotation. */
function useScreenMatches(desktop) {
  const [matches, setMatches] = useState(null);
  useEffect(() => {
    const mq = window.matchMedia(DESKTOP_MQ);
    const update = () => setMatches(desktop ? mq.matches : !mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, [desktop]);
  return matches;
}

/**
 * One hero video box (desktop or mobile). Speed, with the same look:
 *  - the poster paints first as a normal image, and only the poster for this screen size is downloaded
 *    (<picture> + media query); the first slide's poster is high priority (it is the page's main image);
 *  - the <video> is added only on the screen size it is for, so a phone never downloads the desktop video
 *    (both used to download: CSS-hidden autoplay videos still load); preload="metadata", not "auto";
 *  - only the first slide autoplays; other slides start when they come into view (handleSlideChange).
 */
function HeroVideo({ src, poster, desktop, first, alt }) {
  const show = useScreenMatches(desktop);
  const posterUrl = posterAt(poster, desktop ? 1920 : 1080);
  return (
    <>
      {posterUrl && (
        <picture>
          <source media={desktop ? DESKTOP_MQ : MOBILE_MQ} srcSet={posterUrl} />
          <img
            src={BLANK_IMG}
            alt={alt}
            fetchPriority={first ? "high" : "auto"}
            loading={first ? "eager" : "lazy"}
            decoding="async"
            className="absolute inset-0 w-full h-full object-cover object-top block"
            draggable={false}
          />
        </picture>
      )}
      {show && (
        <video
          src={src}
          poster={posterUrl || undefined}
          autoPlay={first}
          loop
          muted
          playsInline
          preload="metadata"
          className="absolute inset-0 w-full h-full object-cover object-top block"
        />
      )}
    </>
  );
}

export default function HeroBanner({ initialData = [], surface = "homepage", settings = {} }) {
  // SEO: the homepage has one static H1 above the slider, so slide titles there
  // are styled text, not headings. Other surfaces keep their H2.
  const SlideTitleTag = surface === "homepage" ? "p" : "h2";
  const id = useId().replace(/:/g, "");
  const paginationElClass = `pagination-${id}`;
  const bannerHeightClasses = "w-full h-auto";

  const banners = Array.isArray(initialData) ? initialData : (initialData?.banners || []);

  const videoSlideDelay = Number(
    settings?.videoSlideDelay ??
    initialData?.videoSlideDelay ??
    8
  );

  const imageSlideDelay = Number(
    settings?.imageSlideDelay ??
    initialData?.imageSlideDelay ??
    6
  );

  const getSlideDelay = (slide) => {
    if (!slide) return imageSlideDelay * 1000;
    if (slide.duration && Number(slide.duration) > 0) {
      return Number(slide.duration) * 1000;
    }
    const isVideo =
      slide.type === "video" ||
      Boolean(slide.desktopVideo && !slide.desktopImage) ||
      (typeof slide.desktopImage === "string" &&
        (slide.desktopImage.endsWith(".mp4") ||
          slide.desktopImage.endsWith(".webm") ||
          slide.desktopImage.includes("/video/")));

    return isVideo ? videoSlideDelay * 1000 : imageSlideDelay * 1000;
  };

  const handleBannerClick = (slide) => {
    pushPromoClick({
      creative_name: `${surface} banner ${slide.type === 'video' ? 'videos' : 'images'} clicked`,
      location_id: surface,
      promo_id: slide.alt || slide.name,
      promo_name: slide.name,
    });
  };

  const handleSlideChange = (swiper) => {
    if (!swiper || !swiper.slides) return;
    const activeSlide = swiper.slides[swiper.activeIndex];
    if (activeSlide) {
      const videos = activeSlide.querySelectorAll("video");
      videos.forEach((vid) => {
        if (vid.paused) {
          vid.currentTime = 0;
          vid.play().catch(() => {});
        }
      });
    }

    if (swiper.autoplay) {
      const currentBanner = banners[swiper.realIndex];
      const targetDelay = getSlideDelay(currentBanner);
      swiper.params.autoplay.delay = targetDelay;
    }
  };

  if (!banners || banners.length === 0) return null;

  const initialDelay = getSlideDelay(banners[0]);

  return (
    <div className="w-full bg-white">
      <div className={`relative w-full overflow-hidden group ${bannerHeightClasses}`}>
        <Swiper
          modules={[Navigation, Pagination, Autoplay]}
          slidesPerView={1}
          loop={banners.length > 1}
          autoplay={{
            delay: initialDelay,
            disableOnInteraction: false,
          }}
          navigation={{
            nextEl: `.hero-next-${id}`,
            prevEl: `.hero-prev-${id}`,
          }}
          pagination={{
            el: `.${paginationElClass}`,
            clickable: true,
            renderBullet: (index, className) => {
              return `<span class="${className} lucira-dot"></span>`;
            },
          }}
          onSlideChange={handleSlideChange}
          className="w-full"
        >
          {banners.map((slide, index) => {
            const isVideo =
              slide.type === "video" ||
              Boolean(slide.desktopVideo && !slide.desktopImage) ||
              (typeof slide.desktopImage === "string" &&
                (slide.desktopImage.endsWith(".mp4") ||
                  slide.desktopImage.endsWith(".webm") ||
                  slide.desktopImage.includes("/video/")));

            const desktopVideoSrc =
              slide.desktopVideo || (isVideo ? slide.desktopImage : "");
            const mobileVideoSrc =
              slide.mobileVideo ||
              (isVideo ? slide.mobileImage : "") ||
              desktopVideoSrc;

            const desktopPoster =
              slide.desktopPoster ||
              slide.desktopPosterImage ||
              slide.posterImage ||
              "";
            const mobilePoster =
              slide.mobilePoster ||
              slide.mobilePosterImage ||
              desktopPoster ||
              "";

            const hasLink = Boolean(
              slide.url &&
                typeof slide.url === "string" &&
                slide.url.trim() !== "" &&
                slide.url !== "#"
            );

            const SlideContent = (
              <div className="relative w-full overflow-hidden">
                {/* Desktop view (1920x823 aspect ratio matches all desktop banners) */}
                <div className="hidden lg:block w-full aspect-[1920/823] relative overflow-hidden bg-black/5">
                  {isVideo ? (
                    <HeroVideo
                      src={desktopVideoSrc}
                      poster={desktopPoster}
                      desktop
                      first={index === 0}
                      alt={slide.alt || slide.name || "Hero Banner"}
                    />
                  ) : (
                    <Image
                      loader={shopifyLoader}
                      src={slide.desktopImage}
                      alt={slide.alt || slide.name || "Hero Banner"}
                      width={1920}
                      height={823}
                      priority={index === 0}
                      loading={index === 0 ? "eager" : "lazy"}
                      className="w-full h-full object-cover object-center block"
                      sizes="100vw"
                      draggable={false}
                    />
                  )}
                </div>

                {/* Mobile view (1080x1350 aspect ratio matches all mobile banners) */}
                <div className="block lg:hidden w-full aspect-[1080/1350] relative overflow-hidden bg-black/5">
                  {isVideo ? (
                    <HeroVideo
                      src={mobileVideoSrc}
                      poster={mobilePoster}
                      desktop={false}
                      first={index === 0}
                      alt={slide.alt || slide.name || "Hero Banner Mobile"}
                    />
                  ) : (
                    <Image
                      loader={shopifyLoader}
                      src={slide.mobileImage || slide.desktopImage}
                      alt={slide.alt || slide.name || "Hero Banner Mobile"}
                      width={1080}
                      height={1350}
                      priority={index === 0}
                      loading={index === 0 ? "eager" : "lazy"}
                      className="w-full h-full object-cover object-center block"
                      sizes="100vw"
                      draggable={false}
                    />
                  )}
                </div>

                {/* Text Overlay in Bottom Center - ONLY for Video Banners */}
                {isVideo && (slide.title || slide.subtitle) && (
                  <div className="absolute inset-0 flex flex-col items-center justify-end pb-12 sm:pb-16 md:pb-20 pointer-events-none z-10 px-4">
                    {/* Soft gradient scrim at the bottom so text is always readable */}
                    <div className="absolute inset-x-0 bottom-0 h-44 md:h-64 bg-gradient-to-t from-black/80 via-black/40 to-transparent pointer-events-none" />

                    <div className="relative text-center text-white max-w-3xl mx-auto pointer-events-auto">
                      {slide.title && (
                        <SlideTitleTag
                          className="text-2xl sm:text-3xl lg:text-4xl font-semibold font-abhaya text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.85)] mb-0 leading-tight tracking-tight capitalize"
                          style={{
                            textTransform: "capitalize",
                            fontWeight: 600,
                            marginBottom: 0,
                          }}
                        >
                          {slide.title}
                        </SlideTitleTag>
                      )}
                      {slide.subtitle && (
                        <p className="font-figtree font-normal text-xs sm:text-sm md:text-base text-white/95 leading-[1.4] tracking-normal drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)] underline underline-offset-8 decoration-white/70 hover:decoration-white transition-all cursor-pointer inline-block">
                          {slide.subtitle}
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );

            return (
              <SwiperSlide key={slide.id || index} data-swiper-autoplay={getSlideDelay(slide)}>
                {hasLink ? (
                  <Link
                    prefetch={false}
                    href={slide.url}
                    className="block w-full cursor-pointer group"
                    onClick={() => handleBannerClick(slide)}
                  >
                    {SlideContent}
                  </Link>
                ) : (
                  <div className="block w-full">{SlideContent}</div>
                )}
              </SwiperSlide>
            );
          })}
        </Swiper>

        {/* Navigation Buttons */}
        {banners.length > 1 && (
          <>
            <button
              className={`hero-prev-${id} absolute left-4 top-1/2 -translate-y-1/2 z-20 hidden md:flex w-12 h-12 rounded-full bg-white/80 items-center justify-center shadow-md hover:bg-white transition-all duration-300 cursor-pointer`}
              aria-label="Previous banner"
            >
              <ChevronLeft size={24} className="text-black" />
            </button>

            <button
              className={`hero-next-${id} absolute right-4 top-1/2 -translate-y-1/2 z-20 hidden md:flex w-12 h-12 rounded-full bg-white/80 items-center justify-center shadow-md hover:bg-white transition-all duration-300 cursor-pointer`}
              aria-label="Next banner"
            >
              <ChevronRight size={24} className="text-black" />
            </button>
          </>
        )}

        {/* Pagination Dots */}
        {banners.length > 1 && (
          <div className="absolute bottom-4 left-0 right-0 z-20 md:bottom-8 flex justify-center pointer-events-none">
            <div
              className={`${paginationElClass} flex items-center justify-center gap-2 pointer-events-auto`}
            />
          </div>
        )}

      </div>
    </div>
  );
}
