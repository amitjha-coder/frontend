"use client";

import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";
import Link from "next/link";
import LazyImage from "../common/LazyImage";
import { Swiper, SwiperSlide } from "swiper/react";
import "swiper/css";
import "swiper/css/navigation";
import "swiper/css/pagination";
import { Navigation, Pagination } from "swiper/modules";
import { motion, AnimatePresence } from "framer-motion";
import { Star, ChevronLeft, ChevronRight, ArrowRight, Copy, X, Loader2, Play, Heart, Check } from "lucide-react";
import { toast } from "react-toastify";
import { useSelector, useDispatch } from "react-redux";
import {
  addWishlistItem,
  removeWishlistItem,
  addGuestWishlistItem,
  removeGuestWishlistItem,
} from "@/redux/features/wishlist/wishlistSlice";
import { setCollectionContext, openAuthModal } from "@/redux/features/user/userSlice";
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";
import { pushProductClick, pushPromoClick, pushAddToWishlist, pushRemoveFromWishlist, formatGtmPrice, getNumericId, getStandardWishlistPayload } from "@/lib/gtm";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { loadNectorReviews } from "@/lib/nector";
import { apiFetch } from "@/lib/api";
import { getLiveVariantPrice } from "@/lib/livePriceBatch";
import { fetchSameCollectionProducts } from "@/lib/sameCollection";
import ProductCardCta from "./ProductCardCta";
import { trackProductClick as trackSearchProductClick } from "@/lib/searchAnalytics";
import { getProductStock, applyProductStock, shopifyProductId } from "@/lib/dashboardStockBatch";

const clientReviewStatsCache = new Map();
// Keyed by variant only, since it's a direct Shopify read. Stores the in-flight
// promise rather than the resolved value so a grid of cards sharing a variant
// issues one request instead of one per card.

const colorMap = {
  yellow: "linear-gradient(147.45deg, #c59922 17.98%, #ead59e 48.14%, #c59922 83.84%)",
  rose: "linear-gradient(154.36deg, #f2b5b5 10.36%, #f8dbdb 68.09%)",
  white: "linear-gradient(143.06deg, #dfdfdf 29.61%, #f3f3f3 48.83%, #dfdfdf 66.43%)",
  "white-yellow": "linear-gradient(to right, #c59922 50%, #dfdfdf 50%)",
  "white-rose": "linear-gradient(to right, #f2b5b5 50%, #dfdfdf 50%)",
};

const formatPrice = (num) => {
  if (num === null || num === undefined) return "0";
  const val = Math.round(Number(num));
  return new Intl.NumberFormat("en-IN", {
    maximumFractionDigits: 0,
    minimumFractionDigits: 0
  }).format(val);
};

function formatCdnUrl(url) {
  if (!url || typeof url !== 'string') return url;
  return url.replace("https://www.lucirajewelry.com", "https://luciraonline.myshopify.com").replace("http://www.lucirajewelry.com", "https://luciraonline.myshopify.com");
}

function getBaseColor(color = "") {
  const normalized = String(color).toLowerCase();
  if (normalized.includes("white") && normalized.includes("yellow")) return "white-yellow";
  if (normalized.includes("white") && normalized.includes("rose")) return "white-rose";
  if (normalized.includes("rose")) return "rose";
  if (normalized.includes("white") || normalized.includes("silver") || normalized.includes("platinum")) return "white";
  if (normalized.includes("yellow") || normalized.includes("gold")) return "yellow";
  return "white";
}

function getUniqueBaseColors(colors = []) {
  const order = ["white-yellow", "white-rose", "white", "yellow", "rose"];
  const availableBaseColors = new Set();
  colors.forEach((color) => {
    const base = getBaseColor(color);
    if (base) availableBaseColors.add(base);
  });
  return order.filter((color) => availableBaseColors.has(color));
}

function getVariantForBase(product, selectedBase, prefer9KT = false) {
  const variants = product?.variants || [];
  const matchesBase = (v) => getBaseColor(v.color || v.title) === selectedBase;
  const isInStock = (v) => v.inStock === true || v.inStock === "true" || (v.inventoryQuantity !== undefined && v.inventoryQuantity > 0);
  const is9KT = (v) => String(v.color || v.title).includes("9KT");

  // In the 9KT collection, prefer the 9KT variant of the selected colour so the
  // card shows 9KT purity/weight (not the 14K variant of the same colour).
  if (prefer9KT) {
    const nineKtInStock = variants.find((v) => matchesBase(v) && is9KT(v) && isInStock(v));
    if (nineKtInStock) return nineKtInStock;
    const nineKtAny = variants.find((v) => matchesBase(v) && is9KT(v));
    if (nineKtAny) return nineKtAny;
  }

  const inStockVariant = variants.find((v) => isInStock(v) && matchesBase(v));
  if (inStockVariant) return inStockVariant;
  return (
    variants.find((variant) => matchesBase(variant)) ||
    variants[0] ||
    null
  );
}

// Alt codes for the shots that are NOT colour-specific: the model wearing the
// piece (MQ / MH), the video (MV), the close-up (CI) and the 360 spin. They
// carry no colour token in their alt text, which is exactly why the colour
// matching below dropped them — the card showed the flat product shots only,
// while the PDP, which reads these same codes, showed the model too.
//
// Listed in the priority ProductGallery gives them (see its ALWAYS_SHOW_CODES
// and takeCode), so a card and the product page it opens agree on which extra
// shot comes first. Longer codes lead their own family: "mq-ai" is checked
// before "mq" so MQ_AI is claimed by the right slot.
const EXTRA_SHOT_CODES = [
  "mv-ai", "mv_ai", "mv",
  "cv-ai", "cv_ai", "cv",
  "mq-ai", "mq_ai", "mq",
  "mh-ai", "mh_ai", "mh",
  "ci-ai", "ci_ai", "ci",
  "360v", "360°",
];

// Never on a card. A certificate scan and a size chart are documents about the
// piece, not pictures of it — the PDP gives them their own place, and a grid
// tile that swipes into a PDF-looking page reads as a bug. ProductGallery
// drops "cert" from its carousel for the same reason.
const NON_PRODUCT_ALTS = ["cert", "size"];

const COLOR_ALT_TOKENS = ["white", "yellow", "rose", "plt", "platinum"];

// Colour shot, then the two extras, then back to colour — ProductGallery's own
// slot pattern. Interleaving rather than appending is the point: a card with
// five yellow shots would bury the model image sixth, where nobody swipes.
// Position 0 stays a colour shot, which matters beyond looks — galleryImages[0]
// is the thumbnail the wishlist and the GTM payloads send.
const CARD_SLOT_PATTERN = [
  "color", "extra", "extra",
  "color", "color", "extra", "extra",
  "color", "color", "extra", "extra",
  "color",
];

