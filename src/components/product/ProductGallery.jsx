"use client";

import React, { useMemo, useState, useEffect, useRef } from "react";
import Image from "next/image";
import LazyImage from "../common/LazyImage";
import { Play, Pause, Volume2, Copy, X, ChevronLeft, ChevronRight, Maximize2, Share2, ZoomIn, ZoomOut, Eye, BookCopy, Info } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import ProductGallerySkeleton from "./ProductGallerySkeleton";
import { Swiper, SwiperSlide } from "swiper/react";
import { FreeMode, Navigation, Thumbs } from "swiper/modules";

// Import Swiper styles
import "swiper/css";
import "swiper/css/free-mode";
import "swiper/css/navigation";
import "swiper/css/thumbs";

import TryOnButton from "../common/TryOnButton";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { pushPromoClick } from "@/lib/gtm";
import { sortGalleryMedia, HERO_IMAGE_SIZES } from "@/lib/galleryMedia";

function ProductAudioButton({ src, className = "", productTitle = "", sku = "" }) {
  const audioRef = useRef(null);
  const [isPlaying, setIsPlaying] = useState(false);

  useEffect(() => {
    if (!src) return;
    const audio = new Audio(src);
    audio.preload = "none";
    audioRef.current = audio;
    const onEnded = () => setIsPlaying(false);
    const onPause = () => setIsPlaying(false);
    const onPlay = () => setIsPlaying(true);
    audio.addEventListener("ended", onEnded);
    audio.addEventListener("pause", onPause);
    audio.addEventListener("play", onPlay);
    return () => {
      audio.pause();
      audio.removeEventListener("ended", onEnded);
      audio.removeEventListener("pause", onPause);
      audio.removeEventListener("play", onPlay);
      audioRef.current = null;
    };
  }, [src]);

  const toggle = (e) => {
    e.preventDefault();
    e.stopPropagation();
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      pushPromoClick({
        creative_name: "Product Audio",
        promo_id: sku || productTitle,
        promo_name: productTitle,
        promo_position: "Above Media Gallery",
        location_id: "pdp",
      });
      audio.play().catch(() => setIsPlaying(false));
    } else {
      audio.pause();
    }
  };

  if (!src) return null;

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={isPlaying ? "Pause product audio" : "Play product audio"}
      aria-pressed={isPlaying}
      className={className}
    >
      <span className="w-[24px] h-[24px] shrink-0 flex items-center justify-center pointer-events-none">
        <Pause size={16} strokeWidth={1.8} className={isPlaying ? "" : "hidden"} />
        <Volume2 size={16} strokeWidth={1.8} className={isPlaying ? "hidden" : ""} />
      </span>
    </button>
  );
}

