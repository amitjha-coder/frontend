"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Marquee from "react-fast-marquee";
import Responsive from "@/components/common/Responsive";

// Homepage "Featured In".
//
// A press video sits on the left (395x222 on desktop, 343x193 full-width on
// mobile) with two rows of media logos scrolling past it in opposite
// directions. The video follows the same desktop/mobile media shape the hero
// and promotional banners use — desktopVideo / mobileVideo with optional
// posters — so swapping the asset later is a one-line change.
//
// The section sits well below the first fold, so the video must not compete
// with the hero for bandwidth: like the styled-video cards, it gets no src
// until it is about to scroll into view, is never preloaded, and pauses once
// it leaves the viewport. Only one <video> is rendered per breakpoint so the
// file is fetched once, not twice.
const MEDIA = {
  desktopVideo: "https://cdn.shopify.com/videos/c/o/v/c600c8a6f2f840068164fd2a5d4d6213.mp4",
  mobileVideo: "https://cdn.shopify.com/videos/c/o/v/c600c8a6f2f840068164fd2a5d4d6213.mp4",
  desktopPoster: "",
  mobilePoster: "",
  alt: "Lucira featured in the media",
};

const LOGOS = [
  {
    url: "https://www.bwdisrupt.com/article/lucira-founder-rupesh-jain-believes-indias-jewellery-sector-will-be-defined-by-co-existence-not-competition-556873",
    image: "https://luciraonline.myshopify.com/cdn/shop/files/bw-disrupt_250x.png?v=1763032304",
    alt: "BW Disrupt Logo"
  },
  {
    url: "https://mediabrief.com/candere-founder-rupesh-jain-launches-lab-grown-diamond-brand-lucira/",
    image: "https://luciraonline.myshopify.com/cdn/shop/files/Media_Brief_logo_250x.png?v=1763032386",
    alt: "Mediabrief Logo"
  },
  {
    url: "https://jewelbuzz.in/candere-founder-rupesh-jain-launches-lab-grown-diamond-jewelry-brand-lucira-taps-into-booming-industry-potential/",
    image: "https://luciraonline.myshopify.com/cdn/shop/files/jewelbuzz_logo_250x.png?v=1763032468",
    alt: "JewelBuzz"
  },
  {
    url: "https://www.imagesbof.in/candere-founder-rupesh-jain-launches-lab-grown-diamond-jewellery-brand-lucira/",
    image: "https://luciraonline.myshopify.com/cdn/shop/files/bof_logo_250x.png?v=1763032485",
    alt: "BOF Logo"
  },
  {
    url: "https://www.entrepreneur.com/en-in/news-and-trends/from-candere-to-lucira-jains-new-chapter-in-purposeful/490616",
    image: "https://luciraonline.myshopify.com/cdn/shop/files/enterpreneur_250x.png?v=1763032353",
    alt: "Entrepreneur"
  },
  {
    url: "https://retail.economictimes.indiatimes.com/news/apparel-fashion/jewellery/candere-founder-rupesh-jain-launches-lab-grown-diamond-jewelry-brand-lucira/120573620",
    image: "https://luciraonline.myshopify.com/cdn/shop/files/Retail.com_250x.png?v=1763032425",
    alt: "Retail.com"
  },
  {
    url: "https://inc42.com/startups/how-rupesh-jains-lucira-wants-to-redefine-luxury-with-lab-grown-diamonds/",
    image: "https://luciraonline.myshopify.com/cdn/shop/files/Inc_42_250x.png?v=1763032499",
    alt: "Inc_42"
  },
  {
    url: "https://madeinmedia.in/candere-founder-rupesh-jain-launches-lab-grown-diamond-jewellery-brand-lucira-taps-into-booming-industry-potential/",
    image: "https://luciraonline.myshopify.com/cdn/shop/files/MiM_2_250x.png?v=1763032023",
    alt: "madeinmedia"
  },
  {
    url: "https://www.indulgexpress.com/fashion/new-launches/2025/May/29/lucira-redefines-fine-jewellery-with-lab-grown-diamonds-and-sustainable-luxury",
    image: "https://luciraonline.myshopify.com/cdn/shop/files/indulge_logo_250x.png?v=1763032406",
    alt: "Indulge"
  },
  {
    url: "https://startuptalky.com/news/candere-rupesh-jain-launches-lucira-lab-grown-diamond-jewellery/",
    image: "https://luciraonline.myshopify.com/cdn/shop/files/Startup_Talky_2_250x.png?v=1763032023",
    alt: "Startup_Talky"
  }
];

// Each publication appears in exactly one row: the first half of the list
// scrolls on top, the second half below. autoFill repeats each row's own set
// to cover the width, so a logo loops within its row but never shows in both.
const HALF = Math.ceil(LOGOS.length / 2);
const ROW_ONE = LOGOS.slice(0, HALF);
const ROW_TWO = LOGOS.slice(HALF);

function LogoRow({ logos, direction, rowKey }) {
  return (
    <div className="relative w-full overflow-hidden">
      {/* Gradient overlays */}
      <div className="pointer-events-none absolute left-0 top-0 h-full w-10 md:w-20 bg-gradient-to-r from-white to-transparent z-10" />
      <div className="pointer-events-none absolute right-0 top-0 h-full w-10 md:w-20 bg-gradient-to-l from-white to-transparent z-10" />

      <Marquee
        speed={40}
        direction={direction}
        pauseOnHover={true}
        gradient={false}
        autoFill={true}
      >
        {logos.map((logo, index) => (
          <div className="px-5 md:px-8" key={`${rowKey}-${index}`}>
            <Link prefetch={false} href={logo.url} target="_blank" rel="noopener noreferrer" className="block">
              <img
                src={logo.image}
                alt={logo.alt}
                loading="lazy"
                className="max-w-[110px] h-11 md:max-w-[130px] md:h-[52px] object-contain"
              />
            </Link>
          </div>
        ))}
      </Marquee>
    </div>
  );
}