function getImagesForBase(product, selectedBase) {
  const variant = getVariantForBase(product, selectedBase);
  const variantColor = String(variant?.color || variant?.title || "").toLowerCase();

  const allImages = product.images || [];
  let colorSpecificImages = [];

  // 1. Find images strictly belonging to this specific variant (by exact URL)
  if (variant?.image) {
    const variantImg = allImages.find(img => img.url === variant.image);
    if (variantImg) colorSpecificImages.push(variantImg);
  }

  // 2. Find images whose alt text matches the selected base color (e.g., "yellow")
  if (selectedBase) {
    const isTarget = (alt) => {
      const lower = alt.toLowerCase();
      if (selectedBase === "white-yellow") {
        return (lower.includes("white") && lower.includes("yellow")) || (lower.includes("yellow") && !lower.includes("rose"));
      }
      if (selectedBase === "white-rose") {
        return (lower.includes("white") && lower.includes("rose")) || (lower.includes("rose") && !lower.includes("yellow"));
      }
      return lower.includes(selectedBase.toLowerCase());
    };
    const baseImages = allImages.filter(img =>
      isTarget(String(img.alt || "")) &&
      !colorSpecificImages.some(p => p.url === img.url)
    );
    colorSpecificImages = [...colorSpecificImages, ...baseImages];
  }

  // 3. Find images whose alt text matches the specific variant color string
  if (variantColor) {
    const colorImages = allImages.filter(img =>
      String(img.alt || "").toLowerCase().includes(variantColor) &&
      !colorSpecificImages.some(p => p.url === img.url)
    );
    colorSpecificImages = [...colorSpecificImages, ...colorImages];
  }

  // 4. The colour-agnostic shots, matched on their alt code. Walked code-first
  //    so the result is in ProductGallery's priority order rather than whatever
  //    order Shopify happens to return the media in.
  const extraShots = [];
  EXTRA_SHOT_CODES.forEach((code) => {
    allImages.forEach((img) => {
      const alt = String(img.alt || "").toLowerCase();
      if (!alt) return;
      const matchesCode = code === "cv"
        ? /(?:^|[^a-z])cv(?:$|[^a-z])/.test(alt)
        : alt.includes(code);
      if (!matchesCode) return;
      if (NON_PRODUCT_ALTS.some((skip) => alt.includes(skip))) return;
      // A shot whose alt names a colour is a colour shot; steps 1–3 own those,
      // and picking it up here would put another colour's photo on this card.
      if (COLOR_ALT_TOKENS.some((token) => alt.includes(token))) return;
      if (extraShots.some((e) => e.url === img.url)) return;
      if (colorSpecificImages.some((p) => p.url === img.url)) return;
      extraShots.push(img);
    });
  });

  // Colour shots lead; where there are none, fall back to the variant or main
  // image so a card is never blank.
  const colorQueue = colorSpecificImages.length > 0
    ? [...colorSpecificImages]
    : (() => {
        const fallbackImage = variant?.image || product?.image || null;
        return fallbackImage ? [{ url: fallbackImage, alt: product?.title || "Product image" }] : [];
      })();

  if (colorQueue.length === 0 && extraShots.length === 0) return [];

  const extraQueue = [...extraShots];
  const ordered = [];
  CARD_SLOT_PATTERN.forEach((slot) => {
    const next = slot === "color" ? colorQueue.shift() : extraQueue.shift();
    if (next) ordered.push(next);
  });

  // Whatever the pattern did not reach still belongs on the card — it just
  // belongs after the shots that earned a slot.
  return [...ordered, ...extraQueue, ...colorQueue];
}

const isVideoMedia = (m) =>
  m?.mediaContentType === "VIDEO" || m?.type === "VIDEO" || String(m?.mimeType || "").includes("video");

/**
 * The lightest MP4 a product carries. Shopify hands each video over as an HLS
 * playlist plus 1080p / 720p / 480p MP4s; a card is a quarter of the screen at
 * most, so the 480p one is plenty — and a grid can have several of these
 * playing at once.
 */
function cardVideoUrl(product) {
  const video = product?.video || product?.media?.find(isVideoMedia);
  if (typeof video === "string") return video;

  const mp4s = (video?.sources || []).filter(
    (s) => s?.url && (String(s.mimeType).includes("mp4") || s.format === "mp4" || /\.mp4(\?|$)/.test(s.url))
  );
  if (mp4s.length > 0) {
    const height = (s) => Number(s.height) || Number((s.url.match(/(\d{3,4})p/) || [])[1]) || Infinity;
    return [...mp4s].sort((a, b) => height(a) - height(b))[0].url;
  }
  if (video?.url && !String(video.url).includes(".m3u8")) return video.url;

  return product?.videoUrl || product?.video_url || product?.productMetafields?.video_url || null;
}

/**
 * The video, as one slide of the card's gallery.
 *
 * Nothing is fetched until the shopper actually reaches this slide — a grid of
 * 25 cards must not pull 25 videos to show the first image of each. Once
 * reached it stays loaded, so swiping back is instant, but it only plays while
 * it is the slide on screen AND the card is in the viewport.
 */
function CardVideoSlide({ src, poster, active }) {
  const videoRef = useRef(null);
  const [reached, setReached] = useState(active);
  const [inView, setInView] = useState(true);
  if (active && !reached) setReached(true);

  useEffect(() => {
    const el = videoRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { threshold: 0.25 });
    io.observe(el);
    return () => io.disconnect();
  }, [reached]);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    if (active && inView) el.play().catch(() => {});
    else el.pause();
  }, [active, inView, reached]);

  return (
    <div className="relative w-full h-full overflow-hidden rounded-sm">
      {reached ? (
        <video
          ref={videoRef}
          src={formatCdnUrl(src)}
          poster={poster ? formatCdnUrl(poster) : undefined}
          muted
          loop
          playsInline
          preload="metadata"
          disablePictureInPicture
          controlsList="nodownload"
          onContextMenu={(e) => e.preventDefault()}
          className="w-full h-full object-contain"
        />
      ) : poster ? (
        <LazyImage src={formatCdnUrl(poster)} alt="" fill sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw" className="object-contain" />
      ) : null}
    </div>
  );
}

function getPrioritizedVariant(product, collectionHandle) {
  if (!product?.variants || product.variants.length === 0) return null;
  const variants = product.variants;
  const inStockVariants = variants.filter(v =>
    v.inStock === true ||
    v.inStock === "true" ||
    (v.inventoryQuantity !== undefined && v.inventoryQuantity > 0)
  );

  if (collectionHandle === "9kt-collection") {
    const nineKT = variants.filter(v => String(v.color || v.title).includes("9KT"));
    if (nineKT.length > 0) {
      const inStock9KT = nineKT.find(v => v.inStock === true || v.inStock === "true");
      if (inStock9KT) return inStock9KT;
      return nineKT[0];
    }
  }

  if (inStockVariants.length > 0) {
    const type = String(product.type || "").toLowerCase();
    if (type.includes("ring")) {
      const ygInStock = inStockVariants.find(v => String(v.color || v.title).includes("Yellow Gold"));
      if (ygInStock) return ygInStock;
    }
    return inStockVariants[0];
  }
  return variants[0];
}