export default function ProductGallery({ media = [], title = "", activeColor = "", onViewSimilar, hasSimilar = false, product, activeVariant }) {
  const isDesktop = useMediaQuery("(min-width: 1024px)");
  const [mounted, setMounted] = useState(false);

  // One-time "peek": shortly after the Similar Items pill appears, it unfurls
  // its label and folds back, so shoppers learn the icon is a button. Reuses
  // the CSS .is-open state (same easing as hover). Gated on `mounted` and
  // `hasSimilar` because the gallery mounts as a skeleton first and the pill
  // only renders once similar products are known; keyed on the product so it
  // re-runs on SPA navigation from one PDP to another.
  const [peekSimilar, setPeekSimilar] = useState(false);
  useEffect(() => {
    if (!mounted || !hasSimilar) return undefined;
    const open = setTimeout(() => setPeekSimilar(true), 900);
    const close = setTimeout(() => setPeekSimilar(false), 900 + 2200);
    return () => {
      clearTimeout(open);
      clearTimeout(close);
      setPeekSimilar(false);
    };
  }, [product?.id, mounted, hasSimilar]);
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [zoomLevel, setZoomLevel] = useState(1);
  const [thumbsSwiper, setThumbsSwiper] = useState(null);
  const [mainSwiper, setMainSwiper] = useState(null);
  const galleryRef = React.useRef(null);
  const currentIndexRef = useRef(0);
  const isSharingRef = useRef(false);
  const [stickyTop, setStickyTop] = useState("5rem");
  
  const isVariantInStock = useMemo(() => {
    if (activeVariant) {
      return (
        activeVariant.inStock === true ||
        activeVariant.inStock === "true" ||
        (activeVariant.inventoryQuantity !== undefined && Number(activeVariant.inventoryQuantity) > 0)
      );
    }
    if (product?.variants && product.variants.length > 0) {
      return product.variants.some(
        (v) => v.inStock === true || v.inStock === "true" || (v.inventoryQuantity !== undefined && Number(v.inventoryQuantity) > 0)
      );
    }
    return Boolean(product?.inStock);
  }, [activeVariant, product?.variants, product?.inStock]);

  const normalizedTags = useMemo(() => {
    if (!product?.tags) return [];
    if (Array.isArray(product.tags)) return product.tags.map((t) => String(t).trim().toLowerCase());
    if (typeof product.tags === "string") return product.tags.split(",").map((t) => t.trim().toLowerCase());
    return [];
  }, [product?.tags]);

  const displayLabels = useMemo(() => {
    const labels = [];
    if (product?.label) labels.push(product.label);
    const bestsellerMeta = String(product?.productMetafields?.bestsellers || "").toLowerCase();

    const hasFastShipping = normalizedTags.some((t) => t.includes("fast shipping") || t.includes("fastshipping"));

    // Priority order: Fast Shipping (only when in stock) > Best Seller > New Arrival > Trending
    if (hasFastShipping && isVariantInStock) labels.push("Faster Delivery");
    if (normalizedTags.some((t) => t.includes("best seller") || t.includes("bestseller")) || bestsellerMeta === "bestseller") labels.push("Best Seller");
    if (normalizedTags.some((t) => t.includes("new arrival") || t === "new" || t.includes("newarrival"))) labels.push("New Arrival");
    if (normalizedTags.some((t) => t.includes("trending"))) labels.push("Trending");

    return [...new Set(labels)].slice(0, 2);
  }, [product?.label, normalizedTags, product?.productMetafields?.bestsellers, isVariantInStock]);

  const isOnlyPendant = useMemo(() => {
    return normalizedTags.some((s) => s === "only pendant" || s === "only-pendant" || s === "pendant only");
  }, [normalizedTags]);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    setCurrentIndex(0);
    if (mainSwiper && !mainSwiper.destroyed) {
      mainSwiper.slideTo(0, 0);
    }
    if (thumbsSwiper && !thumbsSwiper.destroyed) {
      thumbsSwiper.slideTo(0);
    }
  }, [activeVariant?.id, activeVariant?.shopifyId, activeColor, mainSwiper, thumbsSwiper]);

  const sortedMedia = useMemo(
    () => sortGalleryMedia(media, activeColor, activeVariant),
    [media, activeColor, activeVariant]
  );

  useEffect(() => {
    if (!galleryRef.current || !isDesktop) return;
    const updateSticky = () => {
      if (galleryRef.current) {
        const height = galleryRef.current.offsetHeight;
        const vh = window.innerHeight;
        if (height > vh) {
          setStickyTop(`${vh - height - 32}px`);
        } else {
          setStickyTop("5rem");
        }
      }
    };
    const observer = new ResizeObserver(() => updateSticky());
    observer.observe(galleryRef.current);
    updateSticky();
    return () => observer.disconnect();
  }, [isDesktop, sortedMedia]);

  // Lock the background while the lightbox is open. Keyed on isLightboxOpen
  // alone: including currentIndex here would tear this down and re-run it on
  // every lightbox navigation, and that unlock/relock round-trip makes iOS
  // Safari restore the background scroll position mid-session.
  useEffect(() => {
    if (!isLightboxOpen) return;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = 'unset';
    };
  }, [isLightboxOpen]);

  // Keep mainSwiper and thumbsSwiper in sync with currentIndex (e.g. after lightbox navigation)
  useEffect(() => {
    currentIndexRef.current = currentIndex;
    if (mainSwiper && !mainSwiper.destroyed && mainSwiper.activeIndex !== currentIndex) {
      mainSwiper.slideTo(currentIndex, isLightboxOpen ? 0 : 300);
    }
    if (thumbsSwiper && !thumbsSwiper.destroyed) {
      thumbsSwiper.slideTo(currentIndex);
    }
  }, [currentIndex, isLightboxOpen, mainSwiper, thumbsSwiper]);

  // On close, re-measure the inline swipers: they were behind the overlay, so
  // their slide widths can be stale. Reads the index from a ref so that closing
  // is the only thing that triggers this, not each navigation.
  useEffect(() => {
    if (isLightboxOpen) return;
    const idx = currentIndexRef.current;
    if (mainSwiper && !mainSwiper.destroyed) {
      if (mainSwiper.activeIndex !== idx) {
        mainSwiper.slideTo(idx, 0);
      }
      mainSwiper.update();
    }
    if (thumbsSwiper && !thumbsSwiper.destroyed) {
      thumbsSwiper.slideTo(idx);
      thumbsSwiper.update();
    }
  }, [isLightboxOpen, mainSwiper, thumbsSwiper]);

  useEffect(() => {
    if (sortedMedia.length > 0) {
      console.log(`[Gallery Debug] Active Color: ${activeColor}`);
      console.log(`[Gallery Debug] Sorted Media Alt Texts:`, sortedMedia.map(m => m.alt || "NO ALT"));
    }
  }, [sortedMedia, activeColor]);

  const openLightbox = (index) => {
    setCurrentIndex(index);
    setIsLightboxOpen(true);
  };

  const closeLightbox = () => {
    setIsLightboxOpen(false);
    if (mainSwiper && !mainSwiper.destroyed) {
      mainSwiper.slideTo(currentIndex, 0);
      mainSwiper.update();
    }
    if (thumbsSwiper && !thumbsSwiper.destroyed) {
      thumbsSwiper.slideTo(currentIndex);
      thumbsSwiper.update();
    }
  };

  const nextSlide = () => {
    const nextIdx = (currentIndex + 1) % sortedMedia.length;
    setCurrentIndex(nextIdx);
    setZoomLevel(1);
    if (mainSwiper && !mainSwiper.destroyed) {
      mainSwiper.slideTo(nextIdx, 0);
    }
    if (thumbsSwiper && !thumbsSwiper.destroyed) {
      thumbsSwiper.slideTo(nextIdx);
    }
  };

  const prevSlide = () => {
    const prevIdx = (currentIndex - 1 + sortedMedia.length) % sortedMedia.length;
    setCurrentIndex(prevIdx);
    setZoomLevel(1);
    if (mainSwiper && !mainSwiper.destroyed) {
      mainSwiper.slideTo(prevIdx, 0);
    }
    if (thumbsSwiper && !thumbsSwiper.destroyed) {
      thumbsSwiper.slideTo(prevIdx);
    }
  };

  const initialPinchDistance = useRef(null);
  const lastPinchTime = useRef(0);

  const handleWheel = (e) => {
    setZoomLevel((prev) => {
      const newZoom = prev - e.deltaY * 0.005;
      return Math.min(Math.max(1, newZoom), 4);
    });
  };

  const handleTouchStart = (e) => {
    if (e.touches.length === 2) {
      lastPinchTime.current = Date.now();
      const touch1 = e.touches[0];
      const touch2 = e.touches[1];
      initialPinchDistance.current = Math.hypot(
        touch1.clientX - touch2.clientX,
        touch1.clientY - touch2.clientY
      );
    }
  };

  const handleTouchMove = (e) => {
    if (e.touches.length === 2 && initialPinchDistance.current !== null) {
      lastPinchTime.current = Date.now();
      const touch1 = e.touches[0];
      const touch2 = e.touches[1];
      const currentDistance = Math.hypot(
        touch1.clientX - touch2.clientX,
        touch1.clientY - touch2.clientY
      );
      
      const delta = currentDistance - initialPinchDistance.current;
      setZoomLevel((prev) => {
        const newZoom = prev + delta * 0.015;
        return Math.min(Math.max(1, newZoom), 4);
      });
      initialPinchDistance.current = currentDistance;
    }
  };

  const handleTouchEnd = (e) => {
    if (e.touches.length < 2) {
      initialPinchDistance.current = null;
    }
  };

  const toggleZoom = () => {
    setZoomLevel((prev) => (prev <= 1.5 ? 2 : 1));
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(err => {
        console.error(`Error attempting to enable full-screen mode: ${err.message}`);
      });
    } else {
      document.exitFullscreen();
    }
  };

  const handleShare = async () => {
    // navigator.share() throws InvalidStateError when called while an earlier
    // sheet is still open, so swallow repeat taps until that one settles.
    if (isSharingRef.current) return;

    const shareData = {
      title: title,
      text: `Check out this ${title}`,
      url: window.location.href,
    };
    try {
      if (navigator.share) {
        isSharingRef.current = true;
        await navigator.share(shareData);
      } else {
        navigator.clipboard.writeText(window.location.href);
      }
    } catch (err) {
      // Dismissing the OS share sheet rejects with AbortError - that is a
      // cancellation, not a failure. Real share errors still surface.
      if (err?.name !== "AbortError") {
        console.error("Error sharing:", err);
      }
    } finally {
      isSharingRef.current = false;
    }
  };

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (!isLightboxOpen) return;
      if (e.key === "Escape") closeLightbox();
      if (e.key === "ArrowRight") nextSlide();
      if (e.key === "ArrowLeft") prevSlide();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isLightboxOpen, currentIndex]);

  if (!sortedMedia.length) {
    return <ProductGallerySkeleton />;
  }

  return (
    <>
      {/* Desktop Gallery */}
      <div ref={galleryRef} className="hidden lg:grid grid-cols-2 gap-[12px] sticky transition-all" style={{ top: stickyTop }}>
        {sortedMedia.map((item, index) => {
          const isVideo = item.mediaContentType === "VIDEO" || item.mediaContentType === "EXTERNAL_VIDEO" || item.type === "VIDEO" || item.type === "EXTERNAL_VIDEO";
          const isFirst = index === 0;

          return (
            // The hairline gives white-background photos the same edge as the rest.
            <div 
              key={`${item.url}-${index}`}
              onClick={() => openLightbox(index)}
              className={`relative aspect-square rounded-[4px] overflow-hidden bg-[#F7F7F7] cursor-zoom-in group after:absolute after:inset-0 after:rounded-[4px] after:border after:border-black/[0.06] after:pointer-events-none after:content-[''] ${isFirst ? "col-span-1" : ""}`}
            >
              {isVideo ? (
                <video 
                  poster={item.previewImage?.url || item.preview || null}
                  autoPlay 
                  muted 
                  loop 
                  playsInline
                  controlsList="nodownload"
                  onContextMenu={(e) => e.preventDefault()}
                  disablePictureInPicture
                  className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-110"
                >
                  {item.sources && item.sources.length > 0 ? (
                    <>
                      {item.sources.filter(s => s.format === 'mp4').map((source, sIdx) => (
                        <source key={sIdx} src={source.url} type={source.mimeType} />
                      ))}
                      {item.sources.filter(s => s.format !== 'mp4').map((source, sIdx) => (
                        <source key={sIdx} src={source.url} type={source.mimeType} />
                      ))}
                    </>
                  ) : (
                    <source src={item.url || null} type={item.mimeType || "video/mp4"} />
                  )}
                </video>
              ) : (
                <LazyImage 
                  src={item.url || "/images/product/1.jpg"} 
                  alt={item.alt || title} 
                  fill
                  priority={isFirst}
                  fetchPriority={isFirst ? "high" : undefined}
                  sizes={isFirst ? HERO_IMAGE_SIZES : undefined}
                  className="object-cover transition-transform duration-700 group-hover:scale-110"
                />
              )}
              
              {isFirst && (
                <>
                  <div className="absolute top-0 left-0 z-10 flex flex-col items-start pointer-events-none">
                    {isOnlyPendant && (
                      <div 
                        className="w-max rounded-br-[12px] overflow-hidden bg-[#B77767] text-white py-2 px-3.5 lg:px-4 text-center flex items-center justify-center font-figtree font-semibold text-xs lg:text-sm uppercase tracking-wider"
                        style={{ fontSize: "0.75rem" }}
                      >
                        Chain is not included in the purchase
                      </div>
                    )}
                    {displayLabels.length > 0 && (
                      <div className={`flex flex-row gap-2 ${isOnlyPendant ? "pt-3 pl-3 lg:pt-3.5 lg:pl-4" : "pt-3 pl-3 lg:pt-4 lg:pl-4"}`}>
                        {displayLabels.map((label, index) => {
                          const isBrandBadge = label === "Eterna";
                          return (
                            <span key={index} className={`w-fit px-3 py-1 font-figtree font-semibold text-sm leading-[1.6] capitalize rounded-[4px] ${isBrandBadge ? "bg-[#B77767] text-white" : "bg-[#F1E4D1] text-black"}`}>{label}</span>
                          );
                        })}
                      </div>
                    )}
                  </div>
                  <div onClick={(e) => e.stopPropagation()}>
                    {mounted && isDesktop && (
                      <TryOnButton 
                        sku={activeVariant?.sku || product?.variants?.[0]?.sku}
                        productTitle={product?.title}
                        isAvailable={activeVariant ? activeVariant.inStock : product?.available}
                        id="tryonbutton-desktop"
                        className="absolute bottom-4 left-4 bg-white/95 backdrop-blur-sm rounded-full shadow-none border border-gray-100 hover:bg-gray-50 btn-peek-animation z-30"
                      />
                    )}
                  </div>
                </>
              )}

              {isVideo && (
                <div className="absolute bottom-4 left-4 w-[36px] h-[36px] flex items-center justify-center bg-white/95 backdrop-blur-sm rounded-full shadow-[0_2px_8px_rgba(0,0,0,0.10)] pointer-events-none">
                  {/* Nudged right: a triangle centred by its box looks off to the left. */}
                  <Play size={14} fill="currentColor" className="text-[#1B1B1B] translate-x-[1px]" aria-hidden="true" />
                </div>
              )}

              {((index === 1) || (index === 0 && sortedMedia.length === 1)) && hasSimilar && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    pushPromoClick({
                      creative_name: "View SImilar Button",
                      promo_id: product?.title || title,
                      location_id: "pdp",
                    });
                    onViewSimilar();
                  }}
                  type="button"
                  className="absolute bottom-4 right-4 z-10 h-[36px] px-[14px] inline-flex items-center gap-[6px] bg-white/95 backdrop-blur-sm rounded-full text-[#1B1B1B] shadow-[0_2px_8px_rgba(0,0,0,0.10)] whitespace-nowrap cursor-pointer transition-[background-color,box-shadow] hover:bg-white hover:shadow-[0_4px_14px_rgba(0,0,0,0.16)] outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <span className="w-[18px] h-[18px] shrink-0 [&>svg]:w-full [&>svg]:h-full">
                    <svg viewBox="5 5.55 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
                      <path d="M11.4322 10.4118C11.4293 10.2235 11.5012 10.0417 11.6321 9.90627C11.763 9.77087 11.9422 9.69288 12.1305 9.6894L21.4657 9.52505C21.6544 9.5214 21.8368 9.59284 21.9728 9.72366C22.1088 9.85448 22.1872 10.034 22.1909 10.2226L22.4232 23.5881C22.4262 23.7767 22.3542 23.9588 22.223 24.0943C22.0917 24.2299 21.9121 24.3078 21.7234 24.3109L12.3883 24.4752C12.1998 24.4785 12.0177 24.4068 11.882 24.2759C11.7463 24.1451 11.668 23.9657 11.6645 23.7772L11.4322 10.4118Z" stroke="currentColor" strokeWidth="1.17241" strokeLinecap="round" strokeLinejoin="round"/>
                      <path d="M11.5349 11.5293L6.05123 12.9986C5.89057 13.0417 5.75356 13.1468 5.67029 13.2908C5.58702 13.4348 5.56428 13.606 5.60707 13.7667L8.65801 25.1594C8.70135 25.3201 8.80674 25.457 8.95101 25.5401C9.09527 25.6231 9.26661 25.6455 9.42735 25.6022L13.8263 24.4235" stroke="currentColor" strokeWidth="1.17241" strokeLinecap="round" strokeLinejoin="round"/>
                      <path d="M22.4632 11.5293L27.9468 12.9986C28.1075 13.0417 28.2445 13.1468 28.3278 13.2908C28.411 13.4348 28.4338 13.606 28.391 13.7667L25.34 25.1594C25.2967 25.3201 25.1913 25.457 25.047 25.5401C24.9028 25.6231 24.7314 25.6455 24.5707 25.6022L19.8192 24.3291" stroke="currentColor" strokeWidth="1.17241" strokeLinecap="round" strokeLinejoin="round"/>
                    </svg>
                  </span>
                  <span className="text-[13px] leading-none font-medium">Similar items</span>
                </button>
              )}
            </div>
          );
        })}
      </div>

      {/* Mobile Gallery */}
      {/* data-pdp-gallery-mobile scopes the share-intent long-press listener to
          this gallery only (see hooks/useShareIntent.js). */}
      <div data-pdp-gallery-mobile className="lg:hidden flex flex-col gap-3">
        <div className="relative aspect-square rounded-none overflow-hidden bg-[#F7F7F7]">
          <Swiper
            onSwiper={setMainSwiper}
            spaceBetween={0}
            thumbs={{ swiper: thumbsSwiper && !thumbsSwiper.destroyed ? thumbsSwiper : null }}
            modules={[FreeMode, Thumbs]}
            onSlideChange={(swiper) => {
              setCurrentIndex(swiper.activeIndex);
              if (thumbsSwiper && !thumbsSwiper.destroyed) {
                thumbsSwiper.slideTo(swiper.activeIndex);
              }
            }}
            className="w-full h-full"
          >
            {sortedMedia.map((item, index) => {
              const isVideo = item.type === "VIDEO" || item.type === "EXTERNAL_VIDEO";
              return (
                <SwiperSlide key={index} onClick={() => openLightbox(index)}>
                  <div className="w-full h-full relative">
                    {isVideo ? (
                      <video 
                        poster={item.previewImage?.url || item.preview || null}
                        autoPlay 
                        muted 
                        loop 
                        playsInline
                        className="w-full h-full object-cover"
                      >
                         {item.sources && item.sources.length > 0 ? (
                            <>
                              {item.sources.filter(s => s.format === 'mp4').map((source, sIdx) => (
                                <source key={sIdx} src={source.url} type={source.mimeType} />
                              ))}
                            </>
                          ) : (
                            <source src={item.url || null} type={item.mimeType || "video/mp4"} />
                          )}
                      </video>
                    ) : (
                      <LazyImage 
                        src={item.url || "/images/product/1.jpg"} 
                        alt={item.alt || title} 
                        fill
                        priority={index === 0}
                        fetchPriority={index === 0 ? "high" : undefined}
                        sizes={index === 0 ? HERO_IMAGE_SIZES : undefined}
                        className="object-cover"
                      />
                    )}
                  </div>
                </SwiperSlide>
              );
            })}
          </Swiper>

          {/* Badges & Chain Note Banner Overlay */}
          <div className="absolute top-0 left-0 z-10 flex flex-col items-start pointer-events-none">
            {isOnlyPendant && (
              <div 
                className="w-max rounded-br-[12px] overflow-hidden bg-[#B77767] text-white py-2 px-3 text-center flex items-center justify-center font-figtree font-semibold text-[10px] sm:text-xs uppercase tracking-wider"
                style={{ fontSize: "0.65rem" }}
              >
                Chain is not included in the purchase
              </div>
            )}
            {displayLabels.length > 0 && (
              <div className={`flex flex-row gap-2 ${isOnlyPendant ? "pt-2.5 pl-3" : "pt-3 pl-3"}`}>
                {displayLabels.map((label, index) => {
                  const isBrandBadge = label === "Eterna";
                  return (
                    <span key={index} className={`w-fit px-2 py-0.5 font-figtree font-semibold text-xs leading-[1.4] capitalize rounded-[4px] ${isBrandBadge ? "bg-[#B77767] text-white" : "bg-[#F1E4D1] text-black"}`}>{label}</span>
                  );
                })}
              </div>
            )}
          </div>


          {/* Action Buttons Overlay */}
          <div className="absolute bottom-4 left-2 right-2 flex justify-between items-end z-10">
             <div onClick={(e) => e.stopPropagation()} className="data-no-swiping flex flex-col items-start gap-2">
               {mounted && !isDesktop && product?.audioUrl && (
                 <ProductAudioButton
                   src={product.audioUrl}
                   productTitle={product?.title}
                   sku={activeVariant?.sku || product?.variants?.[0]?.sku}
                   className="flex items-center justify-center bg-white/95 backdrop-blur-sm rounded-full shadow-none border border-gray-100 hover:bg-gray-50 px-2.5 py-2.5 z-30 h-[42px]"
                 />
               )}
               {mounted && !isDesktop && (
                 <TryOnButton
                   sku={activeVariant?.sku || product?.variants?.[0]?.sku}
                   productTitle={product?.title}
                   isAvailable={activeVariant ? activeVariant.inStock : product?.available}
                   id="tryonbutton-mobile"
                   className="bg-white/95 backdrop-blur-sm rounded-full shadow-none border border-gray-100 hover:bg-gray-50 btn-peek-animation z-30"
                 />
               )}
             </div>
             {hasSimilar && (
              <button
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  pushPromoClick({
                    creative_name: "View SImilar Button",
                    promo_id: product?.title || title,
                    location_id: "pdp",
                  });
                  onViewSimilar();
                }}
                className={`bg-white/95 backdrop-blur-sm rounded-full shadow-none border border-gray-100 hover:bg-gray-50 z-10 btn-peek-animation peek-left${peekSimilar ? " is-open" : ""}`}
              >
                <span className="btn-icon pointer-events-none">
                  <svg viewBox="5 5.55 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
                    <path d="M11.4322 10.4118C11.4293 10.2235 11.5012 10.0417 11.6321 9.90627C11.763 9.77087 11.9422 9.69288 12.1305 9.6894L21.4657 9.52505C21.6544 9.5214 21.8368 9.59284 21.9728 9.72366C22.1088 9.85448 22.1872 10.034 22.1909 10.2226L22.4232 23.5881C22.4262 23.7767 22.3542 23.9588 22.223 24.0943C22.0917 24.2299 21.9121 24.3078 21.7234 24.3109L12.3883 24.4752C12.1998 24.4785 12.0177 24.4068 11.882 24.2759C11.7463 24.1451 11.668 23.9657 11.6645 23.7772L11.4322 10.4118Z" stroke="currentColor" strokeWidth="1.17241" strokeLinecap="round" strokeLinejoin="round"/>
                    <path d="M11.5349 11.5293L6.05123 12.9986C5.89057 13.0417 5.75356 13.1468 5.67029 13.2908C5.58702 13.4348 5.56428 13.606 5.60707 13.7667L8.65801 25.1594C8.70135 25.3201 8.80674 25.457 8.95101 25.5401C9.09527 25.6231 9.26661 25.6455 9.42735 25.6022L13.8263 24.4235" stroke="currentColor" strokeWidth="1.17241" strokeLinecap="round" strokeLinejoin="round"/>
                    <path d="M22.4632 11.5293L27.9468 12.9986C28.1075 13.0417 28.2445 13.1468 28.3278 13.2908C28.411 13.4348 28.4338 13.606 28.391 13.7667L25.34 25.1594C25.2967 25.3201 25.1913 25.457 25.047 25.5401C24.9028 25.6231 24.7314 25.6455 24.5707 25.6022L19.8192 24.3291" stroke="currentColor" strokeWidth="1.17241" strokeLinecap="round" strokeLinejoin="round"/>
                  </svg>
                </span>
                <span className="btn-text normal-case tracking-normal font-medium text-[13px]">Similar items</span>
              </button>
              )}
          </div>
        </div>

        {/* Thumbnail Slider */}
        <div className="w-full px-2 sm:px-4 flex items-center gap-1.5 sm:gap-2">
          <style>{`
            .thumbnails-swiper {
              width: 100% !important;
            }
            .thumbnails-swiper .swiper-wrapper {
              display: flex !important;
              justify-content: flex-start !important;
            }
          `}</style>
          {sortedMedia.length > 1 && (
            <button
              type="button"
              aria-label="Previous thumbnail"
              onClick={(e) => {
                e.stopPropagation();
                if (currentIndex > 0) {
                  const prevIdx = currentIndex - 1;
                  setCurrentIndex(prevIdx);
                  if (mainSwiper && !mainSwiper.destroyed) {
                    mainSwiper.slideTo(prevIdx);
                  }
                  if (thumbsSwiper && !thumbsSwiper.destroyed) {
                    thumbsSwiper.slideTo(prevIdx);
                  }
                } else if (thumbsSwiper && !thumbsSwiper.destroyed) {
                  thumbsSwiper.slidePrev();
                }
              }}
              disabled={currentIndex === 0}
              className={`shrink-0 w-7 h-7 sm:w-8 sm:h-8 flex items-center justify-center rounded-full bg-white border border-[#eaeaea] shadow-xs text-[#5a413f] transition-all ${
                currentIndex === 0
                  ? "opacity-25 cursor-not-allowed pointer-events-none"
                  : "opacity-100 hover:bg-zinc-50 active:scale-95 cursor-pointer hover:border-zinc-300"
              }`}
            >
              <ChevronLeft size={16} strokeWidth={2} />
            </button>
          )}

          <div className="flex-1 min-w-0 overflow-hidden">
            <Swiper
              onSwiper={setThumbsSwiper}
              spaceBetween={8}
              slidesPerView="auto"
              freeMode={true}
              watchSlidesProgress={true}
              modules={[FreeMode, Thumbs]}
              className="thumbnails-swiper py-1 w-full"
            >
              {sortedMedia.map((item, index) => {
                const isVideo = item.type === "VIDEO" || item.type === "EXTERNAL_VIDEO";
                const isActive = currentIndex === index;
                return (
                  <SwiperSlide key={index} className="!w-[66px] sm:!w-[72px]">
                    <div
                      onClick={() => {
                        setCurrentIndex(index);
                        if (mainSwiper && !mainSwiper.destroyed) {
                          mainSwiper.slideTo(index);
                        }
                        if (thumbsSwiper && !thumbsSwiper.destroyed) {
                          thumbsSwiper.slideTo(index);
                        }
                      }}
                      className={`group aspect-square relative rounded-[4px] overflow-hidden cursor-pointer transition-all duration-200 ${
                        isActive
                          ? 'border-[1.5px] border-[#5a413f] shadow-none bg-white'
                          : 'border border-[#eaeaea] hover:border-zinc-300 bg-[#FAFAFA]'
                      }`}
                    >
                      {isVideo ? (
                        <div className="w-full h-full relative rounded-[4px] overflow-hidden">
                          <LazyImage src={item.previewImage?.url || item.preview || item.url} alt={item.alt} fill className="object-cover transition-transform duration-300 group-hover:scale-105 rounded-[4px]" />
                          <div className="absolute inset-0 flex items-center justify-center bg-black/15">
                            <div className="w-6 h-6 rounded-full bg-white/95 backdrop-blur-xs flex items-center justify-center shadow-sm">
                              <Play size={10} className="fill-zinc-900 text-zinc-900 ml-0.5" />
                            </div>
                          </div>
                        </div>
                      ) : (
                        <LazyImage src={item.url} alt={item.alt} fill className="object-cover transition-transform duration-300 group-hover:scale-105 rounded-[4px]" />
                      )}
                    </div>
                  </SwiperSlide>
                );
              })}
            </Swiper>
          </div>

          {sortedMedia.length > 1 && (
            <button
              type="button"
              aria-label="Next thumbnail"
              onClick={(e) => {
                e.stopPropagation();
                if (currentIndex < sortedMedia.length - 1) {
                  const nextIdx = currentIndex + 1;
                  setCurrentIndex(nextIdx);
                  if (mainSwiper && !mainSwiper.destroyed) {
                    mainSwiper.slideTo(nextIdx);
                  }
                  if (thumbsSwiper && !thumbsSwiper.destroyed) {
                    thumbsSwiper.slideTo(nextIdx);
                  }
                } else if (thumbsSwiper && !thumbsSwiper.destroyed) {
                  thumbsSwiper.slideNext();
                }
              }}
              disabled={currentIndex === sortedMedia.length - 1}
              className={`shrink-0 w-7 h-7 sm:w-8 sm:h-8 flex items-center justify-center rounded-full bg-white border border-[#eaeaea] shadow-xs text-[#5a413f] transition-all ${
                currentIndex === sortedMedia.length - 1
                  ? "opacity-25 cursor-not-allowed pointer-events-none"
                  : "opacity-100 hover:bg-zinc-50 active:scale-95 cursor-pointer hover:border-zinc-300"
              }`}
            >
              <ChevronRight size={16} strokeWidth={2} />
            </button>
          )}
        </div>
      </div>

      {/* Lightbox */}
      <AnimatePresence>
        {isLightboxOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[9999999] bg-black/95 flex flex-col"
          >
            {/* Header */}
            <div className="flex justify-between items-center px-4 md:px-8 py-4 md:py-6 text-white z-[2001] static md:absolute w-full">
              <div className="text-lg md:text-xl font-medium tracking-wider">
                {currentIndex + 1} / {sortedMedia.length}
              </div>
              <div className="flex items-center gap-3 sm:gap-6 md:gap-8">
                <button 
                  onClick={toggleFullscreen}
                  className="hover:text-gray-300 transition-colors p-1"
                >
                  <Maximize2 size={24} />
                </button>
                <button 
                  onClick={handleShare}
                  className="hover:text-gray-300 transition-colors p-1"
                >
                  <Share2 size={24} />
                </button>
                <button 
                  onClick={toggleZoom}
                  className="hover:text-gray-300 transition-colors p-1"
                >
                  {zoomLevel === 1 ? <ZoomIn size={24} /> : <ZoomOut size={24} />}
                </button>
                <button 
                  onClick={closeLightbox}
                  className="hover:text-gray-300 transition-colors p-1"
                >
                  <X size={36} strokeWidth={1.5} />
                </button>
              </div>
            </div>

            {/* Content */}
            <div className="flex-1 relative flex items-center justify-center overflow-hidden px-4 md:px-24">
              <button 
                onClick={prevSlide}
                className="absolute left-4 md:left-8 z-[2001] bg-black/20 hover:bg-black/40 border border-white/10 p-3 rounded-full text-white transition-all backdrop-blur-sm"
              >
                <ChevronLeft size={24} strokeWidth={2.5} />
              </button>
              
                  <div className="w-full h-full flex items-center justify-center">
                <motion.div
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={
                    zoomLevel <= 1
                      ? { opacity: 1, scale: zoomLevel, x: 0, y: 0, cursor: "grab" }
                      : { opacity: 1, scale: zoomLevel, cursor: "grab" }
                  }
                  transition={{ type: "spring", damping: 30, stiffness: 300, }}
                  drag={zoomLevel > 1 ? true : "x"}
                  dragDirectionLock
                  dragConstraints={
                    zoomLevel > 1
                      ? { left: -300, right: 300, top: -300, bottom: 300, }
                      : { left: 0, right: 0, top: 0, bottom: 0 }
                  }
                  dragElastic={zoomLevel > 1 ? 0.08 : 0.18}
                  whileDrag={{ cursor: "grabbing", }}
                  onWheel={handleWheel}
                  onTouchStart={handleTouchStart}
                  onTouchMove={handleTouchMove}
                  onTouchEnd={handleTouchEnd}
                  onDragEnd={(e, info) => {
                    if (zoomLevel > 1) return;
                    if (Date.now() - lastPinchTime.current < 500) return;
                    const offsetX = info.offset.x;
                    const velocityX = info.velocity.x;
                    const swipe = Math.abs(offsetX) * velocityX;
                    if (swipe < -8000) {
                      nextSlide();
                    }
                    else if (swipe > 8000) {
                      prevSlide();
                    }
                  }}
                  onClick={() => {
                    if (zoomLevel === 1) {
                      setZoomLevel(2);
                    } else {
                      setZoomLevel(1);
                    }
                  }}
                  className="relative w-full h-full flex items-center justify-center max-w-[85vh] mx-auto select-none touch-pan-y"
                >
                  {sortedMedia[currentIndex].type === "VIDEO" ||
                  sortedMedia[currentIndex].type === "EXTERNAL_VIDEO" ? (
                    <video
                      src={sortedMedia[currentIndex].url || null}
                      controls
                      autoPlay
                      className="max-w-full max-h-full object-contain shadow-2xl"
                    />
                  ) : (
                    <LazyImage
                      src={sortedMedia[currentIndex].url || "/images/product/1.jpg"}
                      alt={sortedMedia[currentIndex].alt || title}
                      fill
                      draggable={false}
                      className="object-contain shadow-2xl pointer-events-none"
                    />
                  )}
                </motion.div>
              </div>

              <button 
                onClick={nextSlide}
                className="absolute right-4 md:right-8 z-[2001] bg-black/20 hover:bg-black/40 border border-white/10 p-3 rounded-full text-white transition-all backdrop-blur-sm"
              >
                <ChevronRight size={24} strokeWidth={2.5} />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