// iOS Safari only autoplays a video that is muted and inline, and it reads
// those as *attributes*. React sets `muted` as a DOM property but never writes
// the attribute, so Safari sees an unmuted video and refuses to start it.
// Writing the attributes on the element directly closes that gap.
function primeForAutoplay(node) {
  node.muted = true;
  node.defaultMuted = true;
  node.setAttribute("muted", "");
  node.setAttribute("playsinline", "");
  node.setAttribute("webkit-playsinline", "");
}

function FeaturedVideo({ desktop }) {
  // Which creative to use is decided by the parent (see Responsive below),
  // so the server-rendered poster already matches the device.
  const isDesktop = desktop;
  const videoRef = useRef(null);
  const isInViewRef = useRef(false);
  const loadedSrcRef = useRef(null);
  const [hasBeenInView, setHasBeenInView] = useState(false);
  const [isInView, setIsInView] = useState(false);

  const desktopVideoSrc = MEDIA.desktopVideo;
  const mobileVideoSrc = MEDIA.mobileVideo || desktopVideoSrc;
  const desktopPoster = MEDIA.desktopPoster || "";
  const mobilePoster = MEDIA.mobilePoster || desktopPoster || "";

  const videoSrc = isDesktop ? desktopVideoSrc : mobileVideoSrc;
  const poster = isDesktop ? desktopPoster : mobilePoster;

  // Start fetching a little before the section is actually on screen so the
  // first frame is ready by the time the shopper scrolls to it.
  useEffect(() => {
    const node = videoRef.current;
    if (!node) return;

    primeForAutoplay(node);

    const observer = new IntersectionObserver(
      ([entry]) => {
        isInViewRef.current = entry.isIntersecting;
        if (entry.isIntersecting) {
          setIsInView(true);
          setHasBeenInView(true);
        } else {
          setIsInView(false);
          node.pause();
        }
      },
      { threshold: 0.1, rootMargin: "200px 0px" }
    );

    observer.observe(node);
    return () => observer.unobserve(node);
  }, []);

  useEffect(() => {
    const node = videoRef.current;
    if (!node || !isInView || !hasBeenInView) return;

    primeForAutoplay(node);

    // The src is attached late (after the section comes into view). Safari
    // does not always pick a src change up on its own, so reload once per
    // source before asking it to play.
    if (loadedSrcRef.current !== videoSrc) {
      loadedSrcRef.current = videoSrc;
      node.load();
    }

    const playPromise = node.play();
    if (!playPromise || typeof playPromise.catch !== "function") return;

    // iOS Low Power Mode blocks every autoplay until the shopper touches the
    // page; the first touch or tap anywhere is enough to start a muted video.
    const retry = () => {
      if (isInViewRef.current) node.play().catch(() => {});
    };
    const retryOptions = { once: true, passive: true };

    playPromise.catch(() => {
      document.addEventListener("touchend", retry, retryOptions);
      document.addEventListener("click", retry, retryOptions);
    });

    return () => {
      document.removeEventListener("touchend", retry, retryOptions);
      document.removeEventListener("click", retry, retryOptions);
    };
  }, [isInView, hasBeenInView, videoSrc]);

  return (
    <div className="relative w-full md:w-[395px] md:shrink-0 overflow-hidden rounded-md bg-black/5 aspect-[343/193] md:aspect-[395/222]">
      <video
        ref={videoRef}
        // Only set src once the section has been in view so the file is not
        // downloaded on page load; keep it afterwards to avoid re-fetching.
        src={hasBeenInView ? videoSrc : null}
        poster={poster || undefined}
        aria-label={MEDIA.alt}
        autoPlay
        loop
        muted
        playsInline
        preload="none"
        disablePictureInPicture
        className="absolute inset-0 w-full h-full object-cover object-center block"
      />
    </div>
  );
}

export default function FeaturedIn({ title = "Featured In", subtitle = "Trusted by Leading Brands and Media" } = {}) {
  return (
    <section className="featured-in-section bg-white overflow-hidden py-8 md:py-12">
      <div className="text-center mb-8 md:mb-10 px-4">
        <h2 className="text-2xl lg:text-4xl font-extrabold font-abhaya mb-1 text-black">{title}</h2>
        <p className="text-black font-normal md:text-base text-sm leading-[1.4] tracking-normal align-middle">{subtitle}</p>
      </div>

      <div className="container-main">
        <div className="flex flex-col md:flex-row md:items-center gap-6 md:gap-8">
          <Responsive
            maxMobilePx={767}
            mobile={<FeaturedVideo desktop={false} />}
            desktop={<FeaturedVideo desktop />}
          />

          <div className="flex flex-col gap-4 md:gap-6 w-full min-w-0">
            <LogoRow logos={ROW_ONE} direction="left" rowKey="row-1" />
            <LogoRow logos={ROW_TWO} direction="right" rowKey="row-2" />
          </div>
        </div>
      </div>

    </section>
  );
}