const ProductCard = ({ product: listingProduct, fixedPrice, fixedComparePrice, collectionHandle, index, disableLivePricing = false, disableReviews = false, priority = false, disableLastViewed = false, disableCtas = false, promoClickMeta = null }) => {
  // In-hand stock from the dashboard (store_inventory) instead of the listing's
  // Shopify stock: drives the variant, colour, price and "Faster Delivery" label
  // below. Skipped on store pages (their cards already carry that store's
  // stock) and when DASHBOARD_API_URL is off.
  const stockProductId = listingProduct?.storeHandle ? "" : shopifyProductId(listingProduct);
  const [dashboardStock, setDashboardStock] = useState(null);
  useEffect(() => {
    if (!stockProductId) return undefined;
    let ignore = false;
    getProductStock(stockProductId).then((stock) => {
      if (!ignore) setDashboardStock(stock);
    });
    return () => {
      ignore = true;
    };
  }, [stockProductId]);
  const product = useMemo(
    () => (stockProductId ? applyProductStock(listingProduct, dashboardStock) : listingProduct),
    [listingProduct, dashboardStock, stockProductId]
  );

  const isMobile = useMediaQuery("(max-width: 1023px)");
  const dispatch = useDispatch();
  const user = useSelector((state) => state.user.user);
  const wishlist = useSelector((state) => state.wishlist.items);
  const guestWishlist = useSelector((state) => state.wishlist.guestItems);
  const recentlyViewed = useSelector((state) => state.recentlyViewed?.products || []);

  const productId = String(product.shopifyId || product.id);

  const isRecentlyViewed = useMemo(() => {
    if (!product) return false;
    const currentId = String(product.shopifyId || product.id);
    const normCurrentId = String(getNumericId(currentId));

    return recentlyViewed.slice(0, 5).some((item) => {
      const itemId = String(item.shopifyId || item.id || item.handle);
      return String(getNumericId(itemId)) === normCurrentId || item.handle === product.handle;
    });
  }, [recentlyViewed, product]);
  const productHandle = product.handle;

  const isWishlisted = useMemo(() => {
    const normProductId = String(getNumericId(productId));
    const findFn = (item) => String(getNumericId(item.productId)) === normProductId;

    if (user?.id) {
      return wishlist.some(findFn);
    }
    return guestWishlist.some(findFn);
  }, [user, wishlist, guestWishlist, productId]);

  const [isWishlistAnimating, setIsWishlistAnimating] = useState(false);
  const prioritizedVariant = useMemo(() => getPrioritizedVariant(product, collectionHandle), [product, collectionHandle]);

  // The one colour this card shows. There are no swatches to change it any
  // more — they made every tile a row taller for a choice the PDP offers
  // anyway — so it is fixed by the collection's colour filter where one is on,
  // and otherwise by the variant the card prices.
  const activeBase = useMemo(() => {
    if (product.selectedColor) return getBaseColor(product.selectedColor);
    if (prioritizedVariant) return getBaseColor(prioritizedVariant.color || prioritizedVariant.title);
    return getBaseColor(product.colors?.[0] || product.variants?.[0]?.color || "white");
  }, [product.selectedColor, prioritizedVariant, product.colors, product.variants]);

  const [showSimilar, setShowSimilar] = useState(false);
  const [similarProducts, setSimilarProducts] = useState([]);
  const [loadingSimilar, setLoadingSimilar] = useState(false);
  const [reviewStats, setReviewStats] = useState(product.reviews || product.reviewStats || { count: 0, average: 0 });
  // Holds the actual live Shopify variant price — the same source cart/checkout
  // read — which wins over the price carried in the listing payload.
  const [shopifyLivePrice, setShopifyLivePrice] = useState(null);
  const [shopifyLiveComparePrice, setShopifyLiveComparePrice] = useState(null);

  useEffect(() => {
    setReviewStats(product.reviews || product.reviewStats || { count: 0, average: 0 });
  }, [product.reviews, product.reviewStats]);

  const currentVariant = useMemo(() => {
    return getVariantForBase(product, activeBase, collectionHandle === "9kt-collection");
  }, [product, activeBase, collectionHandle]);

  const pricingVariant = prioritizedVariant || currentVariant;

  // Live Shopify Price Fetch — cross-checks the listing payload's price against
  // Shopify's actual current price (the same source cart/checkout use), so a
  // stale cached figure can never be the one the shopper acts on. Skipped
  // wherever the caller opted out (e.g. search results) or set a fixed price.
  useEffect(() => {
    if (disableLivePricing || fixedPrice || !pricingVariant?.id) return;

    const variantId = String(pricingVariant.id);
    let ignore = false;

    // Cards that mount in the same tick share one Storefront `nodes` query
    // (see lib/livePriceBatch.js); the per-variant promise cache lives there.
    const pending = getLiveVariantPrice(variantId);

    pending.then((res) => {
      if (ignore || !res) return;
      setShopifyLivePrice(res.price);
      setShopifyLiveComparePrice(res.comparePrice);
    });

    return () => { ignore = true; };
  }, [pricingVariant?.id, fixedPrice, disableLivePricing]);

  useEffect(() => {
    const productReviewId = product.shopifyId || product.id;
    if (disableReviews || !productReviewId || (reviewStats?.count || 0) > 0) return;

    let ignore = false;
    const cacheKey = String(productReviewId);
    const cached = clientReviewStatsCache.get(cacheKey);

    if (cached) {
      setReviewStats(cached);
      return;
    }

    loadNectorReviews(productReviewId)
      .then((reviews) => {
        if (ignore) return;
        const nextStats = {
          count: reviews?.count || 0,
          average: reviews?.average || 0,
        };
        clientReviewStatsCache.set(cacheKey, nextStats);
        setReviewStats(nextStats);
      })
      .catch((error) => {
        console.error("Failed to fetch product review stats:", error);
      });

    return () => {
      ignore = true;
    };
  }, [product.shopifyId, product.id, reviewStats?.count]);

  const hasSimilar = true; // Always allow viewing similar products as we can fetch them by handle

  // The MP4 the gallery plays as one of its slides, or null. Only a real,
  // playable file counts: the old play button also fired on a bare "has video"
  // flag by guessing a CDN path from the SKU, which on search results (no
  // variants, so no SKU) opened an empty player.
  const videoUrl = useMemo(
    () => cardVideoUrl(product),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [product.video, product.media, product.videoUrl, product.video_url, product.productMetafields?.video_url]
  );

  // shopifyLivePrice (Shopify's actual current price) takes priority once it
  // resolves; until then the listing payload's own price renders immediately.
  const displayPrice = fixedPrice || shopifyLivePrice || pricingVariant?.price_breakup?.total || pricingVariant?.price || product.price_breakup?.total || product.price;
  const displayComparePrice = fixedComparePrice || shopifyLiveComparePrice || pricingVariant?.compare_price || pricingVariant?.compareAtPrice || product.compare_price || product.compareAtPrice;
  const discountPercent = useMemo(() => {
    if (!displayComparePrice || displayComparePrice <= displayPrice) return 0;
    return Math.round(((displayComparePrice - displayPrice) / displayComparePrice) * 100);
  }, [displayPrice, displayComparePrice]);

  const isVariantInStock = useMemo(() => {
    if (currentVariant) {
      return (
        currentVariant.inStock === true ||
        currentVariant.inStock === "true" ||
        (currentVariant.inventoryQuantity !== undefined && currentVariant.inventoryQuantity > 0)
      );
    }
    if (product?.variants && product.variants.length > 0) {
      return product.variants.some(
        (v) => v.inStock === true || v.inStock === "true" || (v.inventoryQuantity !== undefined && v.inventoryQuantity > 0)
      );
    }
    return Boolean(product?.inStock);
  }, [currentVariant, product.variants, product.inStock]);

  const displayLabels = useMemo(() => {
    const tags = Array.isArray(product?.tags)
      ? product.tags
      : (typeof product?.tags === "string" ? product.tags.split(",").map(t => t.trim()) : []);
    const lowerTags = tags.map(t => String(t).toLowerCase());

    const labels = [];
    if (product?.label) labels.push(product.label);
    const bestsellerMeta = String(product?.productMetafields?.bestsellers || "").toLowerCase();

    const hasFastShipping = lowerTags.some(t => t.includes("fast shipping") || t.includes("fastshipping"));
    if (hasFastShipping && isVariantInStock) labels.push("Faster Delivery");
    if (lowerTags.some(t => t.includes("best seller") || t.includes("bestseller")) || bestsellerMeta === "bestseller") labels.push("Best Seller");
    if (lowerTags.some(t => t.includes("new arrival") || t === "new" || t.includes("newarrival"))) labels.push("New Arrival");
    if (lowerTags.some(t => t.includes("trending"))) labels.push("Trending");

    return [...new Set(labels)].slice(0, 2);
  }, [product.label, product.tags, product.productMetafields?.bestsellers, isVariantInStock]);

  const [currentLabelIndex, setCurrentLabelIndex] = useState(0);
  // The label we just rotated away from — it lifts out while the next one rises in.
  // Anything that is neither active nor exiting is parked below, ready for its turn.
  const [exitingLabelIndex, setExitingLabelIndex] = useState(-1);
  useEffect(() => {
    if (displayLabels.length <= 1) {
      setCurrentLabelIndex(0);
      setExitingLabelIndex(-1);
      return;
    }
    let resetTimer;
    let index = 0;
    const interval = setInterval(() => {
      const outgoing = index;
      index = (index + 1) % displayLabels.length;
      setExitingLabelIndex(outgoing);
      setCurrentLabelIndex(index);
      // Once the exit has played out, park the spent label back BELOW the flag. The
      // idle state is untransitioned so the reset is instant and, at opacity 0,
      // invisible. Without it a two-label flag never passes back through idle, so the
      // spent label would still be sitting above when its turn came round again and
      // would drop in from the top instead of rising up.
      // Must outlast --badge-roll-duration in globals.css, or the label snaps back down
      // while it is still visibly rolling out.
      clearTimeout(resetTimer);
      resetTimer = setTimeout(() => setExitingLabelIndex(-1), 760);
    }, 4500);
    return () => {
      clearInterval(interval);
      clearTimeout(resetTimer);
    };
  }, [displayLabels.length]);


  // Memoised on what actually changes the list, and both reasons are
  // load-bearing. The effect below resets the carousel whenever this array's
  // identity changes — recomputed every render, it dragged the shopper back to
  // the first slide each time a live price or a review count landed, which also
  // made the model shot behind slide 1 nearly unreachable. And the lookup now
  // walks every alt code against every image, once per tile in a grid of 25.
  // Keyed on the fields the lookup actually reads, not on `product` itself: the
  // collection grid passes `{ ...prod, selectedColor }` whenever a colour
  // filter is on, so the object is a new reference every render while the arrays
  // inside it are not.
  const galleryImages = useMemo(
    () => getImagesForBase(product, activeBase),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [product.images, product.variants, product.image, product.title, activeBase]
  );
  // What the carousel actually shows: the images, with the video as the SECOND
  // slide. Not first — slide 0 is the tile's face in the grid and the thumbnail
  // every payload sends — but the very first swipe, so it is found by anyone
  // who looks past the cover rather than parked behind a dozen photos.
  const slides = useMemo(() => {
    const images = galleryImages.map((image) => ({ kind: "image", image }));
    if (!videoUrl) return images;
    return [...images.slice(0, 1), { kind: "video", url: videoUrl }, ...images.slice(1)];
  }, [galleryImages, videoUrl]);

  const swiperId = `card-swiper-${String(product.id || product.shopifyId || product.handle).replace(/[^a-zA-Z0-9]/g, "")}`;
  const swiperRef = useRef(null);
  const [activeSlide, setActiveSlide] = useState(0);

  // Back to the first slide whenever the slides change. The index is reset
  // during render (state following a prop); the swiper, being outside React,
  // is moved in the effect.
  const [prevSlides, setPrevSlides] = useState(slides);
  if (slides !== prevSlides) {
    setPrevSlides(slides);
    setActiveSlide(0);
  }
  useEffect(() => {
    if (swiperRef.current && !swiperRef.current.destroyed) {
      swiperRef.current.slideTo(0, 0);
    }
  }, [slides]);

  const prevImageBtnRef = useRef(null);
  const nextImageBtnRef = useRef(null);

  const fetchSimilar = async () => {
    if (similarProducts.length > 0) { setShowSimilar(true); return; }
    setLoadingSimilar(true);
    setShowSimilar(true);
    try {
      // Same products the PDP shows under "From the Same Collection" for this
      // product (the custom.from_the_same_collection_headless metafield, with
      // the legacy matching_product fallback) — see lib/sameCollection.js.
      let products = await fetchSameCollectionProducts(product.shopifyId || product.id);

      // Products without that metafield keep the previous behaviour: Shopify's
      // related recommendations, then a product-type search.
      if (products.length === 0) {
        const data = await apiFetch(`/api/products/related?handle=${product.handle}`);
        // Priority: complementaryProducts > matchingProducts > products
        products = data.complementaryProducts || data.matchingProducts || data.products || [];
      }

      // Fallback: If no related products found, use search API based on product type
      if (products.length === 0 && (product.type || product.category)) {
        const query = product.type || product.category;
        const searchData = await apiFetch(`/api/products/search?q=${encodeURIComponent(query)}&limit=11`);
        products = searchData.products || [];
      }

      setSimilarProducts(products.filter(p => p.handle !== product.handle));
    } catch (e) { console.error("Failed to fetch similar products", e); } finally { setLoadingSimilar(false); }
  };

  useEffect(() => {
    if (showSimilar) document.body.style.overflow = "hidden";
    else document.body.style.overflow = "unset";
    return () => { document.body.style.overflow = "unset"; };
  }, [showSimilar]);

  const handleProductClick = useCallback(() => {
    const currentOrigin = typeof window !== 'undefined' ? window.location.origin : "";
    if (collectionHandle) dispatch(setCollectionContext(collectionHandle));
    const clickData = {
      productId: String(getNumericId(product.shopifyId || product.id)),
      variantId: String(getNumericId(currentVariant?.id || currentVariant?.shopifyId)),
      sku: currentVariant?.sku || "",
      productName: product.title,
      productType: product.type || "",
      category: product.category || product.type || "",
      productUrl: `${currentOrigin}/products/${product.handle}`,
      thumbnailImage: galleryImages?.[0]?.url || product.image?.url || "",
      purity: currentVariant?.metafields?.metal_purity || "",
      price: String(Number(displayPrice || 0)),
      offerPrice: String(Number(displayComparePrice || displayPrice || 0)),
    };
    if (index !== undefined && index !== null && index !== "") clickData.indexPosition = String(index);
    pushProductClick(clickData);
    
    // Track search analytics
    trackSearchProductClick(String(getNumericId(product.shopifyId || product.id)), index || 0);

    if (promoClickMeta) {
      const variantPromoId = String(getNumericId(currentVariant?.id || currentVariant?.shopifyId));
      pushPromoClick({
        creative_name: promoClickMeta.creative_name,
        location_id: promoClickMeta.location_id,
        promo_id: promoClickMeta.promoIdFromVariant ? variantPromoId : promoClickMeta.promo_id,
        promo_name: product.title,
      });
    }
  }, [product, currentVariant, galleryImages, displayPrice, displayComparePrice, index, collectionHandle, dispatch, promoClickMeta]);

  const productOffers = useMemo(() => {
    const offers = [];

    // 1. Direct fields
    if (product.diamondDiscount > 0) offers.push(`${product.diamondDiscount}% OFF on Diamonds`);
    if (product.makingDiscount > 0) offers.push(`${product.makingDiscount}% OFF on Making Charges`);

    // 2. Variants (common in collection API)
    if (product.variants?.length > 0) {
      const v = product.variants[0];
      if (v.diamondDiscount > 0) offers.push(`${v.diamondDiscount}% OFF on Diamonds`);
      if (v.makingDiscount > 0) offers.push(`${v.makingDiscount}% OFF on Making Charges`);
    }

    // 3. Price breakup
    const breakup = currentVariant?.price_breakup || product.price_breakup;
    if (breakup) {
      if (breakup.diamond?.discount_percent > 0) offers.push(`${breakup.diamond.discount_percent}% OFF on Diamonds`);
      if (breakup.making_charges?.discount_percent > 0) offers.push(`${breakup.making_charges.discount_percent}% OFF on Making Charges`);
    }

    // 4. Tags
    const tags = Array.isArray(product.tags) ? product.tags : [];
    tags.forEach(tag => {
      const lowerTag = tag.toLowerCase();
      if (lowerTag.includes("off on making charges") || lowerTag.includes("off on diamonds")) {
        offers.push(tag);
      }
    });

    return [...new Set(offers)];
  }, [product, currentVariant]);

  // What the deals pill shows. The diamond / making-charges offers where the
  // piece has them; otherwise the overall discount, phrased and styled like
  // them ("13% OFF On Product") so every card carries the same green pill.
  // Never both: an overall % beside a component % reads as two competing
  // discounts.
  const dealLabels = useMemo(() => {
    if (productOffers.length > 0) return productOffers;
    return discountPercent > 0 ? [`${discountPercent}% OFF On Product`] : [];
  }, [productOffers, discountPercent]);

  return (
    <>
      {/* Fills its grid cell, and the details column takes whatever height is
          left, so the CTA row can sit on the bottom edge: cards in one row then
          line their buttons up even when only some of them carry an offer pill
          (or a price that wraps). The slack lands above the buttons, and only in
          rows that mix the two — a row with no offers stays compact. */}
      <div className="h-full">
        <div className="group/card h-full flex flex-col gap-4">
          <div className="relative aspect-square w-full bg-[#fafafa] overflow-hidden">
            <Link href={`/products/${product.handle}`} prefetch={false} className="block w-full h-full mix-blend-multiply cursor-pointer" onClick={handleProductClick}>
              {slides.length > 0 ? (
                <Swiper
                  spaceBetween={0}
                  loop={slides.length > 1}
                  slidesPerView={1}
                  nested={true}
                  touchStartPreventDefault={false}
                  modules={[Navigation, Pagination]}
                  pagination={slides.length > 1 ? { type: 'progressbar', el: `.pagination-${swiperId}` } : false}
                  navigation={{
                    prevEl: `.custom-prev-${swiperId}`,
                    nextEl: `.custom-next-${swiperId}`,
                  }}
                  onSwiper={(swiper) => { swiperRef.current = swiper; }}
                  onSlideChange={(swiper) => setActiveSlide(swiper.realIndex)}
                  className="w-full h-full custom-product-swiper"
                >
                  {slides.map((slide, idx) => {
                    if (slide.kind === "video") {
                      return (
                        <SwiperSlide key={`video-${idx}`}>
                          <CardVideoSlide src={slide.url} poster={galleryImages[0]?.url} active={activeSlide === idx} />
                        </SwiperSlide>
                      );
                    }
                    const { image } = slide;
                    const handleWords = product?.handle?.toLowerCase().split("-") || [];
                    const targetKeywords = ['rings', 'ring', 'earrings', 'earring', 'nosepin', 'nose', 'band', 'bali', 'stud'];
                    const hasMatchingWord = handleWords.some(word => targetKeywords.includes(word));
                    const shouldZoom = isMobile && hasMatchingWord;

                    return (
                      <SwiperSlide key={`${image.url}-${idx}`}>
                        {/* overflow-hidden keeps the 130% zoomed image contained inside the slide */}
                        <div className="relative w-full h-full overflow-hidden rounded-sm">
                          <LazyImage
                            src={formatCdnUrl(image.url)}
                            alt={image.alt || product.title}
                            fill
                            priority={idx === 0 && priority}
                            sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
                            className={`object-contain transition-all duration-300 ${shouldZoom ? 'scale-[1.30]' : 'lg:scale-100'
                              }`}
                          />
                        </div>
                      </SwiperSlide>
                    );
                  })}
                  {slides.length > 1 && <div className={`pagination-${swiperId} swiper-pagination bottom-0!`} />}
                </Swiper>
              ) : <div className="w-full h-full flex items-center justify-center text-zinc-400">No Image</div>}
            </Link>

            {/* Recently Viewed Hover Overlay */}
            {!disableLastViewed && isRecentlyViewed && (
              <div className="absolute inset-0 bg-black/60 z-20 flex items-center justify-center pointer-events-none rounded-sm opacity-100 group-hover/card:opacity-0 transition-opacity duration-300">
                <span className="text-white font-figtree font-semibold text-xs sm:text-sm tracking-widest uppercase">
                  LAST VIEWED
                </span>
              </div>
            )}

            {/* Labels - Top Left. A corner flag: flush to the card's left edge, rounded on
                the outer edge only. Best Seller uses the #B77767 brand tone; others stay beige.

                Vertical roll: on a swap the outgoing label travels up and out while the
                incoming one arrives from below, the two moving in lockstep one line-height
                apart. Clipped to the flag — the Figma prototype lets the departing label
                spill outside the pill, but this flag sits at the very top-left of the card,
                so an unclipped label escapes the card (and the viewport) instead of reading
                as an overshoot. The roll happens inside the box.

                Every label stays mounted stacked in one grid cell, so the flag is always as
                wide as the WIDEST label and never resizes between tags. Shorter labels are
                centred in that fixed box rather than left-aligned, so the slack sits evenly
                on both sides instead of pooling on the right.

                Only the BACKGROUND crosses between beige and brown. Each label keeps its own
                text colour for its whole life, so a departing label just fades — it does not
                also wash from black through grey to white on its way out, which is what made
                the swap read as a jolt rather than a fade. Matches the Figma, where the
                exiting dark label stays dark against the incoming brown.

                The brown is a separate layer that fades in over the beige rather than the
                flag animating background-color. background-color repaints on the main thread
                every frame, and a full grid swaps every badge at once — as an opacity fade
                this runs on the compositor instead. */}
            {displayLabels.length > 0 && (() => {
              const activeIndex = currentLabelIndex % displayLabels.length;
              const isAccent = (l) => l === "Best Seller" || l === "Extra 3% OFF" || l === "Eterna";
              return (
                <div
                  className="product-badge-flag absolute top-0 lg:top-3 left-0 z-10 h-6 lg:h-7 overflow-hidden rounded-l-none rounded-r-card flex items-center bg-[#F1E4D1]"
                >
                  <span className="product-badge-accent" data-on={isAccent(displayLabels[activeIndex]) ? "true" : "false"} aria-hidden="true" />
                  <span className="relative z-10 grid items-center">
                    {displayLabels.map((label, i) => {
                      const state = i === activeIndex ? "active" : i === exitingLabelIndex ? "exit" : "idle";
                      return (
                        <span
                          key={label}
                          data-state={state}
                          aria-hidden={state === "active" ? undefined : "true"}
                          className={`product-badge-item col-start-1 row-start-1 justify-self-center block font-figtree font-semibold text-xs lg:text-sm leading-[1.6] tracking-normal px-3 capitalize whitespace-nowrap ${isAccent(label) ? "text-white" : "text-black"}`}
                        >
                          {label}
                        </span>
                      );
                    })}
                  </span>
                </div>
              );
            })()}

            {/* View Similar - Bottom Right */}
            {hasSimilar && (
              <div className="absolute bottom-4 right-2 lg:right-4 z-10">
                <Drawer open={showSimilar} onOpenChange={setShowSimilar}>
                  <DrawerTrigger asChild>
                    <button onClick={(e) => {
                      e.preventDefault();
                      const path = typeof window !== "undefined" ? window.location.pathname : "";
                      pushPromoClick({
                        creative_name: "View SImilar Button",
                        promo_id: product?.title || "",
                        location_id: path === "/" ? "homepage" : path.startsWith("/products/") ? "pdp" : path.startsWith("/collections/") ? "plp" : "inner pages",
                      });
                      fetchSimilar();
                    }} className="w-6 h-6 lg:w-8 lg:h-8 flex items-center justify-center rounded-full bg-white/90 backdrop-blur-sm border border-zinc-200 text-zinc-900 shadow-sm hover:bg-black hover:text-white transition-all duration-300 cursor-pointer">
                      <svg width="34" height="34" viewBox="0 0 34 34" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-full h-full">
                        <path d="M11.4326 10.4118C11.4298 10.2235 11.5017 10.0417 11.6326 9.90627C11.7635 9.77087 11.9427 9.69288 12.131 9.6894L21.4662 9.52505C21.6549 9.5214 21.8372 9.59284 21.9732 9.72366C22.1093 9.85448 22.1877 10.034 22.1914 10.2226L22.4237 23.5881C22.4267 23.7767 22.3547 23.9588 22.2235 24.0943C22.0922 24.2299 21.9126 24.3078 21.7239 24.3109L12.3888 24.4752C12.2003 24.4785 12.0182 24.4068 11.8825 24.2759C11.7468 24.1451 11.6685 23.9657 11.6649 23.7772L11.4326 10.4118Z" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                        <path d="M11.5359 11.5298L6.05221 12.9991C5.89154 13.0422 5.75454 13.1473 5.67127 13.2913C5.58799 13.4353 5.56526 13.6064 5.60805 13.7672L8.65898 25.1599C8.70233 25.3206 8.80772 25.4575 8.95198 25.5406C9.09625 25.6236 9.26758 25.646 9.42833 25.6027L13.8273 24.424" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                        <path d="M22.4641 11.5298L27.9478 12.9991C28.1085 13.0422 28.2455 13.1473 28.3287 13.2913C28.412 13.4353 28.4347 13.6064 28.3919 13.7672L25.341 25.1599C25.2977 25.3206 25.1923 25.4575 25.048 25.5406C24.9038 25.6236 24.7324 25.646 24.5717 25.6027L19.8202 24.3296" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                      </svg>
                    </button>
                  </DrawerTrigger>
                  <DrawerContent className="max-h-[90vh] h-[90vh] bg-white rounded-t-[20px] flex flex-col">
                    <div className="mx-auto w-full flex flex-col h-full overflow-hidden">
                      <DrawerHeader className="px-10 py-6 flex flex-row items-center justify-between border-b border-zinc-100 shrink-0">
                        <DrawerTitle className="text-xl font-medium text-black uppercase">VIEW SIMILAR</DrawerTitle>
                        <DrawerClose asChild><button className="text-zinc-400 hover:text-black p-1 cursor-pointer"><X size={22} /></button></DrawerClose>
                      </DrawerHeader>
                      <div className="sm:px-10 sm:py-10 px-5 py-5 overflow-y-auto flex-1">
                        {loadingSimilar ? <div className="flex flex-col items-center justify-center py-20 gap-4"><Loader2 className="animate-spin text-zinc-400" size={40} /><p className="text-sm font-bold uppercase tracking-widest text-zinc-400">Searching matching designs...</p></div> :
                          similarProducts.length > 0 ? (
                            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-x-8 gap-y-12 pb-10">
                              {similarProducts.slice(0, 10).map((item) => (
                                <div key={item.id} className="space-y-4">
                                  <Link href={`/products/${item.handle}`} prefetch={false} onClick={() => setShowSimilar(false)} className="block space-y-4 group cursor-pointer">
                                    <div className="aspect-square relative rounded-md bg-[#F9F9F9] overflow-hidden">
                                      <LazyImage src={item.image} alt={item.title} fill className="object-contain transition-transform duration-500 group-hover:scale-105 mix-blend-multiply" />
                                      {item.media?.some(m => m.type === "VIDEO" || m.type === "EXTERNAL_VIDEO") && (
                                        <button
                                          onClick={(e) => {
                                            e.preventDefault();
                                            const vMedia = item.media.find(m => m.type === "VIDEO" || m.type === "EXTERNAL_VIDEO");
                                            if (vMedia) onVideoPlay?.(vMedia, item.title);
                                          }}
                                          className="absolute bottom-2 left-2 z-10 w-7 h-7 flex items-center justify-center rounded-full bg-white/90 backdrop-blur-sm border border-zinc-200 text-zinc-900 shadow-sm hover:bg-black hover:text-white transition-all duration-300 cursor-pointer"
                                        >
                                          <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg" className="w-3.5 h-3.5 ml-0.5">
                                            <path d="M7 6V18L19 12L7 6Z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                                          </svg>
                                        </button>
                                      )}
                                    </div>
                                    <div className="space-y-2">
                                      <h4 className="text-[13px] font-normal text-zinc-900 line-clamp-1">{item.title}</h4>
                                      <div className="flex items-center gap-2">
                                        <p className="text-[14px] font-bold text-black">₹{formatPrice(item.price)}</p>
                                        {(Number(item.compare_price || item.compareAtPrice || 0) > Number(item.price || 0)) && (
                                          <p className="text-[12px] text-zinc-400 line-through">₹{formatPrice(item.compare_price || item.compareAtPrice)}</p>
                                        )}
                                      </div>
                                      <div className="flex items-center gap-1 group/link"><span className="text-[10px] font-bold text-zinc-900 uppercase tracking-widest border-b border-zinc-200 group-hover/link:border-black transition-colors">VIEW DETAILS</span><ChevronRight size={10} /></div>
                                    </div>
                                  </Link>
                                </div>
                              ))}
                            </div>
                          ) : <div className="flex flex-col items-center justify-center py-20 text-center gap-4"><div className="w-16 h-16 bg-zinc-50 rounded-full flex items-center justify-center"><Copy className="text-zinc-300" size={30} /></div><p className="font-bold text-zinc-500 uppercase tracking-widest text-sm">No similar items found.</p></div>
                        }
                      </div>
                    </div>
                  </DrawerContent>
                </Drawer>
              </div>
            )}

            {/* Rating - Bottom Left. Where the video button used to sit: the video is
                a slide of its own now, and the rating moved up out of the row the
                colour swatches shared, which is gone. One star and the average —
                the count and the five-star strip are the PDP's job. */}
            {(reviewStats?.count || 0) > 0 && (
              <div className="absolute bottom-4 left-2 lg:left-4 z-10 h-6 lg:h-8 px-2 lg:px-2.5 flex items-center gap-1 rounded-full bg-white/90 backdrop-blur-sm border border-zinc-200 shadow-sm pointer-events-none">
                <Star size={12} fill="currentColor" className="text-amber-400 shrink-0 lg:w-3.5 lg:h-3.5" />
                <span className="font-figtree text-xs lg:text-sm font-semibold leading-none text-black">
                  {Number(reviewStats.average || 0).toFixed(1)}
                </span>
              </div>
            )}

            {/* Wishlist - Top Right */}
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                const handleWishlistToggle = async () => {
                  setIsWishlistAnimating(true);
                  try {
                    const currentOrigin = typeof window !== 'undefined' ? window.location.origin : "";
                    const thumbnailImage = galleryImages?.[0]?.url || product.image?.url || "";
                    const commonTrackingData = getStandardWishlistPayload(product, currentVariant, currentOrigin, thumbnailImage);
                    if (isWishlisted) {
                      if (user?.id) await dispatch(removeWishlistItem(productId)).unwrap();
                      else dispatch(removeGuestWishlistItem(productId));
                      pushRemoveFromWishlist(commonTrackingData); toast.error("Removed from wishlist", { icon: <Check className="w-4 h-4" /> });
                    } else {
                      const payload = { productId, productHandle, title: product.title, image: thumbnailImage, price: displayPrice, comparePrice: displayComparePrice || "", reviews: product.reviews || null, hasVideo: Boolean(videoUrl), hasSimilar: Boolean(product.handle), variantId: String(getNumericId(currentVariant?.id || currentVariant?.shopifyId)), size: currentVariant?.size || "", color: currentVariant?.color || currentVariant?.title || "" };
                      if (user?.id) await dispatch(addWishlistItem(payload)).unwrap();
                      else {
                        dispatch(addGuestWishlistItem(payload));
                        dispatch(openAuthModal());
                      }
                      pushAddToWishlist(commonTrackingData); toast.success("Saved to wishlist");
                    }
                  } catch (err) { toast.error(err.message || "Wishlist update failed"); } finally { setTimeout(() => setIsWishlistAnimating(false), 250); }
                };
                handleWishlistToggle();
              }}
              className={`absolute top-0 right-1 lg:top-2 lg:right-4 z-10 px-1.5 py-1 lg:p-1.5 transition-transform duration-200 cursor-pointer ${isWishlistAnimating ? "scale-110" : ""}`}
            >
              <Heart fill={isWishlisted ? "currentColor" : "none"} className={`${isWishlisted ? "text-rose-500" : "text-black"} stroke-[1.5px] w-5 h-5 lg:w-6 lg:h-6`} />
            </button>

            {slides.length > 1 && (
              <>
                <button
                  ref={prevImageBtnRef}
                  type="button"
                  className={`custom-prev-${swiperId} absolute left-3 top-1/2 -translate-y-1/2 z-10 w-9 h-9 flex items-center justify-center rounded-full bg-white/85 text-black shadow-md opacity-0 group-hover/card:opacity-100 transition-opacity cursor-pointer`}
                >
                  <ChevronLeft size={18} />
                </button>
                <button
                  ref={nextImageBtnRef}
                  type="button"
                  className={`custom-next-${swiperId} absolute right-3 top-1/2 -translate-y-1/2 z-10 w-9 h-9 flex items-center justify-center rounded-full bg-white/85 text-black shadow-md opacity-0 group-hover/card:opacity-100 transition-opacity cursor-pointer`}
                >
                  <ChevronRight size={18} />
                </button>
              </>
            )}
          </div>

          <div className="@container flex-1 flex flex-col gap-1.5 px-1">
            <div className="flex items-center flex-wrap gap-x-2 gap-y-1 font-figtree">
              <p className="text-base lg:text-xl font-bold">₹{formatPrice(displayPrice)}</p>
              {displayComparePrice > displayPrice && <p className="text-[14px] lg:text-base text-[#909090] line-through">₹{formatPrice(displayComparePrice)}</p>}
            </div>

            <div className="flex flex-col items-start gap-0.5">
              <Link href={`/products/${product.handle}`} prefetch={false} onClick={handleProductClick} className="cursor-pointer">
                <h3 className="text-[14px] lg:text-base font-figtree font-[450] leading-[1.6] tracking-normal hover:underline underline-offset-4 hover:text-gray-900 transition-colors line-clamp-1 min-h-5">{product.title}</h3>
              </Link>
            </div>

            {/* Deals row: ONE green pill (see dealLabels). The diamond / making-charges
                offer where the piece has one; otherwise the overall % OFF. Never both — "9% OFF" beside
                "20% OFF On Diamonds" reads as two competing discounts and leaves the
                shopper guessing which one they actually get. Every discounted piece
                has one or the other, so the row is filled on every card, which is
                what keeps the Try At Home buttons level across a grid row.

                Sized by the CARD, not the screen (@container on the column above):
                the same card is ~330px wide in a 3-up grid but ~215px beside the
                filters and ~170px on a phone. The text steps down with it, the icon
                drops under 13rem, and a label that still does not fit truncates
                rather than wrapping the row. */}
            {dealLabels.length > 0 && (
              <div className="flex items-center gap-1.5 min-w-0 mt-1 font-figtree font-semibold text-[10px] @[13rem]:text-[11px] @[19rem]:text-sm leading-[1.4] tracking-normal">
                <div className="min-w-0 inline-flex items-center gap-1 @[19rem]:gap-1.5 text-[#108548] bg-[#F0F9F4] rounded-full px-1.5 @[19rem]:px-3 py-1">
                  <svg viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-4 h-4 @[19rem]:w-5 @[19rem]:h-5 shrink-0 hidden @[13rem]:block">
                    <path d="M8.7583 3.05392C8.91463 2.87933 9.10601 2.73967 9.31996 2.64406C9.53391 2.54844 9.76563 2.49902 9.99997 2.49902C10.2343 2.49902 10.466 2.54844 10.68 2.64406C10.8939 2.73967 11.0853 2.87933 11.2416 3.05392L11.825 3.70558C11.9917 3.89183 12.1982 4.03819 12.4291 4.13383C12.6601 4.22947 12.9096 4.27193 13.1591 4.25808L14.0341 4.20975C14.2682 4.19685 14.5023 4.23346 14.7212 4.31718C14.9402 4.40091 15.139 4.52988 15.3047 4.69566C15.4704 4.86144 15.5992 5.0603 15.6829 5.27927C15.7665 5.49824 15.803 5.73238 15.79 5.96642L15.7416 6.84058C15.7279 7.09003 15.7704 7.33936 15.8661 7.57016C15.9617 7.80095 16.108 8.00729 16.2941 8.17392L16.9458 8.75725C17.1205 8.91358 17.2603 9.10501 17.356 9.31904C17.4517 9.53307 17.5012 9.76488 17.5012 9.99933C17.5012 10.2338 17.4517 10.4656 17.356 10.6796C17.2603 10.8937 17.1205 11.0851 16.9458 11.2414L16.2941 11.8247C16.1079 11.9915 15.9615 12.1979 15.8659 12.4289C15.7703 12.6598 15.7278 12.9093 15.7416 13.1589L15.79 14.0339C15.8029 14.268 15.7663 14.5021 15.6825 14.721C15.5988 14.9399 15.4698 15.1387 15.3041 15.3044C15.1383 15.4701 14.9394 15.599 14.7204 15.6826C14.5015 15.7663 14.2673 15.8028 14.0333 15.7898L13.1591 15.7414C12.9097 15.7277 12.6604 15.7702 12.4296 15.8659C12.1988 15.9615 11.9924 16.1078 11.8258 16.2939L11.2425 16.9456C11.0861 17.1203 10.8947 17.2601 10.6807 17.3558C10.4666 17.4515 10.2348 17.5009 10.0004 17.5009C9.76594 17.5009 9.53412 17.4515 9.32009 17.3558C9.10606 17.2601 8.91463 17.1203 8.7583 16.9456L8.17497 16.2939C8.00825 16.1077 7.80178 15.9613 7.57083 15.8657C7.33989 15.77 7.09038 15.7276 6.8408 15.7414L5.9658 15.7898C5.73177 15.8027 5.49764 15.766 5.27871 15.6823C5.05978 15.5986 4.86098 15.4696 4.69528 15.3038C4.52957 15.1381 4.4007 14.9392 4.31708 14.7202C4.23346 14.5013 4.19696 14.2671 4.20997 14.0331L4.2583 13.1589C4.27203 12.9095 4.2295 12.6601 4.13387 12.4293C4.03823 12.1986 3.89194 11.9922 3.7058 11.8256L3.05414 11.2422C2.87941 11.0859 2.73964 10.8945 2.64394 10.6805C2.54824 10.4664 2.49878 10.2346 2.49878 10.0002C2.49878 9.76572 2.54824 9.5339 2.64394 9.31987C2.73964 9.10584 2.87941 8.91441 3.05414 8.75808L3.7058 8.17475C3.89205 8.00803 4.03841 7.80156 4.13405 7.57061C4.22969 7.33966 4.27215 7.09016 4.2583 6.84058L4.20997 5.96558C4.19719 5.73161 4.23389 5.49758 4.31767 5.27875C4.40145 5.05992 4.53044 4.86122 4.6962 4.69561C4.86197 4.53 5.0608 4.40121 5.2797 4.31763C5.49861 4.23406 5.73268 4.19758 5.96664 4.21058L6.8408 4.25892C7.09025 4.27264 7.33959 4.23011 7.57038 4.13448C7.80117 4.03884 8.00751 3.89255 8.17414 3.70642L8.7583 3.05392Z" stroke="#189351" strokeWidth="1.5" />
                    <path d="M7.91675 7.91602H7.92508V7.92435H7.91675V7.91602ZM12.0834 12.0827H12.0917V12.091H12.0834V12.0827Z" stroke="#189351" strokeWidth="2" strokeLinejoin="round" />
                    <path d="M12.5 7.5L7.5 12.5" stroke="#189351" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  <div className="min-w-0 overflow-hidden">
                    <AnimatePresence mode="wait" initial={false}>
                      <motion.span key={currentLabelIndex % dealLabels.length} initial={{ opacity: 0, y: 2 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -2 }} transition={{ duration: 0.25, ease: "easeInOut" }} className="block capitalize whitespace-nowrap truncate">
                        {dealLabels[currentLabelIndex % dealLabels.length]}
                      </motion.span>
                    </AnimatePresence>
                  </div>
                </div>
              </div>
            )}

            {/* Browsing surfaces opt out: a homepage carousel is there to get the
                shopper INTO a collection, and a booking CTA on every tile competes
                with that. It stays on the collection grid, where they are already
                looking at one piece at a time. */}
            {!disableCtas && (
              <ProductCardCta
                product={product}
                currentVariant={currentVariant}
                inStock={isVariantInStock}
                index={index}
                price={displayPrice}
                comparePrice={displayComparePrice}
                image={galleryImages?.[0]?.url || product.image?.url || ""}
              />
            )}
          </div>
        </div>
      </div>

      <style dangerouslySetInnerHTML={{
        __html: `
        .custom-product-swiper .swiper-button-prev, .custom-product-swiper .swiper-button-next { display: none !important; }
        .custom-product-swiper .swiper-pagination-progressbar { background: rgba(0,0,0,0.05) !important; height: 2px !important; bottom: 0 !important; top: auto !important; }
        .custom-product-swiper .swiper-pagination-progressbar-fill { background: #5A413F !important; }
        @media (min-width: 1024px) { .custom-product-swiper .swiper-pagination { display: none !important; } }
      ` }} />

    </>
  );
};

export default React.memo(ProductCard);
