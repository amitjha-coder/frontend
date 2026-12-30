"use client";

import { useState, useEffect, useLayoutEffect, useRef, Suspense, useCallback, useMemo } from "react";
import Image from "next/image";
import shopifyLoader from "@/utils/shopifyLoader";
import dynamic from "next/dynamic";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";


import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Star, Play, Info, Heart, Store, ChevronRight, Share2, Check, Copy, Loader2, X, ArrowRight, MapPin, Phone, Package, Zap, Send, Truck } from "lucide-react";
import { BadgeCheck } from "lucide-react";
import PriceSavingsDetails from "@/components/product/PriceSavingsDetails";
import ProductAccordion from "@/components/product/ProductAccordion";
import LuxuryMarquee from "@/components/product/LuxuryMarquee";
import ProductStory from "@/components/product/ProductStory";
const OnTheMoveStory = dynamic(() => import("@/components/product/OnTheMoveStory"), { loading: () => <div className="h-20 bg-gray-100 animate-pulse" /> });
const CollectionStory = dynamic(() => import("@/components/product/CollectionStory"), { loading: () => <div className="h-20 bg-gray-100 animate-pulse" /> });
import { asStorePages, storeByHandle } from "@/lib/storeContent";
import { handleFromStoreName, isHeadOffice } from "@/data/stores";
import { useDashboardVariantStock, applyVariantStock, shortStoreName } from "@/hooks/useDashboardVariantStock";
const StoreLocatorSection = dynamic(() => import("@/components/home/StoreLocatorSection"), { loading: () => <div className="h-20 bg-gray-100 animate-pulse" /> });
import { ProductSlider } from "@/components/product/ProductSlider";
// import WearThisWith from "@/components/product/WearThisWith";
import ProductCard from "@/components/product/ProductCard";
import { Separator } from "@/components/ui/separator";
import ProductGallery from "@/components/product/ProductGallery";
import ProductSocialProofBand from "@/components/product/ProductSocialProofBand";
import { Swiper, SwiperSlide } from "swiper/react";
import { Autoplay } from "swiper/modules";
import "swiper/css";
import { toast } from 'react-toastify';
import { apiFetch, fetchVariantPricing, fetchLocalRates } from "@/lib/api";
import DgrpPdpBanner from "@/components/product/dgrp/DgrpPdpBanner";
import DgrpDrawer from "@/components/product/dgrp/DgrpDrawer";
import { motion } from "framer-motion";
import { shopifyStorefrontFetch, toShopifyGid, VARIANT_PRICE_QUERY } from "@/lib/shopify-client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { calculateDistance } from "@/utils/distance";
import { cn, formatDispatchMessage, formatDeliveryEstimate, formatPincodeCity, getShippingDateValue } from "@/lib/utils";
import { useDispatchInfo } from "@/hooks/useDispatchInfo";
import { useExpressDelivery, formatClock } from "@/hooks/useExpressDelivery";
import { useClickpostEdd } from "@/hooks/useClickpostEdd";
import DispatchTooltip from "@/components/common/DispatchTooltip";
import ExpressHurryMessage, { ExpressCountdownSubline } from "@/components/product/ExpressHurryMessage";
import { formatSizeLabel } from "@/lib/metal";
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { SizeGuideSheet } from "@/components/product/SizeGuideSheet";
import { ProductCustomizerMobile } from "@/components/product/ProductCustomizerMobile";
import PdpSubHeader from "@/components/product/PdpSubHeader";
import { useDispatch, useSelector } from "react-redux";
import { addToCart } from "@/redux/features/cart/cartSlice";
import { selectUser, setPincode, selectPincode, openAuthModal } from "@/redux/features/user/userSlice";
import {
  addWishlistItem,
  removeWishlistItem,
  addGuestWishlistItem,
  removeGuestWishlistItem,
  fetchWishlist,
} from "@/redux/features/wishlist/wishlistSlice";
import { addRecentlyViewed, selectRecentlyViewed } from "@/redux/features/recentlyViewed/recentlyViewedSlice";
import AtcBar from "@/components/AtcBar";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { pushProductView, pushAddToCart, pushAddToWishlist, pushRemoveFromWishlist, pushPromoClick, formatGtmPrice, getNumericId, getStandardWishlistPayload, pushToDataLayer } from "@/lib/gtm";
import { g2dFields, getRtgOfferText } from "@/lib/g2dCoupon";
import { trackProductView as trackSearchProductView } from "@/lib/searchAnalytics";
import { sendProductViewWebhook } from "@/lib/headless-webhooks";

import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
  SheetClose,
} from "@/components/ui/sheet";
import { useShareIntent } from "@/hooks/useShareIntent";
import { useAtcLoginGate } from "@/hooks/useAtcLoginGate";
import { loadNectorReviews } from "@/lib/nector";
import OffersStrip from "@/components/product/OffersStrip";
import { OFFER_CATEGORY, getItemOfferCategory } from "@/lib/coupons";

import { Sheet as MobileSheet } from "react-modal-sheet";
import { standardizeKarat, getVariantSelection } from "@/lib/variantSelection";
import { runWhenIdle } from "@/lib/idle";
import { fetchSameCollectionProducts } from "@/lib/sameCollection";

import { Lobster, Yellowtail, Satisfy, ABeeZee } from "next/font/google";
import { productPageUrl as buildProductPageUrl } from "@/lib/siteOrigin";

// Below-the-fold sections and closed-by-default sheets are code-split so the
// above-the-fold PDP chunk stays small. They still server-render (next/dynamic
// default), so nothing leaves the HTML; only the JavaScript loads on demand.
const SectionFallback = () => <div className="h-20 bg-gray-100 animate-pulse" />;
const CustomerReviews = dynamic(() => import("@/components/product/CustomerReviews"), { loading: SectionFallback });
const FAQSection = dynamic(() => import("@/components/product/FAQSection"), { loading: SectionFallback });
const DiamondComparison = dynamic(() => import("@/components/product/DiamondComparison"), { loading: SectionFallback });
const FindLuciraStore = dynamic(() => import("@/components/product/FindLuciraStore").then((m) => m.FindLuciraStore), { loading: SectionFallback });
const JoinLuciraCommunity = dynamic(() => import("@/components/product/JoinLuciraCommunity").then((m) => m.JoinLuciraCommunity), { loading: SectionFallback });
const OurProcess = dynamic(() => import("@/components/product/OurProcess"), { loading: SectionFallback });
const CategorySlider = dynamic(() => import("@/components/product/CategorySlider"), { loading: SectionFallback });
const ExploreRange = dynamic(() => import("../home/ExploreRange"), { loading: SectionFallback });
const StyledByLucira = dynamic(() => import("../home/StyledByLucira"), { loading: SectionFallback });
const StyledByLuciraCollection = dynamic(() => import("../home/StyledByLuciraCollection"), { loading: SectionFallback });
// Sheets render nothing until opened, so no placeholder.
const PdpInfoSheet = dynamic(() => import("@/components/product/PdpInfoSheet"), { loading: () => null });
const ShareIntentSheet = dynamic(() => import("@/components/product/ShareIntentSheet"), { loading: () => null });

const lobster = Lobster({
  subsets: ["latin"],
  weight: ["400"],
  variable: "--font-lobster",
  display: "swap",
  preload: false,
});

const yellowtail = Yellowtail({
  subsets: ["latin"],
  weight: ["400"],
  variable: "--font-yellowtail",
  display: "swap",
  preload: false,
});

const satisfy = Satisfy({
  subsets: ["latin"],
  weight: ["400"],
  variable: "--font-satisfy",
  display: "swap",
  preload: false,
});

const abeezee = ABeeZee({
  subsets: ["latin"],
  weight: ["400"],
  variable: "--font-abeezee",
  display: "swap",
  preload: false,
});

const USER_PINCODE_COOKIE = "user_pincode";

async function fetchPincodeFromCoordinates(latitude, longitude) {
  const params = new URLSearchParams({
    format: "jsonv2",
    lat: String(latitude),
    lon: String(longitude),
    zoom: "18",
    addressdetails: "1",
  });

  const response = await fetch(`https://nominatim.openstreetmap.org/reverse?${params.toString()}`);
  if (!response.ok) return "";

  const data = await response.json();
  return String(data?.address?.postcode || "").match(/\b\d{6}\b/)?.[0] || "";
}

function getCookieValue(name) {
  if (typeof document === "undefined") return "";

  const value = document.cookie
    .split("; ")
    .find((row) => row.startsWith(`${name}=`));

  return value ? decodeURIComponent(value.split("=").slice(1).join("=")) : "";
}

let activeScrollRaf = null;
let activeCancelCleanup = null;

const handleSafeScroll = (elementRef) => {
  const el = elementRef?.current;
  if (!el) return;

  if (activeCancelCleanup) {
    activeCancelCleanup();
  }
  if (activeScrollRaf) {
    cancelAnimationFrame(activeScrollRaf);
    activeScrollRaf = null;
  }

  const isDesktop = typeof window !== "undefined" && window.innerWidth >= 1024;
  let offset = 80;

  if (!isDesktop) {
    const header = document.querySelector("header");
    const subHeader = document.getElementById("pdp-sub-header");

    const headerBottom = header
      ? (window.scrollY > 40 ? header.getBoundingClientRect().bottom : Math.max(56, header.offsetHeight - 40))
      : 64;

    const subHeaderHeight = subHeader?.offsetHeight || 48;
    const scrollPadding = 28;
    offset = headerBottom + subHeaderHeight + scrollPadding;
  } else {
    // On Desktop, once scrolled past 120px, the header collapses to the compact sticky Navbar (~50px).
    // Using a fixed 80px (56px navbar + 24px breathing room) avoids computing against the 186px expanded header.
    offset = 80;
  }

  const startY = window.scrollY;
  const getTargetY = () => Math.max(0, el.getBoundingClientRect().top + window.scrollY - offset);
  let targetY = getTargetY();

  if (Math.abs(targetY - startY) < 5) return;

  const duration = Math.min(800, Math.max(400, Math.abs(targetY - startY) * 0.45));
  const startTime = performance.now();
  const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);

  let isCancelled = false;
  const cancelEvents = ["wheel", "touchmove"];
  const onCancel = () => {
    isCancelled = true;
    cleanup();
  };
  const cleanup = () => {
    cancelEvents.forEach((ev) => window.removeEventListener(ev, onCancel));
    if (activeCancelCleanup === cleanup) activeCancelCleanup = null;
    if (activeScrollRaf) {
      cancelAnimationFrame(activeScrollRaf);
      activeScrollRaf = null;
    }
  };
  activeCancelCleanup = cleanup;
  cancelEvents.forEach((ev) => window.addEventListener(ev, onCancel, { passive: true }));

  const step = (now) => {
    if (isCancelled) return;
    const elapsed = now - startTime;
    const progress = Math.min(1, elapsed / duration);

    // Dynamically adapt to layout shifts / header collapse as the page scrolls
    if (progress > 0.4) {
      targetY = getTargetY();
    }

    const currentY = startY + (targetY - startY) * easeOutCubic(progress);
    window.scrollTo(0, currentY);

    if (progress < 1) {
      activeScrollRaf = requestAnimationFrame(step);
    } else {
      window.scrollTo(0, getTargetY());
      cleanup();
    }
  };

  activeScrollRaf = requestAnimationFrame(step);
};

// Force en-IN formatting to be consistent across environments
const formatPrice = (num) => {
  if (num === null || num === undefined) return "0";
  // Convert to absolute integer to avoid any .00 trailing
  const val = Math.round(Number(num));
  return new Intl.NumberFormat("en-IN", {
    maximumFractionDigits: 0,
    minimumFractionDigits: 0
  }).format(val);
};

// Helper to ensure image src is a valid string URL
const getValidSrc = (src, fallback = "/images/product/1.jpg") => {
  if (typeof src === 'string' && src.trim() !== '') return src;
  if (src && typeof src === 'object' && src.url) return src.url;
  return fallback;
};

const getBaseColor = (color = "") => {
  const normalized = String(color).toLowerCase();
  if (normalized.includes("white") && normalized.includes("yellow")) return "white-yellow";
  if (normalized.includes("white") && normalized.includes("rose")) return "white-rose";
  if (normalized.includes("rose")) return "rose";
  if (normalized.includes("white") || normalized.includes("silver") || normalized.includes("platinum")) return "white";
  if (normalized.includes("yellow") || normalized.includes("gold")) return "yellow";
  return "";
};

const getColorSpecificImage = (product, colorName) => {
  if (!product?.media || product.media.length === 0) return null;
  const baseColor = getBaseColor(colorName);
  if (!baseColor) return null;

  const colorTerms = ["yellow", "white", "rose"];

  // Logic similar to ProductGallery: find image matching color base and not mentioning others
  return product.media.find(m => {
    if (m.type !== "IMAGE") return false;
    const alt = (m.alt || "").toLowerCase();
    if (baseColor === "white-yellow") {
      return (alt.includes("white") && alt.includes("yellow")) || (alt.includes("yellow") && !alt.includes("rose"));
    }
    if (baseColor === "white-rose") {
      return (alt.includes("white") && alt.includes("rose")) || (alt.includes("rose") && !alt.includes("yellow"));
    }
    const mentionsOtherColor = colorTerms.some(c => c !== baseColor && alt.includes(c));
    return alt.includes(baseColor) || !mentionsOtherColor;
  });
};

const parseOrnaverseComponent = (val) => {
  if (!val) return null;
  try {
    return JSON.parse(val);
  } catch (e) {
    return null;
  }
};

const mapShapeCode = (code) => {
  if (!code || code === "NA") return null;
  const maps = {
    "PR": "Princess",
    "RD": "Round",
    "MQ": "Marquise",
    "OV": "Oval",
    "PE": "Pear",
    "EM": "Emerald",
    "CU": "Cushion",
    "HE": "Heart",
    "RA": "Radiant",
    "AS": "Asscher"
  };
  return maps[code.toUpperCase()] || code;
};

const getStoreDisplayName = (name) => {
  if (!name) return "";
  if (name.includes("Divinecarat")) return "Head Office";
  if (name === "BO1") return "Borivali";
  if (name === "CS1") return "Chembur";
  if (name === "PS1") return "Pune";
  if (name === "NOS18") return "Noida";
  return name;
};

const EMPTY_SEARCH_PARAMS = new URLSearchParams();

function ProductPageView({
  product: shopifyProduct,
  complementaryProducts: initialComplementaryProducts = [],
  matchingProducts: initialMatchingProducts = [],
  // Dashboard-managed store content for the "Visit Lucira Store Near You"
  // section below the product. Falls back to the baked-in defaults when absent.
  storePages = null,
  searchParams = EMPTY_SEARCH_PARAMS,
}) {
  const router = useRouter();
  const variantIdFromUrl = searchParams.get("variant");
  // In-hand stock from the dashboard database (store_inventory). `?store=<handle>`
  // (links from a store page) limits stock to that store. Off → Shopify as before.
  const storeHandleFromUrl = (searchParams.get("store") || "").trim().toLowerCase();
  const variantStock = useDashboardVariantStock(shopifyProduct, storeHandleFromUrl);
  const product = useMemo(() => applyVariantStock(shopifyProduct, variantStock), [shopifyProduct, variantStock]);
  const dashboardStock = variantStock.data; // null when the switch is off or the dashboard is unreachable
  const stockLoading = variantStock.status === "loading";
  const collectionContext = useSelector((state) => state.user.collectionContext);
  const dispatch = useDispatch();
  const requireLoginForCart = useAtcLoginGate();
  // Points at the newest handleAddToCart so the post-login add sees the
  // logged-in user and whatever variant is selected by then.
  const handleAddToCartRef = useRef(null);
  useEffect(() => {
    window.__LUCIRA_PRODUCT__ = product;
    return () => {
      delete window.__LUCIRA_PRODUCT__;
    };
  }, [product]);

  const user = useSelector(selectUser);
  const isMobile = useMediaQuery("(max-width: 1023px)");
  // Dispatch copy, cutoff and countdown all come from the dashboard's Dispatch Settings.
  const { config: dispatchConfig, getDispatch } = useDispatchInfo();
  const wishlistItems = useSelector((state) => state.wishlist.items);
  const guestWishlistItems = useSelector((state) => state.wishlist.guestItems);
  const [addingToCart, setAddingToCart] = useState(false);
  const [wishlistLoading, setWishlistLoading] = useState(false);
  const [showTopAtc, setShowTopAtc] = useState(false);
  const [showBottomAtc, setShowBottomAtc] = useState(true);
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  useLayoutEffect(() => {
    // Force scroll to top synchronously before paint to avoid visual jumping on iOS
    window.scrollTo(0, 0);
  }, []);

  const mainAtcRef = useRef(null);
  const productDetailsRef = useRef(null);
  const reviewsRef = useRef(null);

  // Anchors for the mobile PDP subheader nav (Customize / Delivery / Details / Reviews)
  const customizeRef = useRef(null);
  const deliveryRef = useRef(null);
  const detailsSectionRef = useRef(null);

  const hasFiredProductView = useRef(false);
  const previousVariantId = useRef(null);
  const hasFiredPincodePromo = useRef(false);

  const [engraving, setEngraving] = useState("");
  const [engravingFont, setEngravingFont] = useState("Lobster");
  const [isEngravingDrawerOpen, setIsEngravingDrawerOpen] = useState(false);
  const [savedEngraving, setSavedEngraving] = useState({ text: "", font: "" });
  const engravingInputRef = useRef(null);

  const [giftText, setGiftText] = useState("");
  const [activePromoSlide, setActivePromoSlide] = useState(1);
  const [showSimilar, setShowSimilar] = useState(false);
  const [similarProducts, setSimilarProducts] = useState([]);
  const [loadingSimilar, setLoadingSimilar] = useState(false);
  const [complementaryProducts, setComplementaryProducts] = useState(initialComplementaryProducts);
  const [matchingProducts, setMatchingProducts] = useState(initialMatchingProducts);
  const [youMayAlsoLikeProducts, setYouMayAlsoLikeProducts] = useState([]);

  const [activeInfoSheet, setActiveInfoSheet] = useState(null);
  const [allStores, setAllStores] = useState([]);
  const [isStoreDrawerOpen, setIsStoreDrawerOpen] = useState(false);

  const [reviewStats, setReviewStats] = useState({
    average: product.reviews?.average || product.reviewStats?.average || 0,
    count: product.reviews?.count || product.reviewStats?.count || 0,
  });

  const [matchedCollectionTag, setMatchedCollectionTag] = useState(null);
  const [isDgrpDrawerOpen, setIsDgrpDrawerOpen] = useState(false);
  const [liveGoldRate, setLiveGoldRate] = useState(15802);

  useEffect(() => {
    fetchLocalRates()
      .then((rates) => {
        if (rates?.gold_price_24k) {
          setLiveGoldRate(Number(rates.gold_price_24k) || 15802);
        }
      })
      .catch((err) => console.error("Failed to load local gold rates:", err));
  }, []);

  // Full dashboard list, passed to StyledByLuciraCollection so it doesn't
  // request the same endpoint a second time with ?collection=.
  const [styledCollectionVideos, setStyledCollectionVideos] = useState(null);

  useEffect(() => {
    const checkStyledCollections = async () => {
      try {
        const data = await apiFetch('/api/styled-videos-collection');
        if (data.success && data.videos) {
          setStyledCollectionVideos(data.videos);
          // Get unique collection handles (Product Tags) from the dashboard
          const dashboardTags = [...new Set(data.videos.map(v => v.collectionHandle).filter(Boolean))];
          // Find if any of these tags are present in the current product's tags
          const match = dashboardTags.find(tag => product.tags?.includes(tag));
          if (match) {
            setMatchedCollectionTag(match);
          }
        }
      } catch (err) {
        console.error("Failed to check styled collections:", err);
      }
    };
    checkStyledCollections();
  }, [product.tags]);

  // Video + text section of the product's collection (Dashboard → Collection Story).
  // Loaded in the browser so an edit shows without rebuilding product pages.
  const [collectionStory, setCollectionStory] = useState(null);
  useEffect(() => {
    let current = true;
    setCollectionStory(null);
    apiFetch('/api/collection-stories')
      .then((data) => {
        const story = data?.stories?.find((s) => product.allCollectionHandles?.includes(s.collectionHandle));
        if (current && story) setCollectionStory(story);
      })
      .catch((err) => console.warn("Collection story unavailable:", err?.message || err)); // the usual section stays
    return () => { current = false; };
  }, [product.allCollectionHandles]);

  const [goldCoinConfig, setGoldCoinConfig] = useState({ enabled: false, threshold: 20000, message: "" });
  useEffect(() => {
    if (!product.shopifyId) return;

    const fetchComplementary = async () => {
      if (!product.shopifyId && !product.id) return;

      const gid = product.shopifyId?.startsWith("gid://") ? product.shopifyId : `gid://shopify/Product/${product.shopifyId || product.id}`;
      console.log("[fetchComplementary] Starting fetch for GID:", gid);

      const PRODUCT_FIELDS = `
        fragment ProductFields on Product {
          id
          title
          handle
          productType
          tags
          featuredImage { url altText }
          images(first: 5) { edges { node { url altText } } }
          variants(first: 20) {
            edges {
              node {
                id
                title
                sku
                availableForSale
                price { amount currencyCode }
                compareAtPrice { amount currencyCode }
                selectedOptions { name value }
                image { url altText }
                metal_purity: metafield(namespace: "ornaverse", key: "metal_purity") { value }
                metal_color: metafield(namespace: "ornaverse", key: "metal_color") { value }
              }
            }
          }
          productMetafields: metafields(identifiers: [
            {namespace: "ornaverse", key: "bestsellers"}
          ]) {
            key
            value
          }
        }
      `;

      // 1. Try productRecommendations (intent: COMPLEMENTARY)
      const RECOMMENDATIONS_QUERY = `
        query getRecommendations($id: ID!) {
          productRecommendations(productId: $id, intent: COMPLEMENTARY) {
            ...ProductFields
          }
        }
        ${PRODUCT_FIELDS}
      `;

      // 2. Try direct metafield fetch with multiple identifiers and types
      const METAFIELD_QUERY = `
        query getMetafieldRecommendations($id: ID!) {
          product(id: $id) {
            # Try multiple common patterns via identifiers
            metafields(identifiers: [
              {namespace: "shopify", key: "complementary_products"},
              {namespace: "shopify", key: "complementary-products"},
              {namespace: "shopify", key: "discovery--product_recommendation.complementary_products"},
              {namespace: "shopify--discovery--product_recommendation", key: "complementary_products"},
              {namespace: "custom", key: "complementary_products"},
              {namespace: "custom", key: "complementary-products"},
              {namespace: "custom", key: "from_the_same_collection_headless"},
              {namespace: "custom", key: "matching_product"},
              {namespace: "custom", key: "matching_products"}
            ]) {
              namespace
              key
              value
              type
              references(first: 20) {
                edges {
                  node {
                    ... on Product {
                      ...ProductFields
                    }
                  }
                }
              }
            }
          }
        }
        ${PRODUCT_FIELDS}
      `;

      try {
        // Both queries are always needed (the metafield one also feeds
        // "From the Same Collection"), so run them in parallel.
        const [result, metaResult] = await Promise.all([
          shopifyStorefrontFetch(RECOMMENDATIONS_QUERY, { id: gid }),
          shopifyStorefrontFetch(METAFIELD_QUERY, { id: gid }),
        ]);
        let rawProducts = result?.productRecommendations || [];
        console.log("[fetchComplementary] Recommendations result:", rawProducts.length);

        const mapProduct = (p) => {
          if (!p || !p.id) return null;

          const variants = (p.variants?.edges || []).map(({ node: v }) => {
            const options = {};
            v.selectedOptions?.forEach(o => { options[o.name.toLowerCase()] = o.value; });

            return {
              id: v.id.split("/").pop(),
              shopifyId: v.id,
              title: v.title,
              sku: v.sku,
              price: Number(v.price.amount),
              compare_price: v.compareAtPrice ? Number(v.compareAtPrice.amount) : null,
              inStock: v.availableForSale === true,
              image: v.image?.url,
              tags: v.selectedOptions.map(o => o.value).join(" "),
              size: options.size || null,
              color: options.color || options.metal || options["metal color"] || null,
              metafields: {
                metal_purity: v.metal_purity?.value,
                metal_color: v.metal_color?.value
              }
            };
          });

          const images = (p.images?.edges || []).map(({ node: img }) => ({
            url: img.url,
            alt: img.altText || ""
          }));

          const productMetafields = {};
          p.productMetafields?.forEach(m => { if (m) productMetafields[m.key] = m.value; });

          return {
            ...p,
            id: p.id.split("/").pop(),
            shopifyId: p.id,
            type: p.productType,
            image: p.featuredImage?.url,
            images,
            variants,
            productMetafields
          };
        };

        // If recommendations has products, map them to complementary
        if (rawProducts.length > 0) {
          const mapped = rawProducts.map(mapProduct).filter(Boolean);
          const uniqueMapped = Array.from(new Map(mapped.map(p => [p.id, p])).values());
          setComplementaryProducts(uniqueMapped);
        }

        // Always read metafields to check for matching_product even if recommendations had results
        const metafields = metaResult?.product?.metafields || [];

        console.log("[fetchComplementary] Metafields found:", metafields.length);

        const complementaryFromMeta = [];
        const matchingFromMeta = [];
        const sameCollectionFromMeta = [];

        metafields.forEach(m => {
          if (m?.references?.edges) {
            const refs = m.references.edges.map(e => e.node).filter(Boolean).map(mapProduct).filter(Boolean);
            if (m.key === 'from_the_same_collection_headless') {
              sameCollectionFromMeta.push(...refs);
            } else if (m.key.includes('matching')) {
              matchingFromMeta.push(...refs);
            } else {
              complementaryFromMeta.push(...refs);
            }
          }
        });

        if (complementaryFromMeta.length > 0 && rawProducts.length === 0) {
          const uniqueMapped = Array.from(new Map(complementaryFromMeta.map(p => [p.id, p])).values());
          setComplementaryProducts(uniqueMapped);
        }

        // Prefer the backend-computed collection recommendations; fall back to the legacy matching_product metafield
        const youMayAlsoLikeSource = sameCollectionFromMeta.length > 0 ? sameCollectionFromMeta : matchingFromMeta;
        if (youMayAlsoLikeSource.length > 0) {
          const uniqueMapped = Array.from(new Map(youMayAlsoLikeSource.map(p => [p.id, p])).values());
          console.log("[fetchComplementary] Setting youMayAlsoLikeProducts:", uniqueMapped.length);
          setYouMayAlsoLikeProducts(uniqueMapped);
        }

        return (rawProducts.length > 0 || complementaryFromMeta.length > 0 || matchingFromMeta.length > 0 || sameCollectionFromMeta.length > 0);
      } catch (err) {
        console.error("Error fetching complementary products:", err);
      }
      return false;
    };

    fetchComplementary();
  }, [product.shopifyId, product.id]);

  useEffect(() => {
    if (!product.handle) return;

    let ignore = false;

    apiFetch(`/api/products/related?handle=${encodeURIComponent(product.handle)}`)
      .then((data) => {
        if (ignore) return;
        // Only set complementary if they haven't been set by the metafield fetch
        // Note: this is a simple race-condition prone check, but given the user request, 
        // we want the metafield to be the primary source.
        setComplementaryProducts(prev => {
          if (prev && prev.length > 0) return prev;
          return data.complementaryProducts || [];
        });
        setMatchingProducts(data.matchingProducts || []);
      })
      .catch((error) => {
        console.error("Error fetching related products:", error);
      });

    return () => {
      ignore = true;
    };
  }, [product.handle]);

  useEffect(() => {
    apiFetch("/api/settings/gold-coin")
      .then((data) => {
        setGoldCoinConfig({
          enabled: data.enabled ?? false,
          threshold: data.threshold || 20000,
          message: data.message || ""
        });
      })
      .catch((err) => console.error("Error fetching gold coin setting:", err));
  }, []);

  useEffect(() => {
    async function fetchReviewStats() {
      if (reviewStats.count === 0) {
        try {
          const result = await loadNectorReviews(product.shopifyId);
          let average = result.average || 0;
          if (!average && result.items?.length > 0) {
            const sum = result.items.reduce(
              (s, r) => s + (parseFloat(r.rating) || 0),
              0,
            );
            average = (sum / result.items.length).toFixed(1);
          }
          setReviewStats({
            average: average,
            count: result.count,
          });
        } catch (error) {
          console.error("Error fetching review stats:", error);
        }
      }
    }
    fetchReviewStats();
  }, [product.shopifyId]);


  // Initialize with priority for URL variant, then 9KT only if it's exclusively/primarily in the 9kt-collection
  const initialVariant = (() => {
    // 1. Check URL variant first
    if (variantIdFromUrl) {
      const urlVariant = product.variants?.find(v => String(v.id) === String(variantIdFromUrl) || String(v.shopifyId) === String(variantIdFromUrl));
      if (urlVariant) return urlVariant;
    }

    const handles = product.collectionHandles || [];
    // Only apply 9KT priority if the user context is specifically from the 9kt-collection
    const isStrict9kt = collectionContext === "9kt-collection";

    if (isStrict9kt) {
      const nineKT = product.variants?.find(v => String(v.color || v.title).includes("9KT"));
      if (nineKT) return nineKT;
    }
    return product.variants?.find(v => v.inStock) || (product.variants && product.variants.length > 0 ? product.variants[0] : null);
  })();

  // Robust variant lookup helper
  const findMatchingVariant = useCallback((metal, karat, size) => {
    return product.variants?.find(v => {
      const normalize = (s) => String(s || "").toLowerCase().replace(/kt/g, "k").trim();

      const vKarat = normalize(v.metafields?.metal_purity || "");
      const vMetal = normalize(v.metafields?.metal_color || "");

      const targetKarat = normalize(karat || "");
      const targetMetal = normalize(metal || "");

      const sizeMatch = String(v.size || "").trim() === String(size || "").trim();

      // If metafields are present, use them for strict matching
      if (vKarat && vMetal && vKarat === targetKarat && vMetal === targetMetal) {
        return sizeMatch;
      }

      // Fallback to color string matching
      const vColor = normalize(v.color);
      const targetColorFull = normalize(`${karat} ${metal}`);
      const targetColorSimple = normalize(metal);

      const colorMatch = vColor === targetColorFull || vColor === targetColorSimple;

      return colorMatch && sizeMatch;
    });
  }, [product.variants]);

  const initialSelection = getVariantSelection(initialVariant);
  const initialColor = initialSelection.color;
  const initialKarat = initialSelection.karat;
  const initialSize = initialVariant ? initialVariant.size : "12";

  const [activeColor, setActiveColor] = useState(initialColor);
  const [activeKarat, setActiveKarat] = useState(initialKarat);
  const [recentlyViewed, setRecentlyViewed] = useState([]);

  const [selectedSize, setSelectedSize] = useState(initialSize);
  const [activeVariant, setActiveVariant] = useState(initialVariant);

  // Dashboard stock arrives after the first render (the page's own pick used
  // Shopify's availability). If the shopper hasn't changed the selection and no
  // ?variant= was given, move once to the first variant that is in hand.
  const firstInitialVariantIdRef = useRef(initialVariant?.id);
  const stockReselectDoneRef = useRef(false);
  useEffect(() => {
    if (stockReselectDoneRef.current || !dashboardStock) return;
    stockReselectDoneRef.current = true;
    if (variantIdFromUrl || collectionContext === "9kt-collection") return;
    if (String(activeVariant?.id) !== String(firstInitialVariantIdRef.current)) return;
    const current = product.variants?.find((v) => String(v.id) === String(activeVariant?.id));
    if (current?.inStock) return;
    const firstInStock = product.variants?.find((v) => v.inStock);
    if (!firstInStock) return;
    const sel = getVariantSelection(firstInStock);
    setActiveColor(sel.color);
    setActiveKarat(sel.karat);
    if (firstInStock.size) setSelectedSize(firstInStock.size);
    setActiveVariant(firstInStock);
  }, [dashboardStock, product, activeVariant, variantIdFromUrl, collectionContext]);

  const [priceBreakup, setPriceBreakup] = useState(null);
  // Flips once the first pricing fetch has settled (success, "not found" or
  // error). The savings box + offers strip wait for it so the strip doesn't
  // paint standalone and then re-join the box a moment later (visible shift on
  // mobile).
  const [pricingSettled, setPricingSettled] = useState(false);

  // Track product_view for Postgres DB
  useEffect(() => {
    if (product?.title && activeVariant?.id) {
      let sessionId = localStorage.getItem("cart_session_id");
      if (!sessionId) {
        sessionId = "sess_" + Math.random().toString(36).substr(2, 9) + Date.now();
        localStorage.setItem("cart_session_id", sessionId);
      }
      const page = window.location.href;
      const variantId = activeVariant.id;
      // Beacon only: runs once the main thread is idle so it never competes
      // with first paint. Same payload and endpoint as before.
      runWhenIdle(() => {
        apiFetch('/api/track', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            event: "product_view",
            page,
            sessionId: sessionId,
            productId: product.title,
            variantId,
          })
        }).catch(e => console.error("Product view tracking failed:", e));
      });
    }
  }, [product?.title, activeVariant?.id]);
  // Live Shopify price for SKUs with no dynamic gold/diamond config, fetched as a
  // fallback so the PDP doesn't show a price stale by up to 24h (page.js
  // revalidate: 86400) when the static ISR-cached price has drifted from Shopify.
  const [livePrice, setLivePrice] = useState(null);
  const [localRates, setLocalRates] = useState(null);
  useEffect(() => {
    fetchLocalRates()
      .then((rates) => {
        if (rates) setLocalRates(rates);
      })
      .catch((e) => console.warn("Failed to load local rates", e));
  }, []);

  // Gold coins / /collections/gold-coins detection (shared by Schemes & DGRP)
  const isGoldCoinProduct = useMemo(() => {
    const rawTags = product?.tags || [];
    const tList = Array.isArray(rawTags)
      ? rawTags
      : (typeof rawTags === 'string' ? rawTags.split(',').map(t => t.trim()) : []);
    const title = String(product?.title || '').toLowerCase();
    const handle = String(product?.handle || '').toLowerCase();
    const type = String(product?.productType || product?.type || '').toLowerCase();
    const handles = (product?.collectionHandles || []).map(h => String(h || '').toLowerCase());
    const ctx = String(collectionContext || '').toLowerCase();

    return (
      handles.some(h => h === 'gold-coins' || h === 'plain-gold-coins' || h.includes('gold-coin')) ||
      ctx === 'gold-coins' ||
      ctx === 'plain-gold-coins' ||
      ctx.includes('gold-coin') ||
      tList.some(t => {
        const s = t.toLowerCase().replace(/[-_]/g, ' ');
        return (
          s === 'gold coin' ||
          s.includes('gold coin') ||
          s.includes('gold coins') ||
          s === 'coin' ||
          s === 'coins' ||
          s.includes('gold bar') ||
          s.includes('gold bullion')
        );
      }) ||
      title.includes('gold coin') ||
      title.includes('gold coins') ||
      title.includes('coin') ||
      handle.includes('gold-coin') ||
      handle.includes('coin') ||
      type.includes('gold coin') ||
      type.includes('coin')
    );
  }, [product, collectionContext]);

  // Schemes are not available for gold coins or plain gold jewelry
  const isGoldOrCoinProduct = useMemo(() => {
    if (isGoldCoinProduct) return true;

    const rawTags = product?.tags || [];
    const tList = Array.isArray(rawTags)
      ? rawTags
      : (typeof rawTags === 'string' ? rawTags.split(',').map(t => t.trim()) : []);
    const title = String(product?.title || '').toLowerCase();
    const type = String(product?.productType || product?.type || '').toLowerCase();

    // 2. Plain gold products
    const isPlain =
      tList.some(t => {
        const s = t.toLowerCase().replace(/[-_]/g, ' ');
        return (
          s.includes('plain gold') ||
          s === 'plaingold' ||
          s.includes('gold jewelry') ||
          s.includes('gold jewellery') ||
          s.includes('gold chain')
        );
      }) ||
      type.includes('plain gold') ||
      title.includes('plain gold') ||
      (typeof getItemOfferCategory === 'function' && getItemOfferCategory(product) === OFFER_CATEGORY.GOLD);

    return isPlain;
  }, [product, isGoldCoinProduct]);

  // Fixed origin: a window-based one differs between server and client
  // markup and breaks hydration (see lib/siteOrigin).
  const productPageUrl = useMemo(() => buildProductPageUrl(product?.handle), [product?.handle]);

  // Pincode & Dispatch Logic
  const globalPincode = useSelector(selectPincode);
  const [localPincode, setLocalPincode] = useState(globalPincode || "");
  const [confirmedPincode, setConfirmedPincode] = useState("");
  const [checkingPincode, setCheckingPincode] = useState(false);
  const [locatingPincode, setLocatingPincode] = useState(false);
  const [deliveryInfo, setDeliveryInfo] = useState({
    status: "idle", // idle, loading, deliverable, undeliverable
    message: "",
    coords: null,
    city: ""
  });
  const checkedPincodeRef = useRef("");

  useEffect(() => {
    const fetchStores = async () => {
      try {
        const data = await apiFetch("/api/stores");
        const stores = (data.stores || []).filter((s) => !isHeadOffice(s));
        setAllStores(stores);
      } catch (err) {
        console.error("Error fetching stores:", err);
      }
    };
    fetchStores();
  }, []);

  // Plain-date wording only (allowTimer: false). This feeds the pincode result,
  // the analytics payload and Redux, none of which can re-render a ticking
  // countdown — and a per-second identity change here would restart the
  // dispatch-message effect below every tick.
  const calculateDispatchDate = useCallback(() => {
    // 1. Check if product is in stock or made to order
    const isInStock = activeVariant?.inStock === true || activeVariant?.inStock === "true";
    const leadTime = product.productMetafields?.lead_time;
    return formatDispatchMessage(dispatchConfig, { inStock: isInStock, leadTime, allowTimer: false }).text;
  }, [activeVariant, product.productMetafields, dispatchConfig]);

  const handlePincodeCheck = useCallback(async (val, isAutomatic = false) => {
    // If val is a string (like from useEffect), use it. 
    // Otherwise (from button click/event), use the current 'localPincode' state.
    const pincodeToCheck = String(
      typeof val === "string" ? val : localPincode
    ).trim();

    if (pincodeToCheck.length !== 6) {
      if (pincodeToCheck && !isAutomatic) toast.error("Please enter a valid 6-digit pincode");
      return;
    }

    checkedPincodeRef.current = pincodeToCheck;
    setLocalPincode(pincodeToCheck);
    setCheckingPincode(true);
    setDeliveryInfo({ status: "loading", message: "Checking..." });

    try {
      const data = await apiFetch(`/api/pincodes/check?pincode=${pincodeToCheck}`);
      // A newer pincode was entered meanwhile: this answer would overwrite it, and
      // broadcasting it would make the two checks restart each other endlessly.
      if (checkedPincodeRef.current !== pincodeToCheck) return;

      // GTM tracking for pincode entry (only for manual user entry)
      if (!isAutomatic && !hasFiredPincodePromo.current) {
        handlePromoClick('pincodeEntered', pincodeToCheck, {}, true);
        hasFiredPincodePromo.current = true;
      }
      if (data.success && data.deliverable) {
        const dispatchMsg = calculateDispatchDate();
        setConfirmedPincode(pincodeToCheck);
        setDeliveryInfo({
          status: "deliverable",
          message: dispatchMsg,
          coords: data.data?.latitude && data.data?.longitude ? { lat: data.data.latitude, lng: data.data.longitude } : null,
          city: formatPincodeCity(data.data?.city || "")
        });
        // Store in global Redux for persistence
        document.cookie = `${USER_PINCODE_COOKIE}=${pincodeToCheck}; path=/; max-age=31536000; SameSite=Lax`;
        window.dispatchEvent(
          new CustomEvent("lucira:user-pincode", {
            detail: {
              pincode: pincodeToCheck,
            },
          })
        );
        dispatch(setPincode(pincodeToCheck));
      } else {
        setConfirmedPincode(pincodeToCheck);
        setDeliveryInfo({
          status: "undeliverable",
          message: "Sorry, we do not deliver to this pincode yet.",
          coords: null,
          city: ""
        });
      }
    } catch (err) {
      console.error("Pincode check error:", err);
      if (checkedPincodeRef.current !== pincodeToCheck) return;
      setDeliveryInfo({ status: "idle", message: "" });
      // Don't show toast on initial mount load or automatic checks
      if (typeof val !== 'string' && !isAutomatic) toast.error("Error checking pincode. Please try again.");
    } finally {
      setCheckingPincode(false);
    }
  }, [localPincode, calculateDispatchDate, dispatch]);

  const pincodeInputRef = useRef(null);
  // The SKU last copied, held briefly so its copy icon can show a tick.
  const [copiedSku, setCopiedSku] = useState(null);
  useEffect(() => {
    if (!copiedSku) return;
    const timer = setTimeout(() => setCopiedSku(null), 2000);
    return () => clearTimeout(timer);
  }, [copiedSku]);
  const resetPincodeState = useCallback(() => {
    checkedPincodeRef.current = "";
    setLocalPincode("");
    setConfirmedPincode("");
    setDeliveryInfo({ status: "idle", message: "", coords: null, city: "" });
    document.cookie = `${USER_PINCODE_COOKIE}=; path=/; max-age=0; SameSite=Lax`;
    dispatch(setPincode(""));
  }, [dispatch]);

  const handleLocateMe = useCallback(async () => {
    if (typeof window === "undefined" || !navigator.geolocation) {
      toast.error("Geolocation is not supported on this device.");
      return;
    }

    setLocatingPincode(true);

    navigator.geolocation.getCurrentPosition(
      async ({ coords }) => {
        try {
          const detectedPincode = await fetchPincodeFromCoordinates(coords.latitude, coords.longitude);

          if (!detectedPincode) {
            toast.error("We could not detect a valid pincode for your location.");
            return;
          }

          setLocalPincode(detectedPincode);
          dispatch(setPincode(detectedPincode));
          checkedPincodeRef.current = detectedPincode;

          // GTM tracking — mirrors the Shopify "Locate Me Clicked" promoClick
          // event fired on a successful reverse-geocode lookup.
          pushToDataLayer({
            event: "promoClick",
            promoClick: {
              creative_name: "Locate Me Clicked",
              location_id: "Pdp",
            },
          });

          await handlePincodeCheck(detectedPincode, true);
        } catch (error) {
          console.error("Locate me error:", error);
          toast.error("Unable to detect your location. Please try again.");
        } finally {
          setLocatingPincode(false);
        }
      },
      (error) => {
        setLocatingPincode(false);

        // NOTE: Use the numeric code (1 = PERMISSION_DENIED) rather than
        // error.PERMISSION_DENIED. The latter is a constant defined on the
        // GeolocationPositionError prototype and can be `undefined` if the
        // error object isn't a genuine instance (e.g. some browsers/polyfills,
        // or if it gets passed through any wrapper), which silently breaks
        // this check and always falls through to the generic message.
        // This mirrors the permission-denied handling used in the Liquid
        // version (the vanilla JS getCurrentPosition error callback there
        // just shows "Permission denied" unconditionally).
        if (error?.code === 1) {
          toast.error("Location access was denied.");
          return;
        }

        toast.error("Unable to detect your location. Please try again.");
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 0,
      }
    );
  }, [dispatch, handlePincodeCheck]);

  // Auto-check persisted or initial pincode (from cookie or Redux store)
  useEffect(() => {
    const savedPincode = String(
      getCookieValue(USER_PINCODE_COOKIE) || ""
    )
      .replace(/\D/g, "")
      .slice(0, 6);

    const autoPincode = savedPincode.length === 6
      ? savedPincode
      : (globalPincode && String(globalPincode).replace(/\D/g, "").slice(0, 6));

    if (autoPincode && autoPincode.length === 6) {
      setLocalPincode(autoPincode);
      dispatch(setPincode(autoPincode));
      if (checkedPincodeRef.current !== autoPincode) {
        checkedPincodeRef.current = autoPincode;
        handlePincodeCheck(autoPincode, true);
      }
    }
  }, [dispatch, globalPincode, handlePincodeCheck]);

  // Listen for live broadcast updates (e.g. Geolocation in VisitorTracking or header pincode changes)
  useEffect(() => {
    const handleUserPincode = (event) => {
      const eventPincode = String(event.detail?.pincode || "")
        .replace(/\D/g, "")
        .slice(0, 6);

      if (eventPincode.length === 6) {
        setLocalPincode(eventPincode);
        if (checkedPincodeRef.current !== eventPincode) {
          checkedPincodeRef.current = eventPincode;
          handlePincodeCheck(eventPincode, true);
        }
      } else if (!eventPincode) {
        resetPincodeState();
      }
    };

    window.addEventListener(
      "lucira:user-pincode",
      handleUserPincode
    );

    return () =>
      window.removeEventListener(
        "lucira:user-pincode",
        handleUserPincode
      );
  }, [handlePincodeCheck, resetPincodeState]);

  // Update dispatch message when variant changes (size/color)
  useEffect(() => {
    if (deliveryInfo.status === "deliverable") {
      const dispatchMsg = calculateDispatchDate();
      setDeliveryInfo(prev => ({
        ...prev,
        message: dispatchMsg
      }));
    }
  }, [activeVariant, calculateDispatchDate, deliveryInfo.status]);

  // Handle Nearest Store Logic using useMemo for synchronous variant matching and distance sorting
  const { availableStores, nearestStore, availableStoreCount } = useMemo(() => {
    // Dashboard stores + in-hand pieces of the selected variant (store_inventory).
    // Replaces the Shopify locations list and the in_store_available metafield.
    if (dashboardStock) {
      const byStore = activeVariant?.storeStock || {};
      // Malad (head office) is never listed as a store on the product page; its
      // pieces still count for "In Stock" and can still go on the cart line.
      const list = (dashboardStock.stores || []).filter((s) => s.type !== "head_office" && !isHeadOffice(s)).map((s) => {
        const cfg = storeByHandle(storePages, s.handle);
        const hasPoint = deliveryInfo.coords && Number.isFinite(s.latitude) && Number.isFinite(s.longitude);
        const pieces = byStore[s.code] || 0;
        return {
          id: s.code,
          shopifyId: s.code,
          code: s.code,
          fromDashboard: true,
          status: s.status || "open",
          // "Website name" from Dashboard → Stores wins over the store name.
          name: s.display_name || shortStoreName(s.name),
          displayName: s.display_name || s.name,
          city: s.city,
          handle: s.handle,
          latitude: s.latitude,
          longitude: s.longitude,
          address: s.address,
          addressFormatted: cfg?.address || [s.address, s.city, s.state, s.pincode].filter(Boolean).join(", "),
          phone: s.phone || cfg?.phone || "",
          mapLink: s.map_link || cfg?.links?.map || cfg?.links?.directions || "",
          image: cfg?.images?.homepage || cfg?.images?.locator || cfg?.images?.collection?.[0] || "",
          storeConfig: cfg,
          distance: hasPoint ? calculateDistance(deliveryInfo.coords.lat, deliveryInfo.coords.lng, s.latitude, s.longitude) : null,
          isInStock: pieces > 0,
          pieces,
        };
      });
      list.sort((a, b) => {
        if (deliveryInfo.coords) {
          if (a.distance !== null && b.distance !== null) {
            if (a.distance !== b.distance) return a.distance - b.distance;
          } else if (a.distance !== null) return -1;
          else if (b.distance !== null) return 1;
        }
        if (a.isInStock !== b.isInStock) return a.isInStock ? -1 : 1;
        return a.name.localeCompare(b.name);
      });
      return {
        availableStores: list,
        nearestStore: list[0] || null,
        availableStoreCount: list.filter((s) => s.isInStock).length,
      };
    }

    const visitableStores = (allStores || []).filter((s) => !isHeadOffice(s));
    if (!visitableStores.length) {
      return { availableStores: [], nearestStore: null, availableStoreCount: 0 };
    }

    const tagMapping = {
      "Chembur": ["chembur", "cs1"],
      "Pune": ["pune", "ps1"],
      "Borivali": ["borivali", "bo1"],
      "Noida": ["noida", "nos18"]
    };

    const inStoreTags = activeVariant?.metafields?.in_store_available || [];

    // 1. Identify which stores actually have stock
    const stockStoreIds = visitableStores.filter(store => {
      if (inStoreTags.includes(store.shopifyId)) return true;
      const storeNumericId = store.shopifyId.split("/").pop();
      if (inStoreTags.some(tag => String(tag).includes(storeNumericId))) return true;

      const storeNameLower = store.name.toLowerCase();
      const storeCityLower = (store.city || "").toLowerCase();

      return inStoreTags.some(tag => {
        const tagLower = String(tag).toLowerCase();
        if (tagLower.includes("gid://")) return false;
        const searchTerms = tagMapping[tag] || [tagLower];
        return searchTerms.some(term => storeNameLower.includes(term) || storeCityLower.includes(term));
      });
    }).map(s => s.shopifyId);

    // 2. Prepare ALL stores with distance and stock status for the Side Sheet
    const { stores: configuredStores = [] } = asStorePages(storePages);

    const storesWithData = visitableStores.map(store => {
      let distance = null;
      if (deliveryInfo.coords && (store.latitude || store.lat) && (store.longitude || store.lng)) {
        distance = calculateDistance(
          deliveryInfo.coords.lat,
          deliveryInfo.coords.lng,
          store.latitude || store.lat,
          store.longitude || store.lng
        );
      }

      const handle = store.handle || handleFromStoreName(store.name);
      const storeConfig =
        configuredStores.find(
          (s) =>
            (store.shopifyId && s.shopifyLocationId && (s.shopifyLocationId === store.shopifyId || store.shopifyId.includes(s.shopifyLocationId))) ||
            (handle && s.handle === handle) ||
            (s.city && (store.city || "").toLowerCase().includes(s.city.toLowerCase()))
        ) || storeByHandle(storePages, handle);

      return {
        ...store,
        handle: handle || storeConfig?.handle,
        displayName: storeConfig?.name || `${getStoreDisplayName(store.name)} Lucira Store`,
        addressFormatted: storeConfig?.address || [store.address1 || store.address, store.city, store.province, store.zip].filter(Boolean).join(", "),
        phone: storeConfig?.phone || store.phone,
        mapLink: storeConfig?.links?.map || storeConfig?.links?.directions || store.mapLink,
        image: storeConfig?.images?.homepage || storeConfig?.images?.locator || storeConfig?.images?.collection?.[0] || store.image,
        storeConfig,
        distance,
        isInStock: stockStoreIds.includes(store.shopifyId)
      };
    });

    // Sort: Distance priority if coords exist, then stock status, then alphabetical
    storesWithData.sort((a, b) => {
      // 1. Distance priority if coords exist
      if (deliveryInfo.coords) {
        if (a.distance !== null && b.distance !== null) {
          if (a.distance !== b.distance) return a.distance - b.distance;
        } else if (a.distance !== null) {
          return -1;
        } else if (b.distance !== null) {
          return 1;
        }
      }

      // 2. Stock status priority
      if (a.isInStock && !b.isInStock) return -1;
      if (!a.isInStock && b.isInStock) return 1;

      // 3. Alphabetical fallback
      return a.name.localeCompare(b.name);
    });

    return {
      availableStores: storesWithData,
      nearestStore: storesWithData.length > 0 ? storesWithData[0] : null,
      availableStoreCount: stockStoreIds.length
    };
  }, [allStores, activeVariant, deliveryInfo.coords, storePages, dashboardStock]);

  const rawTags = product.tags || [];
  const tags = Array.isArray(rawTags) ? rawTags : (typeof rawTags === 'string' ? rawTags.split(',').map(t => t.trim()) : []);

  const hasEngraving = tags?.some(tag => tag.toLowerCase() === "engraving available");
  const isGoldCoin = tags?.some(tag => tag.toLowerCase() === "gold coin");

  const slugify = (text) => text?.toLowerCase().replace(/\s+/g, '-').replace(/[^\w-]+/g, '') || "";

  const productId = product.shopifyId || product.id || product.handle;
  const activeVariantId = activeVariant?.id || activeVariant?.shopifyId || "";

  // Real social-proof counts (orders / add-to-cart / wishlist) for this product.
  // Reuses the same endpoint + amplification as the checkout cart band.
  const [socialProof, setSocialProof] = useState(null);
  useEffect(() => {
    const rawId = product?.shopifyId || product?.id;
    if (!rawId) return;
    const key = String(rawId);
    let active = true;
    apiFetch("/api/products/social-proof", {
      method: "POST",
      body: JSON.stringify({ productIds: [key] }),
      suppressErrorLog: true,
    })
      .then((data) => {
        if (!active) return;
        const counts = data?.counts || {};
        setSocialProof(counts[key] || Object.values(counts)[0] || null);
      })
      .catch(() => { /* graceful: no band shown */ });
    return () => { active = false; };
  }, [product?.shopifyId, product?.id]);

  const isCentralInStock = activeVariant?.inStock === true || activeVariant?.inStock === "true";
  const isAvailableInAnyStore = availableStores.some(s => s.isInStock);
  const showShipsToStore = isAvailableInAnyStore;
  const hasConfirmedPincode = confirmedPincode.length === 6 && confirmedPincode === localPincode;
  const showLocateMeAction = !hasConfirmedPincode && localPincode.trim().length === 0;
  const nearestAvailableStore = availableStores.find((store) => store.isInStock) || null;
  // Store sheet ("Also available in N other stores"): stores holding the piece
  // first, each group nearest first. `availableStores` keeps its own order for
  // the "Nearest Store" line.
  const sheetStores = useMemo(() => {
    const visible = availableStores.filter((s) => s.fromDashboard || !isHeadOffice(s));
    return [...visible.filter((s) => s.isInStock), ...visible.filter((s) => !s.isInStock)];
  }, [availableStores]);
  const nearbyAvailableStore = nearestAvailableStore && nearestAvailableStore.distance !== null && nearestAvailableStore.distance <= 25
    ? nearestAvailableStore
    : null;
  const otherAvailableStoreCount = nearbyAvailableStore ? Math.max(availableStoreCount - 1, 0) : availableStoreCount;

  // 6-hour delivery for this pincode and this size/colour. An engraved piece needs
  // workshop time, so adding an engraving removes the promise.
  const expressCheck = useExpressDelivery(product, hasConfirmedPincode && deliveryInfo.status === "deliverable" ? confirmedPincode : "");
  const expressStore = (isCentralInStock && !savedEngraving.text && expressCheck?.variants?.[String(getNumericId(activeVariantId))]?.store) || null;
  const expressOpen = Boolean(expressStore && expressCheck.window.openNow);
  // "after 10:30 AM tomorrow", or "after 10:30 AM on Monday" when the next day is off.
  const expressOpensAt = expressStore
    ? `after ${formatClock(expressCheck.window.startTime)} ${["today", "tomorrow"].includes(expressCheck.window.nextDay) ? "" : "on "}${expressCheck.window.nextDay}`
    : "";

  // The store that hands over an in-hand piece (sent on the cart line as
  // "_Store Code"): the store page the shopper came from, else the nearest
  // store with stock to their pincode, else the store with the most pieces.
  const fulfilmentStore = (() => {
    if (!dashboardStock || !(activeVariant?.inStock === true || activeVariant?.inStock === "true")) return null;
    const byStore = activeVariant?.storeStock || {};
    const stores = dashboardStock.stores || [];
    const byCode = (code) => stores.find((s) => s.code === code) || null;
    // The store that can keep the 6-hour promise comes first.
    if (expressOpen && byStore[expressStore.code] > 0 && byCode(expressStore.code)) return byCode(expressStore.code);
    const urlCode = dashboardStock.store?.code;
    if (urlCode && byStore[urlCode] > 0) return byCode(urlCode);
    if (deliveryInfo.coords && nearestAvailableStore?.code) return byCode(nearestAvailableStore.code);
    const [bestCode] = Object.entries(byStore).sort((a, b) => b[1] - a[1])[0] || [];
    return bestCode ? byCode(bestCode) : null;
  })();
  // ClickPost Expected Date of Delivery (v2) — runs when a deliverable pincode is confirmed
  // and 6-Hour Express is not currently open.
  // An in-stock piece is picked up from its store, a made-to-order one from Malad (the
  // backend default). No date without the store's pincode or before stock has loaded.
  const { edd: clickpostEdd } = useClickpostEdd(
    hasConfirmedPincode && deliveryInfo.status === "deliverable" ? confirmedPincode : "",
    {
      enabled: hasConfirmedPincode && deliveryInfo.status === "deliverable" && !expressOpen
        && !stockLoading && (!fulfilmentStore || Boolean(fulfilmentStore.pincode)),
      pickupPincode: fulfilmentStore?.pincode || "",
    }
  );
  const confirmedCity = deliveryInfo.city || clickpostEdd?.city || "";

  const defaultDispatchMessage = calculateDispatchDate();
  const leadDays = parseInt(product?.productMetafields?.lead_time) || 12;

  // The in-stock / made-to-order line under the size picker. Read live (not via
  // calculateDispatchDate) so a configured countdown ticks; `isCentralInStock`
  // drives it so the coloured branch and the wording can never disagree.
  const dispatchLine = getDispatch({
    inStock: isCentralInStock,
    leadTime: product?.productMetafields?.lead_time,
  });

  const eddEstimate = useMemo(
    () => (!expressOpen ? formatDeliveryEstimate(dispatchLine, clickpostEdd) : null),
    [expressOpen, dispatchLine, clickpostEdd]
  );

  const deliveryMessage = deliveryInfo.status === "undeliverable"
    ? deliveryInfo.message
    : expressOpen
      ? <ExpressHurryMessage closesAt={expressCheck.closesAt} deliveryHours={expressCheck.deliveryHours} />
      : eddEstimate
        ? eddEstimate.shortText
        : defaultDispatchMessage;

  const renderDispatchBanner = () => {
    // Dashboard stock still loading: a placeholder instead of a stock line that
    // may flip a moment later.
    if (stockLoading) {
      return <div className="h-[58px] lg:h-[66px] w-full rounded-[4px] bg-gray-100 animate-pulse" aria-hidden="true" />;
    }
    if (expressOpen) {
      return (
        <div className="bg-[#ECF7F2] border border-[#189351] text-[#1C1810] px-3 sm:px-3.5 py-3 flex items-center justify-between gap-2 sm:gap-3 rounded-[4px]">
          <div className="flex items-start gap-2 sm:gap-2.5 min-w-0">
            <Zap size={18} className="mt-0.5 shrink-0 fill-[#189351] text-[#189351]" aria-hidden="true" />
            <div className="min-w-0">
              <div className="text-[0.8125rem] sm:text-[0.875rem] lg:text-[0.95rem] leading-snug">
                <strong className="font-semibold text-[#189351]">In Stock</strong>
                <span className="mx-1 sm:mx-1.5 text-[#1C1810]">•</span>
                <strong className="font-semibold text-[#1C1810]">{expressCheck.deliveryHours}-Hour Express Delivery</strong>
              </div>
              <div className="text-[0.76rem] lg:text-[0.825rem] text-[#15803D] mt-0.5 leading-snug">
                <ExpressCountdownSubline closesAt={expressCheck.closesAt} />
              </div>
            </div>
          </div>
          <DispatchTooltip
            text={`Order before ${formatClock(expressCheck.window.endTime)} today and it reaches you within ${expressCheck.deliveryHours} hours, sent from our ${shortStoreName(getStoreDisplayName(expressStore.name))} store.`}
            align="right"
            className="shrink-0 text-[#1C1810]"
          />
        </div>
      );
    }
    return isCentralInStock ? (
      <div className="bg-[#ECF7F2] border border-[#189351] text-[#1C1810] rounded-[4px] overflow-hidden">
        <div className="px-3 sm:px-3.5 py-3 flex items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-start gap-2 sm:gap-2.5 min-w-0">
            <Truck size={18} className="mt-0.5 shrink-0 text-[#189351]" aria-hidden="true" />
            <div className="min-w-0">
              <div className="text-[0.8125rem] sm:text-[0.875rem] lg:text-[0.95rem] leading-snug">
                {dispatchLine.enabled && (eddEstimate || dispatchLine.pdpHeadline) ? (
                  <>
                    <strong className="font-semibold text-[#189351]">In Stock</strong>
                    <span className="mx-1 sm:mx-1.5 text-[#1C1810]">•</span>
                    <strong className="font-semibold text-[#1C1810]">
                      {eddEstimate ? eddEstimate.headline : dispatchLine.headline}
                    </strong>
                  </>
                ) : (
                  <strong className="font-semibold text-[#1C1810]">{dispatchLine.label}.</strong>
                )}
              </div>
              {dispatchLine.enabled && (
                <div className="text-[0.76rem] lg:text-[0.825rem] text-[#15803D] mt-0.5 leading-snug">
                  {/* Phones get the short wording so each line fits. */}
                  {eddEstimate ? (
                    <>{dispatchLine.headline}<span className="hidden sm:inline"> · Safe &amp; insured</span></>
                  ) : (
                    <>
                      <span className="sm:hidden">Safe &amp; insured delivery</span>
                      <span className="hidden sm:inline">{dispatchLine.tooltipText || "Safe & insured delivery"}</span>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
          {dispatchLine.enabled && (eddEstimate?.tooltipText || dispatchLine.tooltipText) && (
            <DispatchTooltip
              text={eddEstimate?.tooltipText || dispatchLine.tooltipText}
              align="right"
              className="shrink-0 text-[#1C1810]"
            />
          )}
        </div>
        {/* Outside the order hours: the normal estimate stays, plus when 6-hour delivery is back. */}
        {expressStore && (
          <div className="flex items-start gap-1.5 lg:gap-2 border-t border-[#189351]/25 bg-white/60 px-3 sm:px-3.5 py-2 text-xs lg:text-sm">
            <Zap size={14} className="mt-0.5 shrink-0 fill-[#189351] text-[#189351]" aria-hidden="true" />
            <span>
              <strong className="font-semibold">Get it in {expressCheck.deliveryHours} hours</strong> • Order {expressOpensAt}
            </span>
          </div>
        )}
      </div>
    ) : (
      <div className="bg-amber-50 border border-amber-200 text-[#1C1810] rounded-[4px] px-3 sm:px-3.5 py-3 flex items-center justify-between gap-2 sm:gap-3">
        <div className="flex items-start gap-2 sm:gap-2.5 min-w-0">
          <Package size={18} className="mt-0.5 shrink-0 text-amber-600" aria-hidden="true" />
          <div className="min-w-0">
            <div className="text-[0.8125rem] sm:text-[0.875rem] lg:text-[0.95rem] leading-snug">
              <strong className="font-semibold text-amber-700">Made to Order</strong>
              {dispatchLine.enabled && (eddEstimate || dispatchLine.text) && (
                <>
                  <span className="mx-1 sm:mx-1.5 text-[#1C1810]">•</span>
                  <strong className="font-semibold text-[#1C1810]">
                    {eddEstimate ? eddEstimate.headline : dispatchLine.text}
                  </strong>
                </>
              )}
            </div>
            {dispatchLine.enabled && (
              <div className="text-[0.76rem] lg:text-[0.825rem] text-amber-800/80 mt-0.5 leading-snug">
                {eddEstimate ? dispatchLine.text : "Handcrafted for you"}
                <span className="hidden sm:inline"> · Safe &amp; insured</span>
              </div>
            )}
          </div>
        </div>
        {dispatchLine.enabled && (eddEstimate?.tooltipText || dispatchLine.sentence) && (
          <DispatchTooltip
            text={eddEstimate?.tooltipText || dispatchLine.sentence}
            align="right"
            className="shrink-0 text-[#1C1810]"
          />
        )}
      </div>
    );
  };

  const isWishlisted = useMemo(() => {
    const normProductId = String(getNumericId(productId));
    const findFn = (item) => String(getNumericId(item.productId)) === normProductId;

    if (user?.id) {
      return wishlistItems.some(findFn);
    }
    return guestWishlistItems.some(findFn);
  }, [user?.id, wishlistItems, guestWishlistItems, productId]);
  const recentlyViewedState = useSelector(selectRecentlyViewed);

  const filteredRecentlyViewed = useMemo(() => {
    if (!Array.isArray(recentlyViewedState?.products)) return [];
    const currentHandle = product?.handle;
    const currentShopifyId = product?.shopifyId || product?.id;
    return recentlyViewedState.products.filter(item => {
      const isMatch = (item.handle && item.handle === currentHandle) ||
        (item.shopifyId && item.shopifyId === currentShopifyId) ||
        (item.id && item.id === currentShopifyId);
      return !isMatch;
    });
  }, [recentlyViewedState?.products, product?.handle, product?.shopifyId, product?.id]);

  const handleSaveEngraving = () => {
    setSavedEngraving({ text: engraving, font: engravingFont });
    setIsEngravingDrawerOpen(false);
    handlePromoClick('Add Engraving Clicked', null, { location_id: getNumericId(activeVariant?.id) }, true);
  };

  const insertSymbol = (symbol) => {
    if (!engravingInputRef.current) return;

    const input = engravingInputRef.current;
    const start = input.selectionStart || 0;
    const end = input.selectionEnd || 0;
    const text = engraving;

    if (text.length >= 8) return;

    const newText = text.substring(0, start) + symbol + text.substring(end);
    setEngraving(newText.substring(0, 8));

    // Focus back and set cursor
    setTimeout(() => {
      input.focus();
      const newPos = start + symbol.length;
      input.setSelectionRange(newPos, newPos);
    }, 0);
  };

  useEffect(() => {
    const handleScroll = () => {
      if (!mainAtcRef.current) return;

      const mainRect = mainAtcRef.current.getBoundingClientRect();
      const mainAbsoluteTop = mainRect.top + window.scrollY;
      const mainHeight = mainRect.height;

      const reviewsRect = reviewsRef.current ? reviewsRef.current.getBoundingClientRect() : null;
      const currentScroll = window.scrollY;

      // Read live: `isMobile` is false until after hydration, which briefly opened
      // the desktop top bar on phones.
      if (window.matchMedia("(max-width: 1023px)").matches) {
        // Mobile visibility logic:
        const isMainInView = mainRect.top < window.innerHeight && mainRect.bottom > 0;
        setShowBottomAtc(!isMainInView);
        setShowTopAtc(false);
      } else {
        // Desktop visibility logic:
        const isMainInView = mainRect.top < window.innerHeight && mainRect.bottom > 0;
        const isPastMain = currentScroll > mainAbsoluteTop + mainHeight - (window.innerHeight * 0.1);

        if (isMainInView) {
          setShowTopAtc(false);
          setShowBottomAtc(false);
        } else if (isPastMain) {
          setShowTopAtc(true);
          setShowBottomAtc(false);
        } else {
          // Above main ATC: show bottom sticky bar
          setShowTopAtc(false);
          setShowBottomAtc(true);
        }
      }
    };

    window.addEventListener("scroll", handleScroll);
    window.addEventListener("resize", handleScroll);

    // Run once initially
    handleScroll();

    // Also run on a short delay to account for dynamic content loading/rendering
    const timer = setTimeout(handleScroll, 150);

    return () => {
      window.removeEventListener("scroll", handleScroll);
      window.removeEventListener("resize", handleScroll);
      clearTimeout(timer);
    };
  }, [isMobile, product.id]);

  useEffect(() => {
    if (user?.id) {
      dispatch(fetchWishlist());
    }
  }, [user?.id, dispatch]);

  useEffect(() => {
    // The Shopify product, not the stock-merged one: dashboard stock arriving
    // must not fire these view beacons a second time.
    const product = shopifyProduct;
    if (!product) return;

    const numericProductId = String(getNumericId(product.shopifyId || product.id));
    // Both beacons run once the main thread is idle (see lib/idle.js); the
    // Redux dispatch below stays synchronous.
    runWhenIdle(() => {
      // Track product view for Search Analytics
      trackSearchProductView(numericProductId);

      // First-party view beacon for the recommendation engine (all traffic,
      // anonymous included — the search-analytics call above only fires within
      // 30 min of an on-site search, and Shopify analytics never sees this
      // headless storefront). Fire-and-forget; failures are silent.
      apiFetch("/api/products/track-view", {
        method: "POST",
        body: JSON.stringify({ productId: numericProductId }),
        suppressErrorLog: true
      }).catch(() => {});
    });

    dispatch(
      addRecentlyViewed({
        id: product.id,
        shopifyId: product.shopifyId,
        handle: product.handle,
        title: product.title,
        label: product.label,
        colors: product.colors,
        price: product.price,
        compare_price: product.compare_price || product.compareAtPrice,
        compareAtPrice: product.compare_price || product.compareAtPrice,
        description: product.description,
        tags: product.tags,
        images: product.images || (product.featuredImage ? [{ url: product.featuredImage, altText: product.title }] : []),
        variants: product.variants || [],
        media: product.media || [],
        reviews: product.reviews,
        reviewStats: reviewStats, // Use state which might be updated
        matchingProductIds: product.matchingProductIds,
        hasSimilar: true,
        diamondDiscount: product.diamondDiscount,
        makingDiscount: product.makingDiscount,
        productMetafields: product.productMetafields,
      })
    );
  }, [shopifyProduct, dispatch, reviewStats]);

  const hasSimilarItems = product.hasSimilar || (product.matchingProductIds && product.matchingProductIds.length > 0);

  // ctaSource identifies which ATC button fired (header sticky / bottom
  // sticky / in-page). Guarded because direct onClick usage passes the event.
  const handleAddToCart = async (ctaSource, { afterLogin = false } = {}) => {
    const atcCtaLocation = typeof ctaSource === "string" ? ctaSource : "pdp page cta";

    // promoClick fires on the click itself (before the login gate), so guests
    // stopped at the login modal are still counted. promo_id says WHICH atc
    // button fired: "header sticky cta", "bottom sticky cta", "pdp page cta".
    // Skipped on the post-login replay so one click never logs two promoClicks.
    if (!afterLogin) {
      pushPromoClick({
        creative_name: "add to cart cta",
        promo_id: atcCtaLocation,
        promo_name: product?.title || "",
      });
    }

    if (!activeVariant) {
      toast.error("Please select a variant");
      return;
    }

    // Guests must log in first; the add runs after login via the latest handler.
    if (requireLoginForCart(
      () => handleAddToCartRef.current?.(ctaSource, { afterLogin: true }),
      {
        productImage: getValidSrc(
          activeVariant?.image ||
          getColorSpecificImage(product, activeColor) ||
          product.featuredImage ||
          product.media?.[0]?.url,
          null
        ),
      }
    )) return;

    setAddingToCart(true);
    try {
      // Calculate robust diamondCharges
      let finalDiamondCharges = priceBreakup?.raw_breakup?.diamond?.final || 0;

      // Fallback: Calculate from variant_config if priceBreakup is not ready
      if (finalDiamondCharges === 0) {
        try {
          const config = JSON.parse(activeVariant?.metafields?.variant_config || "{}");
          if (config.advanced_stone_config) {
            // This is a simplified calculation, but enough to trigger the > 0 check
            finalDiamondCharges = config.advanced_stone_config.reduce((acc, s) => acc + (s.stone_weight * 50000), 0);
          } else if (config.diamond_charges) {
            finalDiamondCharges = config.diamond_charges;
          }
        } catch (e) { }
      }

      // Calculate fallbacks from metafields
      const fallbackWeight = activeVariant?.metafields?.metal_weight || "0";
      const fallbackDiamondPcs = activeVariant?.metafields?.diamonds?.reduce((acc, d) => acc + (parseInt(d.pieces) || 0), 0) || 0;

      // Extract technical data from the breakup
      const raw = priceBreakup || {};

      const variantOptions = (product.variants || [])
        .filter((variant) => {
          if (!variant?.size || !variant?.color) return false;

          const normalize = (s) => String(s || "").toLowerCase().replace(/kt/g, "k").trim();

          const vKarat = normalize(variant.metafields?.metal_purity || "");
          const vMetal = normalize(variant.metafields?.metal_color || "");

          const targetKarat = normalize(activeKarat || "");
          const targetMetal = normalize(activeColor || "");

          // If metafields are present, use them for strict matching
          if (vKarat && vMetal) {
            return vKarat === targetKarat && vMetal === targetMetal;
          }

          // Fallback to color string matching
          const vColor = normalize(variant.color);
          const targetColorFull = normalize(`${activeKarat} ${activeColor}`);
          const targetColorSimple = normalize(activeColor);

          return vColor === targetColorFull || vColor === targetColorSimple;
        })
        .map((variant) => ({
          variantId: variant.id,
          variantTitle: variant.title,
          size: variant.size,
          price: variant.price,
          inStock: Boolean(variant.inStock),
          sku: variant.sku || "",
          image: getValidSrc(variant.image || getColorSpecificImage(product, variant.color) || product.featuredImage),
        }))
        .sort((a, b) => parseFloat(a.size) - parseFloat(b.size));

      const productData = {
        id: product.id,
        shopifyId: product.shopifyId,
        handle: product.handle,
        title: product.title,
        tags: product.tags || [],
        variantId: activeVariant.id,
        variantTitle: activeVariant.title,
        sku: activeVariant.sku || "",
        price: activeVariant.price,
        image: getValidSrc(activeVariant.image || getColorSpecificImage(product, activeColor) || product.featuredImage || (product.media && product.media[0]?.url)),
        quantity: 1,
        inStock: Boolean(activeVariant.inStock),
        orderStatus: (activeVariant?.inStock === true || activeVariant?.inStock === "true") ? "RTS" : "MTO",
        // In-hand piece from a store (dashboard stock): hidden line properties
        // that travel to the Shopify cart line and the order line item.
        ...(fulfilmentStore ? { properties: { "_Store Code": fulfilmentStore.code, "_Store Name": fulfilmentStore.name } } : {}),
        color: activeColor,
        karat: activeKarat,
        size: selectedSize,
        availableSizes: availableSizes,
        variantOptions,
        engraving: savedEngraving.text,
        // Requested technical fields
        engravingText: savedEngraving.text,
        engravingFont: savedEngraving.font,
        giftText: giftText,
        // Same date the shopper just read on the page. Only a placeholder for
        // the order record though — the payment page re-stamps it, because by
        // the time this cart is paid for the cutoff may long have passed.
        shippingDate: getShippingDateValue(dispatchConfig, {
          inStock: activeVariant?.inStock === true || activeVariant?.inStock === "true",
          leadTime: product?.productMetafields?.lead_time,
        }),
        goldPricePerGram: raw?.raw_breakup?.metal?.rate_per_gram || 0,
        goldWeight: raw?.raw_breakup?.metal?.weight || parseFloat(fallbackWeight),
        goldPrice: raw?.raw_breakup?.metal?.cost || 0,
        makingCharges: raw?.raw_breakup?.making_charges?.final || 0,
        diamondCharges: finalDiamondCharges,
        gst: raw?.raw_breakup?.gst?.amount || 0,
        finalPrice: raw?.raw_breakup?.total || activeVariant.price,
        diamondTotalPcs: raw?.raw_breakup?.diamond?.pcs || fallbackDiamondPcs,
        diamondCarat: raw?.raw_breakup?.diamond?.carat || 0,
        metafields: activeVariant.metafields || {},
        hasVideo: Boolean(product.media?.some((m) => m.type === "VIDEO" || m.type === "EXTERNAL_VIDEO")),
        hasSimilar: Boolean(product.handle),
        reviews: product.reviews || null,
        comparePrice: activeVariant?.compare_price || product.compare_price || "",
        leadTime: parseInt(product.productMetafields?.lead_time) || 12,
        estDelivery: calculateDispatchDate(),
      };

      await dispatch(addToCart({ userId: user?.id, product: productData })).unwrap();

      //gtm            
      // Helper to extract numeric ID from Shopify GID

      const productImageUrl = getValidSrc(activeVariant?.image || getColorSpecificImage(product, activeColor) || product.images?.[0]);
      const currentUrl = typeof window !== 'undefined' ? window.location.origin + `/products/${product.handle}` : "";

      const sellingPrice = Number(activeVariant?.price || product.price || 0);
      const originalPrice = Number(activeVariant?.compare_price || activeVariant?.compareAtPrice || product.compare_price || product.compareAtPrice || sellingPrice);

      const atcG2d = g2dFields(sellingPrice, activeVariant?.metafields?.g2d);

      // Making-charges discount for rtg_offer_text: the same value the savings
      // banner shows. If the breakup is not loaded yet (fast click) or belongs
      // to another variant, fetch it once instead of dropping the text.
      let makingDiscountPct = String(priceBreakup?.variantId) === String(activeVariant?.id)
        ? priceBreakup?.raw_breakup?.making_charges?.discount_percent
        : undefined;
      if (makingDiscountPct === undefined) {
        try {
          const fresh = await fetchVariantPricing(getNumericId(activeVariant?.id), getNumericId(product.shopifyId || product.id));
          makingDiscountPct = fresh?.raw_breakup?.making_charges?.discount_percent;
        } catch (e) { }
      }
      const atcData = {
        productId: String(getNumericId(product.shopifyId || product.id)),
        variantId: String(getNumericId(activeVariant?.id || activeVariant?.shopifyId)),
        sku: activeVariant?.sku || product?.sku || activeVariant?.variantSku || product?.variantSku || (product?.variants && product?.variants[0]?.sku) || "",
        productName: product.title,
        productType: product.type || "",
        vendor: product.vendor || "Lucira Jewelry",
        offerPrice: Number(originalPrice.toFixed(2)),
        productUrl: currentUrl,
        image: productImageUrl,
        price: String(sellingPrice),
        category: "",
        subCategory: "",
        productPersona: "",
        quantity: 1,
        ...atcG2d,
        rtg_offer_text: getRtgOfferText(atcG2d.additional_coupon_g2d, makingDiscountPct)
      };

      pushAddToCart({
        eventId: `atc_${Date.now()}`,
        products: atcData,
        ctaLocation: atcCtaLocation
      });


      //gtm

      toast.success("Added to cart!");
      router.push("/checkout/cart");
    } catch (err) {
      console.error("Add to cart failed:", err);
      toast.error("Failed to add to cart");
    } finally {
      setAddingToCart(false);
    }
  };
  useEffect(() => {
    handleAddToCartRef.current = handleAddToCart;
  });

  const handleToggleWishlist = async () => {
    if (!productId) {
      toast.error("Unable to save this product");
      return;
    }
    const rawProductId = product.shopifyId || product.id;
    if (!rawProductId) return;

    setWishlistLoading(true);
    try {
      if (isWishlisted) {
        // Remove
        const normProductId = String(getNumericId(rawProductId));
        const targetItem = (user?.id ? wishlistItems : guestWishlistItems).find(
          (item) => String(getNumericId(item.productId)) === normProductId
        );

        if (targetItem) {
          if (user?.id) {
            dispatch(removeWishlistItem({ productId: targetItem.productId, variantId: targetItem.variantId }));
          } else {
            dispatch(removeGuestWishlistItem({ productId: targetItem.productId, variantId: targetItem.variantId }));
          }
        }

        const commonTrackingData = getStandardWishlistPayload(
          product,
          activeVariant,
          typeof window !== 'undefined' ? window.location.origin : '',
          getValidSrc(activeVariant?.image || product.featuredImage)
        );
        pushRemoveFromWishlist([commonTrackingData]);
        toast.info("Removed from wishlist");
      } else {
        // Add
        const payload = {
          productId: rawProductId,
          productHandle: product.handle,
          title: product.title,
          image: typeof activeVariant?.image === 'string' ? activeVariant.image : (activeVariant?.image?.url || product.featuredImage),
          price: activeVariant?.price || product.price,
          comparePrice: activeVariant?.compare_price || product.compare_price || "",
          reviews: product.reviews || null,
          hasVideo: Boolean(product.media?.some(m => m.type === "VIDEO" || m.type === "EXTERNAL_VIDEO")),
          hasSimilar: Boolean(product.handle),
          variantId: String(getNumericId(activeVariantId)),
          size: selectedSize || "",
          color: activeColor || activeKarat || ""
        };

        const commonTrackingData = getStandardWishlistPayload(
          product,
          activeVariant,
          typeof window !== 'undefined' ? window.location.origin : '',
          payload.image
        );

        if (user?.id) {
          const finalUserId = typeof user.id === 'object' ? user.id.$oid || user.id.toString() : user.id;
          dispatch(addWishlistItem({ ...payload, userId: finalUserId }));
        } else {
          dispatch(addGuestWishlistItem(payload));
          dispatch(openAuthModal());
        }

        pushAddToWishlist([commonTrackingData]);
        toast.success("Saved to wishlist");
      }
    } catch (err) {
      console.error("Wishlist update failed:", err);
      toast.error(err.message || "Wishlist update failed");
    } finally {
      setWishlistLoading(false);
    }
  };

  const handlePromoClick = useCallback((creativeName, promoPosition = 'Product Details Section', extraData = {}, isMinimal = false) => {
    if (isMinimal) {
      const promoData = {
        promo_id: activeVariant?.sku || product?.sku || "",
        promo_name: product.title,
        creative_name: creativeName,
        ...extraData
      };

      // If promoPosition is provided and it's not the default, add it to promoData
      if (promoPosition && promoPosition !== 'Product Details Section') {
        promoData.promo_position = promoPosition;
      }

      pushPromoClick(promoData);
      return;
    }

    const raw = priceBreakup?.raw_breakup || {};

    const promoData = {
      // Promotion Info
      creative_name: creativeName,
      promo_id: activeVariant?.sku || product?.sku || "",
      promo_name: product.title,
      promo_position: promoPosition,

      // Product Info
      product_id: getNumericId(product.shopifyId || product.id),
      product_name: product.title,
      sku: activeVariant?.sku || "",
      variant_id: getNumericId(activeVariant?.id),
      location_id: getNumericId(activeVariant?.id),

      // URL & Image
      product_url: typeof window !== 'undefined' ? window.location.href : "",
      product_image: getValidSrc(activeVariant?.image || getColorSpecificImage(product, activeColor) || product.featuredImage || (product.media && product.media[0]?.url)),

      // Pricing
      // price: Number(activeVariant?.compare_price || activeVariant?.compareAtPrice || product.compare_price || product.compareAtPrice || activeVariant?.price || product.price || 0),
      price: Number(activeVariant?.price || product.price || 0),
      offer_price: Number(raw?.original_total || activeVariant?.compare_price || activeVariant?.price || 0),

      // Price Breakup Values
      metal_label: (activeVariant?.metafields?.metal_purity || activeKarat) + ' ' + (activeVariant?.metafields?.metal_color || activeColor),
      gold_rate_per_g: (raw?.metal?.rate_per_gram || 0),
      metal_price: (raw?.metal?.cost || 0),

      diamond_price_original: (raw?.diamond?.original || 0),
      diamond_price_final: (raw?.diamond?.final || 0),
      diamond_discount_percent: raw?.diamond?.discount_percent || 0,
      diamond_pcs: raw?.diamond?.pcs || 0,

      making_charges_original: (raw?.making_charges?.original || 0),
      making_charges_final: (raw?.making_charges?.final || 0),
      making_charges_discount_pct: raw?.making_charges?.discount_percent || 0,

      gst_percent: raw?.gst?.percent || 0,
      gst_amount: (raw?.gst?.amount || 0),

      gemstone_price_original: (raw?.gemstone?.original || 0),
      gemstone_price_final: (raw?.gemstone?.final || 0),
      gemstone_pcs: raw?.gemstone?.pcs || 0,

      grand_total: (raw?.total || activeVariant?.price || product.price),

      // Savings (only for savings tab)
      savings_amount: (extraData.savings_amount || 0),

      // Optional
      email: '',
      phone: '',

      ...extraData
    };

    pushPromoClick(promoData);
  }, [product, activeVariant, activeColor, activeKarat, priceBreakup]);

  // Update active variant when selection changes
  useEffect(() => {
    const variant = findMatchingVariant(activeColor, activeKarat, selectedSize);
    if (variant) setActiveVariant(variant);
  }, [activeColor, activeKarat, selectedSize, findMatchingVariant]);

  // Fetch variant pricing when active variant changes
  useEffect(() => {
    if (!activeVariant?.id) {
      // Nothing to price: do not hold the savings/offers block forever.
      setPricingSettled(true);
      return;
    }

    const vid = getNumericId(activeVariant.id);
    const pid = getNumericId(product.shopifyId || product.id);
    // Capture the variantId at the time of fetch to tag the result
    const snapshotId = String(activeVariant.id);

    fetchVariantPricing(vid, pid)
      .then((data) => {
        // Tag the response with the activeVariant.id so comparison is reliable
        setPriceBreakup({ ...data, variantId: snapshotId });
      })
      .catch((err) => {
        if (err.message?.includes("not found")) {
          // Standard static-priced items don't have dynamic configs, set to null
          setPriceBreakup(null);
        } else {
          console.error("Pricing fetch failed", err);
        }
      })
      .finally(() => setPricingSettled(true));
  }, [activeVariant, product.shopifyId, product.id]);

  // Additional item (e.g. attached chain/material) sourced straight from the variant's
  // DI-GoldPrice.variant_config metafield rather than the pricing API, since that engine
  // doesn't know about this component.
  const platinumInfo = useMemo(() => {
    try {
      let weight = 0;
      let purity = "950";

      const config = JSON.parse(activeVariant?.metafields?.variant_config || "{}");
      if (config.platinum_weight && Number(config.platinum_weight) > 0) {
        weight = Number(config.platinum_weight);
      }

      if (!weight && activeVariant?.metafields?.components) {
        const raw = typeof activeVariant.metafields.components === "string"
          ? JSON.parse(activeVariant.metafields.components)
          : activeVariant.metafields.components;
        const comps = raw?.components || (Array.isArray(raw) ? raw : []);
        const pt = comps.find(c => String(c.item_group_name || "").toLowerCase().includes("platin"));
        if (pt && pt.weight) {
          weight = Number(pt.weight);
          if (pt.karat_code) purity = pt.karat_code;
        }
      }

      if (weight <= 0) return null;

      const rate = Number(
        priceBreakup?.metal_rates?.platinum_price ||
        localRates?.platinum_price ||
        priceBreakup?.raw_breakup?.platinum?.rate_per_gram ||
        6726.60
      );

      return {
        weight,
        purity,
        rate,
        cost: Math.round(weight * rate),
      };
    } catch (e) {
      return null;
    }
  }, [activeVariant, priceBreakup, localRates]);

  const additionalItemInfo = useMemo(() => {
    try {
      const config = JSON.parse(activeVariant?.metafields?.variant_config || "{}");
      const charges = Number(config.additional_item_charges || 0);
      if (!config.additional_item_type || !charges) return null;
      return {
        type: config.additional_item_type,
        weight: config.additional_item_weight,
        charges,
      };
    } catch (e) {
      return null;
    }
  }, [activeVariant]);

  // Single source of truth for "what the backend's itemized breakup adds up to."
  // The headline price and the Price & Savings panel's own Total row used to read
  // two different backend fields (raw_breakup.total / priceBreakup.price vs.
  // price_breakup.grand_total) that aren't guaranteed to agree, so a product could
  // show one number at the top and a different one in its own itemized breakdown.
  // Both now derive from this single parsed value instead.
  const backendBreakupTotal = useMemo(() => {
    const pb = priceBreakup?.price_breakup;
    if (!pb) return null;
    return parseFloat(String(pb.grand_total || "0").replace(/[^\d.]/g, "")) || 0;
  }, [priceBreakup]);

  // Live Shopify price is what's actually charged at checkout (same value cart
  // reads via cartSlice.js), so it takes priority over the backend's dynamic
  // breakup total once fetched — the breakup can be independently stale (see
  // the comment on the live-price fetch effect above).
  const hasLivePrice = livePrice
    && String(livePrice.variantId) === String(activeVariant?.id)
    && livePrice.price != null;
  const priceBreakupMatches = priceBreakup && !priceBreakup.error && String(priceBreakup.variantId) === String(activeVariant?.id);

  // Get current display price: live Shopify price first, then the dynamic breakup
  // total (until the live price above resolves), then the static ISR-cached price.
  // This is the ONE place currentPrice is decided — everything else (the itemized
  // breakup's own Total below, the "Save on this jewelry" badge, share sheets)
  // must read it from here rather than recomputing it, so nothing can ever quote
  // a different number than the headline price does.
  const currentPrice = hasLivePrice
    ? livePrice.price
    : priceBreakupMatches
      ? (backendBreakupTotal || 0) + (additionalItemInfo?.charges || 0)
      : (activeVariant ? activeVariant.price : product.price);

  // Compare-at price: live Shopify value once fetched, else the static value baked
  // into the ISR-cached page (same source the AtcBar & ProductCard use).
  const staticComparePrice = hasLivePrice
    ? (livePrice.comparePrice || 0)
    : Number(activeVariant ? activeVariant.compare_price : product.compare_price) || 0;
  // Dynamic pre-discount total from the pricing breakup — only folded in while the
  // live price hasn't resolved yet, so it can't reintroduce the staleness that
  // currentPrice above already avoids once the live price is available.
  const dynamicOriginalTotal = (!hasLivePrice && priceBreakupMatches)
    ? (Number(priceBreakup.raw_breakup?.original_total) || 0) + (additionalItemInfo?.charges || 0)
    : 0;
  // Use whichever is higher so the cut price shows consistently for gold products where the
  // breakup's original_total is present but not greater than the (dynamic) selling price.
  const currentComparePrice = Math.max(staticComparePrice, dynamicOriginalTotal);

  // Splice the additional item into the price breakup rows (right after Making Charges),
  // and pin the displayed grand total (and the "Save on this jewelry" figure) to
  // currentPrice/currentComparePrice above — the same numbers the headline price
  // uses — instead of recomputing them from the backend's fields a second time.
  // Two independent computations of "the total" is exactly how the headline price
  // and this panel's own Total row used to end up quoting different numbers for
  // the same product.
  const augmentedPriceBreakup = useMemo(() => {
    const pb = priceBreakup?.price_breakup;
    if (!pb || !priceBreakupMatches) return pb;

    const priceRows = [...(pb.price || [])];

    // Check if platinum row is already present
    const ptIdx = priceRows.findIndex(
      (item) => typeof item.label === "string" && (item.label.toLowerCase().includes("platinum") || item.label.toLowerCase().includes("plt"))
    );

    if (ptIdx === -1 && platinumInfo && platinumInfo.weight > 0 && platinumInfo.cost > 0) {
      const goldIndex = priceRows.findIndex((item) => {
        const lbl = typeof item.label === "string" ? item.label.toLowerCase() : "";
        return lbl.includes("gold") || lbl.includes("kt") || lbl.includes("18k") || lbl.includes("14k") || lbl.includes("9k");
      });

      const ptRateFormatted = Math.round(platinumInfo.rate).toLocaleString("en-IN");
      const ptRow = {
        label: `Platinum ${platinumInfo.purity} (₹${ptRateFormatted}/g)`,
        value: `₹${formatPrice(platinumInfo.cost)}`,
      };

      // Place platinum FIRST before gold row
      if (goldIndex >= 0) {
        priceRows.splice(goldIndex, 0, ptRow);
      } else {
        priceRows.unshift(ptRow);
      }
    }

    // Ensure platinum is ordered BEFORE gold row
    const finalPtIdx = priceRows.findIndex(
      (item) => typeof item.label === "string" && (item.label.toLowerCase().includes("platinum") || item.label.toLowerCase().includes("plt"))
    );
    const finalGoldIdx = priceRows.findIndex((item) => {
      const lbl = typeof item.label === "string" ? item.label.toLowerCase() : "";
      return lbl.includes("gold") || lbl.includes("kt") || lbl.includes("18k") || lbl.includes("14k") || lbl.includes("9k");
    });

    if (finalPtIdx >= 0 && finalGoldIdx >= 0 && finalPtIdx > finalGoldIdx) {
      const [ptItem] = priceRows.splice(finalPtIdx, 1);
      priceRows.splice(finalGoldIdx, 0, ptItem);
    }

    if (additionalItemInfo) {
      const mcIndex = priceRows.findIndex((item) => item.label?.toLowerCase().includes("making charges"));
      const newRow = { label: "Other Material", value: `₹${formatPrice(additionalItemInfo.charges)}` };
      if (mcIndex >= 0) {
        priceRows.splice(mcIndex + 1, 0, newRow);
      } else {
        priceRows.push(newRow);
      }

      // Add 3% GST on Other Material to the existing GST row
      const gstIndex = priceRows.findIndex((item) => item.label?.toLowerCase().includes("gst"));
      if (gstIndex >= 0) {
        const gstRow = { ...priceRows[gstIndex] };
        const additionalGst = additionalItemInfo.charges * 0.03;
        
        const parsePrice = (str) => Number(String(str).replace(/[^0-9.-]+/g, "")) || 0;
        
        if (gstRow.value) {
          const currentGst = parsePrice(gstRow.value);
          gstRow.value = `₹${formatPrice(currentGst + additionalGst)}`;
        }
        
        if (gstRow.original_value) {
          const currentOriginalGst = parsePrice(gstRow.original_value);
          gstRow.original_value = `₹${formatPrice(currentOriginalGst + additionalGst)}`;
        }
        
        priceRows[gstIndex] = gstRow;
      }
    }

    // Ensure GST row perfectly balances with currentPrice so all rows sum exactly to grand_total
    const gstIdx = priceRows.findIndex(item => typeof item.label === "string" && item.label.toLowerCase().includes("gst"));
    if (gstIdx >= 0) {
      const parsePrice = (str) => Number(String(str).replace(/[^0-9.-]+/g, "")) || 0;
      let nonGstSum = 0;
      priceRows.forEach((r, idx) => {
        if (idx !== gstIdx) nonGstSum += parsePrice(r.value);
      });
      if (currentPrice > nonGstSum) {
        const balancedGst = currentPrice - nonGstSum;
        const gstRow = { ...priceRows[gstIdx] };
        gstRow.value = `₹${formatPrice(balancedGst)}`;
        priceRows[gstIdx] = gstRow;
      }
    }

    return {
      ...pb,
      price: priceRows,
      grand_total: `₹${formatPrice(currentPrice)}`,
      total_savings: currentComparePrice > currentPrice ? `₹${formatPrice(currentComparePrice - currentPrice)}` : "₹0",
    };
  }, [priceBreakup, priceBreakupMatches, additionalItemInfo, platinumInfo, currentPrice, currentComparePrice]);

  // DGRP Calculations & Detection
  const isDgrpDiamond = useMemo(() => {
    const variantMeta = activeVariant?.metafields;
    const prodMeta = product?.productMetafields;
    const pricingDiamond = priceBreakup?.diamond_info;
    const ornaverseComp = parseOrnaverseComponent(variantMeta?.components || prodMeta?.components);
    const firstDiamond = ornaverseComp?.components?.find(c =>
      (c.item_group_name === "Diamond" || (c.quality_code && c.quality_code !== "NA")) && (parseFloat(c.weight) > 0 || parseInt(c.pieces) > 0)
    );
    const variantDiamonds = variantMeta?.diamonds?.filter(d => parseFloat(d.weight) > 0 || parseInt(d.pieces) > 0) || [];
    return !!firstDiamond || variantDiamonds.length > 0 || (!!pricingDiamond && (parseFloat(pricingDiamond.carat) > 0 || parseInt(pricingDiamond.pcs) > 0));
  }, [activeVariant, product, priceBreakup]);

  const isDgrpGold = useMemo(() => {
    const variantMeta = activeVariant?.metafields;
    const purity = String(variantMeta?.metal_purity || activeKarat || "").toLowerCase();
    const color = String(variantMeta?.metal_color || activeColor || "").toLowerCase();
    const title = String(product?.title || "").toLowerCase();
    return /gold|\d+k|\d+kt/.test(purity) || /gold/.test(color) || /gold/.test(title);
  }, [activeVariant, activeKarat, activeColor, product]);

  // Hide DGRP on PDP when price is below ₹20,000 (PRD v2.0 minimum ticket, BR-3), on gold coins
  // (/collections/gold-coins), or when the gold weight is unknown (the rate lock and pre-close
  // savings are on the gold weight, BR-4). The backend's /create-advance-order enforces the same.
  const DGRP_MIN_PRICE = 20000;
  const dgrpGoldWeight = Number(priceBreakup?.raw_breakup?.metal?.weight || activeVariant?.metafields?.metal_weight || 0);
  const isDgrpEligible = isDgrpGold && !isGoldCoinProduct && Number(currentPrice || 0) >= DGRP_MIN_PRICE && dgrpGoldWeight > 0;

  const dgrpTenureMonths = isDgrpDiamond ? 6 : 3;
  const dgrpAdvanceAmount = Math.round((Number(currentPrice || 0) * 10) / 100);
  const dgrpMonthlyEmi = Math.round((Number(currentPrice || 0) - dgrpAdvanceAmount) / dgrpTenureMonths);

  // Opens the DGRP drawer from any entry point (price teaser or offer card).
  const openDgrpDrawer = (promoPosition) => {
    handlePromoClick("DGRP Offer", promoPosition, {
      advance_amount: dgrpAdvanceAmount,
      monthly_emi: dgrpMonthlyEmi,
      tenure_months: dgrpTenureMonths,
      is_diamond: isDgrpDiamond,
    });
    setIsDgrpDrawerOpen(true);
  };

  // Fetch the live Shopify price for the active variant, independent of the
  // backend's gold/diamond breakup lookup above. That breakup is served from the
  // Fastify backend's own in-memory price cache (see api/revalidate/route.js,
  // which pings it to clear on ISR revalidation) and can go stale on a different
  // schedule than Shopify itself — e.g. after a gold-rate sync pushes a new price
  // to Shopify but the backend's cached breakup total isn't refreshed yet. Cart
  // always reads Shopify's live price directly (cartSlice.js) and never shows
  // this drift, so PDP fetches the same live value here to stay in sync with it.
  useEffect(() => {
    if (!activeVariant?.id) return;

    const vid = getNumericId(activeVariant.id);
    const snapshotId = String(activeVariant.id);

    shopifyStorefrontFetch(VARIANT_PRICE_QUERY, { id: toShopifyGid(vid, "ProductVariant") })
      .then((liveData) => {
        const node = liveData?.node;
        if (!node) return;
        setLivePrice({
          variantId: snapshotId,
          price: node.price?.amount != null ? Number(node.price.amount) : null,
          comparePrice: node.compareAtPrice?.amount != null ? Number(node.compareAtPrice.amount) : null,
        });
      })
      .catch((err) => console.error("Live price fetch failed", err));
  }, [activeVariant]);

  // Product View GTM Trigger
  useEffect(() => {
    if (activeVariant || product) {
      const currentVariantId = String(activeVariant?.id || activeVariant?.shopifyId || "default");
      if (hasFiredProductView.current && previousVariantId.current === currentVariantId) {
        return;
      }
      previousVariantId.current = currentVariantId;
      hasFiredProductView.current = true;


      const productImageUrl = getValidSrc(activeVariant?.image || getColorSpecificImage(product, activeColor) || product.images?.[0]);
      const currentUrl = typeof window !== 'undefined' ? window.location.origin + `/products/${product.handle}` : "";

      const sellingPrice = Number(activeVariant?.price || product.price || 0);
      const originalPrice = Number(activeVariant?.compare_price || activeVariant?.compareAtPrice || product.compare_price || product.compareAtPrice || sellingPrice);

      const productViewData = {
        productId: getNumericId(product.shopifyId || product.id),
        sku: activeVariant?.sku || "",
        variantId: String(activeVariant?.id || activeVariant?.shopifyId || ""),
        vendorCode: product.vendor || "Lucira Jewelry",
        productName: product.title,
        productType: product.type || "",
        category: product.type || "",
        productUrl: currentUrl,
        productUrlw: `/products/${product.handle}`,
        thumbnailImage: productImageUrl,
        image: productImageUrl,
        price: sellingPrice,
        offerPrice: Number(originalPrice),
      };

      pushProductView(productViewData);
      // CRM webhook is a beacon; GTM push above stays synchronous.
      runWhenIdle(() => sendProductViewWebhook(user, productViewData));
    }
  }, [activeVariant, product, user]);

  // Scroll positioning on navigation is handled app-wide by <ScrollRestoration>
  // in the root layout. A local scrollTo(0, 0) here fired only once, post-paint,
  // and its cleanup flipped scrollRestoration back to "auto" on every PDP exit —
  // which let iOS Safari re-apply its own remembered offset while the page
  // streamed in content, opening the PDP mid-scroll.

  const fetchSimilar = async () => {
    if (similarProducts.length > 0) {
      setShowSimilar(true);
      return;
    }

    setLoadingSimilar(true);
    setShowSimilar(true);
    try {
      // Same source as the "From the Same Collection" grid below (and the
      // ProductCard drawer): the custom.from_the_same_collection_headless
      // metafield with the legacy matching_product fallback — see
      // lib/sameCollection.js. Cached per product, so this is instant when the
      // grid's own fetch has already run.
      let products = await fetchSameCollectionProducts(product.shopifyId || product.id);

      // Products without that metafield keep the previous behaviour.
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
    } catch (e) {
      console.error("Failed to fetch similar products", e);
    } finally {
      setLoadingSimilar(false);
    }
  };

  const handleGoldSelection = (metal, karat) => {
    if (metal === activeColor && karat === activeKarat) return;

    setActiveColor(metal);
    setActiveKarat(karat);

    let variant = findMatchingVariant(metal, karat, selectedSize);

    // If exact match with current size isn't found, pick the first available variant for this color
    if (!variant) {
      variant = product.variants?.find(v => {
        const vColor = String(v.color || "").toLowerCase().trim();
        const vKarat = String(v.metafields?.metal_purity || "").toLowerCase().trim();
        const vMetal = String(v.metafields?.metal_color || "").toLowerCase().trim();

        const targetKarat = String(karat || "").toLowerCase().trim();
        const targetMetal = String(metal || "").toLowerCase().trim();
        const targetColorFull = `${karat} ${metal}`.toLowerCase().trim();
        const targetColorSimple = `${metal}`.toLowerCase().trim();

        const metaMatch = vKarat && vMetal ? (vKarat === targetKarat && vMetal === targetMetal) : false;
        const colorMatch = vColor === targetColorFull || vColor === targetColorSimple;

        return (metaMatch || colorMatch) && v.inStock;
      }) || product.variants?.find(v => {
        const vColor = String(v.color || "").toLowerCase().trim();
        const vKarat = String(v.metafields?.metal_purity || "").toLowerCase().trim();
        const vMetal = String(v.metafields?.metal_color || "").toLowerCase().trim();

        const targetKarat = String(karat || "").toLowerCase().trim();
        const targetMetal = String(metal || "").toLowerCase().trim();
        const targetColorFull = `${karat} ${metal}`.toLowerCase().trim();
        const targetColorSimple = `${metal}`.toLowerCase().trim();

        const metaMatch = vKarat && vMetal ? (vKarat === targetKarat && vMetal === targetMetal) : false;
        const colorMatch = vColor === targetColorFull || vColor === targetColorSimple;

        return metaMatch || colorMatch;
      });
    }

    if (variant) {
      setActiveVariant(variant);
      if (variant.size && variant.size !== selectedSize) {
        setSelectedSize(variant.size);
      }
    }
  };

  const handleSizeSelection = (size) => {
    if (size === selectedSize) return;

    setSelectedSize(size);

    const variant = findMatchingVariant(activeColor, activeKarat, size);
    if (variant) setActiveVariant(variant);
  };

  // Helper to check if a specific color/karat combo is in stock (for any size)
  const isColorInStock = (metal, karat) => {
    return product.variants?.some(v => {
      const normalize = (s) => String(s || "").toLowerCase().replace(/kt/g, "k").trim();

      const vKarat = normalize(v.metafields?.metal_purity || "");
      const vMetal = normalize(v.metafields?.metal_color || "");

      const targetKarat = normalize(karat || "");
      const targetMetal = normalize(metal || "");

      if (vKarat && vMetal && vKarat === targetKarat && vMetal === targetMetal) {
        return v.inStock;
      }

      // Fallback to the old Color String match
      const vColor = normalize(v.color);
      const targetColorFull = normalize(`${karat} ${metal}`);
      const targetColorSimple = normalize(metal);
      return (vColor === targetColorFull || vColor === targetColorSimple) && v.inStock;
    });
  };

  // Helper to check if a specific size is in stock (for current color/karat)
  const isSizeInStock = (size) => {
    return product.variants?.some(v => {
      const normalize = (s) => String(s || "").toLowerCase().replace(/kt/g, "k").trim();

      const vKarat = normalize(v.metafields?.metal_purity || "");
      const vMetal = normalize(v.metafields?.metal_color || "");

      const targetKarat = normalize(activeKarat || "");
      const targetMetal = normalize(activeColor || "");

      const sizeMatch = String(v.size || "").trim() === String(size || "").trim();

      // Metafield Match
      if (vKarat && vMetal && vKarat === targetKarat && vMetal === targetMetal) {
        return sizeMatch && v.inStock;
      }

      // String Match Fallback
      const vColor = normalize(v.color);
      const targetColorFull = normalize(`${activeKarat} ${activeColor}`);
      const targetColorSimple = normalize(activeColor);

      return (vColor === targetColorFull || vColor === targetColorSimple) && sizeMatch && v.inStock;
    });
  };

  // Only surface sizes that actually exist for the currently selected
  // karat + metal combination. A product can carry, say, 14 sizes in 14KT
  // but a single size in 18KT; without this filter every size from every
  // combination would render even though no such variant exists in Shopify.
  const variantMatchesActiveCombo = (v) => {
    const normalize = (s) => String(s || "").toLowerCase().replace(/kt/g, "k").trim();

    const vKarat = normalize(v.metafields?.metal_purity || "");
    const vMetal = normalize(v.metafields?.metal_color || "");
    const targetKarat = normalize(activeKarat || "");
    const targetMetal = normalize(activeColor || "");

    // Prefer strict metafield matching when both are present.
    if (vKarat && vMetal) {
      return vKarat === targetKarat && vMetal === targetMetal;
    }

    // Fallback to the color string match used elsewhere in this component.
    const vColor = normalize(v.color);
    const targetColorFull = normalize(`${activeKarat} ${activeColor}`);
    const targetColorSimple = normalize(activeColor);
    return vColor === targetColorFull || vColor === targetColorSimple;
  };

  // Extract unique sizes for the active combination and sort them numerically.
  const comboSizes = Array.from(
    new Set((product.variants || []).filter(variantMatchesActiveCombo).map(v => v.size))
  );
  // Defensive fallback: if the combo match yields nothing (e.g. a product whose
  // variants lack metafields/color), keep the previous all-variants behaviour.
  // parseFloat, not Number: raw size values carry a unit suffix (e.g. "6.5 inch"
  // for bracelets), which Number() rejects outright as NaN — a comparator that
  // always returns NaN never reorders anything, silently falling back to
  // whatever order Shopify happens to return the variants in.
  const availableSizes = (comboSizes.length > 0
    ? comboSizes
    : Array.from(new Set(product.variants?.map(v => v.size) || []))
  ).sort((a, b) => parseFloat(a) - parseFloat(b));

  // const mounted = useMounted();
  const isMobileView = useMediaQuery("(max-width: 1023px)");
  // if (!mounted) return null;

  /* ------------------------------------------------------------------ *
   * Share-intent sheet (mobile PDP only)
   *
   * A screenshot cannot be detected on mobile web - no browser fires any
   * event for it. So we watch the two gestures that carry the same "I want
   * to save or send this" intent and are observable: copying a product
   * detail, and long-pressing a gallery image. See hooks/useShareIntent.js.
   * ------------------------------------------------------------------ */
  // The hook resolves the shareable URL at event time and hands it back on the
  // intent payload, so it always reflects the current ?variant= query.
  const [shareIntent, setShareIntent] = useState(null);

  const shareIntentImage = getValidSrc(
    activeVariant?.image ||
    getColorSpecificImage(product, activeColor) ||
    product.featuredImage ||
    product.media?.[0]?.url
  );

  const shareIntentSku = activeVariant?.sku || product?.variants?.[0]?.sku || "";
  const shareIntentPrice = formatPrice(currentPrice);
  const shareIntentComparePrice = currentComparePrice > currentPrice ? formatPrice(currentComparePrice) : null;

  // Plain functions, not useCallback: the hook keeps the handler in a ref, so
  // referential stability buys nothing and the React Compiler memoizes anyway.
  const shareIntentPromoPayload = (channel) => ({
    promo_id: "pdp share intent sheet",
    promo_name: product?.title || "",
    location_id: "pdp",
    product_id: getNumericId(product?.id),
    variant_id: getNumericId(activeVariant?.shopifyId || activeVariant?.id),
    sku: shareIntentSku,
    price: formatGtmPrice(currentPrice),
    ...(channel ? { share_channel: channel } : {}),
  });

  const handleShareIntent = (detected) => {
    setShareIntent(detected);

    // promoClick on sheet open, as specified. `promo_position` and
    // `share_intent_signal` carry WHICH detail the shopper grabbed - that is
    // the actual intent signal (SKU = asking a store, price = comparing).
    pushPromoClick({
      creative_name: "Share Intent Sheet",
      ...shareIntentPromoPayload(),
      promo_position: detected.trigger,
      share_intent_trigger: detected.trigger,
      share_intent_signal: detected.signal,
      copied_text: detected.copiedText || "",
    });
  };

  const handleShareIntentChannel = (channel) => {
    pushPromoClick({
      creative_name: `Share Intent Sheet - ${channel}`,
      ...shareIntentPromoPayload(channel),
      promo_position: shareIntent?.trigger || "",
      share_intent_signal: shareIntent?.signal || "",
    });
  };

  useShareIntent({
    // Mobile only, and never while the sheet is already up.
    enabled: isMobileView && !shareIntent,
    matchers: {
      title: product?.title,
      sku: shareIntentSku,
      prices: [shareIntentPrice, currentPrice, shareIntentComparePrice, currentComparePrice],
    },
    onIntent: handleShareIntent,
  });

  const renderEngravingContent = () => (
    <div className="flex-1 overflow-y-auto">
      {/* Ring Preview at the top with realistic metallic depth */}
      <div className="relative w-full aspect-[16/9] bg-[#FAF8F5] border-b border-[#EBE0D8]/60 flex items-center justify-center overflow-hidden">
        <Image
          src="/images/engraving_bg.jpg"
          alt="Ring band preview"
          fill
          className="object-cover"
        />
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          {engraving ? (
            <div
              style={{
                fontFamily: `var(--font-${engravingFont.toLowerCase()})`,
                textShadow: "0.5px 0.5px 1.5px rgba(255,255,255,0.85), -0.5px -0.5px 1px rgba(0,0,0,0.2)"
              }}
              className="text-[#3D3130] text-xl sm:text-2xl tracking-[0.15em] opacity-90 italic -translate-y-9 sm:-translate-y-9 select-none"
            >
              {engraving}
            </div>
          ) : (
            <div className="text-[#5A413F]/35 text-sm sm:text-base italic tracking-widest -translate-y-9 sm:-translate-y-9 select-none font-light">
              Preview will appear here
            </div>
          )}
        </div>
      </div>

      <div className="p-5 md:p-6 space-y-6">
        {/* Inner Engraving (Text Input directly under preview) */}
        <div className="space-y-2.5">
          <div className="flex justify-between items-center">
            <label className="text-sm font-semibold font-figtree text-[#1A1A1A]">
              Inner Engraving <span className="text-[#5A413F]">*</span>
            </label>
            <span className={cn(
              "text-[11px] font-figtree tracking-wide",
              engraving.length >= 8 ? "text-amber-600 font-semibold" : "text-gray-400 font-medium"
            )}>
              {engraving.length}/8 Characters
            </span>
          </div>

          <div className="flex gap-2.5 items-center">
            <div className="relative flex-1">
              <Input
                ref={engravingInputRef}
                value={engraving}
                maxLength={8}
                onChange={(e) => setEngraving(e.target.value)}
                placeholder="Type your text here"
                className="h-12 border-zinc-200 focus-visible:border-[#5A413F] focus-visible:ring-1 focus-visible:ring-[#5A413F] pr-4 text-base font-figtree rounded-[6px] transition-colors"
                style={{ fontFamily: `var(--font-${engravingFont.toLowerCase()})` }}
              />
            </div>
            <div className="flex gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => insertSymbol("♥")}
                className="w-12 h-12 flex items-center justify-center border border-zinc-200 rounded-[6px] hover:border-[#5A413F] hover:bg-[#FAF7F5] text-[#5A413F] transition-all active:scale-95 text-xl font-medium shadow-2xs cursor-pointer"
                title="Insert Heart"
              >
                ♥
              </button>
              <button
                type="button"
                onClick={() => insertSymbol("∞")}
                className="w-12 h-12 flex items-center justify-center border border-zinc-200 rounded-[6px] hover:border-[#5A413F] hover:bg-[#FAF7F5] text-[#5A413F] transition-all active:scale-95 text-xl font-medium shadow-2xs cursor-pointer"
                title="Insert Infinity"
              >
                ∞
              </button>
            </div>
          </div>
        </div>

        {/* Choose Font */}
        <div className="space-y-2.5">
          <label className="text-sm font-semibold font-figtree text-[#1A1A1A]">
            Choose a Font <span className="text-[#5A413F]">*</span>
          </label>
          <div className="grid grid-cols-2 gap-2.5">
            {["Lobster", "Yellowtail", "Satisfy", "ABeeZee"].map((font) => (
              <button
                key={font}
                type="button"
                onClick={() => setEngravingFont(font)}
                className={cn(
                  "h-12 px-3 rounded-[6px] border text-center flex items-center justify-center transition-all duration-200 cursor-pointer",
                  engravingFont === font
                    ? "border-[#5A413F] bg-[#FAF7F5] text-[#5A413F] ring-1 ring-[#5A413F] font-semibold shadow-2xs"
                    : "border-zinc-200 text-gray-700 bg-white hover:border-zinc-300 hover:bg-zinc-50/70"
                )}
              >
                <span style={{ fontFamily: `var(--font-${font.toLowerCase()})` }} className="text-[15px]">
                  Aa - {font}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Note (Cart & Checkout badge / nudge style) */}
        <div className="bg-[#FAF7F5] border border-[#EBE0D8] rounded-[8px] p-3 flex items-start gap-2.5">
          <Info size={15} className="text-[#5A413F] shrink-0 mt-0.5" />
          <p className="text-[12px] text-[#5A413F]/85 leading-relaxed font-figtree">
            <span className="font-semibold text-[#5A413F]">Note:</span> Text can only contain up to 8 English/alphanumeric characters (A-Z, a-z, 0-9) and special symbols (♥, ∞).
          </p>
        </div>
      </div>
    </div>
  );

  return (
    <div className={`w-full ${lobster.variable} ${yellowtail.variable} ${satisfy.variable} ${abeezee.variable}`}>
      <AtcBar
        isTopVisible={showTopAtc}
        isBottomVisible={showBottomAtc}
        product={product}
        activeVariant={activeVariant}
        onAddToCart={handleAddToCart}
        addingToCart={addingToCart}
        onToggleWishlist={handleToggleWishlist}
        isWishlisted={isWishlisted}
        wishlistLoading={wishlistLoading}
        pincode={hasConfirmedPincode ? localPincode : (localPincode?.length === 6 ? localPincode : (globalPincode || ""))}
      />
      {isMounted && isMobile && (
        <PdpSubHeader
          sectionRefs={{
            customize: customizeRef,
            delivery: deliveryRef,
            details: detailsSectionRef,
            reviews: reviewsRef,
          }}
        />
      )}
      <div className="w-[100%] lg:w-full lg:max-w-480 mx-auto lg:px-17">
        {/* Breadcrumb */}
        <Breadcrumb className="py-2 px-5 bg-[#f9f9f9] lg:bg-transparent lg:px-0 lg:py-4">
          <BreadcrumbList className="flex-nowrap gap-1.5 sm:gap-2 text-[11px] lg:text-[0.8125rem] leading-normal font-medium">
            <BreadcrumbItem>
              <BreadcrumbLink href="/collections" className="text-gray-600 hover:text-primary hover:underline underline-offset-4 whitespace-nowrap">Collections</BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator className="shrink-0 text-gray-400 [&>svg]:size-3" />
            <BreadcrumbItem>
              <BreadcrumbLink href={`/collections/${slugify(product.type)}`} className="text-gray-600 hover:text-primary hover:underline underline-offset-4 whitespace-nowrap">{product.type}</BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator className="shrink-0 text-gray-400 [&>svg]:size-3" />
            <BreadcrumbItem className="min-w-0">
              <BreadcrumbPage className="truncate font-medium text-black">{product.title}</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>


        <div className="grid grid-cols-1 lg:grid-cols-[1fr_340px] xl:grid-cols-[1fr_420px] 2xl:grid-cols-[1fr_530px] gap-5 lg:gap-10 items-start">
          {/* Left: Product Gallery */}
          <ProductGallery
            media={product.media || []}
            title={product.title}
            activeColor={activeColor}
            onViewSimilar={fetchSimilar}
            hasSimilar={true}
            product={product}
            activeVariant={activeVariant}
          />
          {/* Right: Product Info */}
          <div className="w-full px-5 lg:px-0">
            <div className="space-y-4">
              {/* Title */}
              <div className="w-full">
                <div className="space-y-[12px]">
                  <h1 className="text-[1.0625rem] sm:text-lg lg:text-xl font-semibold leading-[1.25] lg:leading-[1.2] tracking-tight text-black">
                    {product.title}
                  </h1>
                  <div className="flex justify-between gap-2 items-center">
                    {/* Spec line + social-proof badge, grouped left (badge hugs the spec line) */}
                    <div className="flex items-center gap-2 min-w-0">
                      {(() => {
                        const variantMeta = activeVariant?.metafields;
                        const prodMeta = product.productMetafields;
                        const pricingDiamond = priceBreakup?.diamond_info;
                        const ornaverseComp = parseOrnaverseComponent(variantMeta?.components || prodMeta?.components);

                        // Find the first diamond component for summary display
                        const firstDiamond = ornaverseComp?.components?.find(c =>
                          (c.item_group_name === "Diamond" || (c.quality_code && c.quality_code !== "NA")) && (parseFloat(c.weight) > 0 || parseInt(c.pieces) > 0)
                        );

                        const variantDiamonds = variantMeta?.diamonds?.filter(d => parseFloat(d.weight) > 0 || parseInt(d.pieces) > 0) || [];
                        const isDiamondProduct = !!firstDiamond || variantDiamonds.length > 0 || (!!pricingDiamond && (parseFloat(pricingDiamond.carat) > 0 || parseInt(pricingDiamond.pcs) > 0));

                        const parts = [];

                        if (isDiamondProduct) {
                          // 1. Diamond Quality
                          const quality = (firstDiamond?.quality_code && firstDiamond?.stone_color_code && firstDiamond.quality_code !== "NA" && firstDiamond.stone_color_code !== "NA")
                            ? `${firstDiamond.quality_code}, ${firstDiamond.stone_color_code}`
                            : (firstDiamond?.purity || variantDiamonds[0]?.quality || (pricingDiamond?.color && pricingDiamond?.clarity ? `${pricingDiamond.clarity}, ${pricingDiamond.color}` : pricingDiamond?.title) || prodMeta?.quality);

                          // 2. Diamond Carat
                          const totalWeight = variantDiamonds.length > 0 ? variantDiamonds.reduce((sum, d) => sum + parseFloat(d.weight || 0), 0) : 0;
                          const carat = totalWeight > 0
                            ? `${Number(totalWeight.toFixed(3))}ct`
                            : (firstDiamond?.weight ? `${firstDiamond.weight}ct` : (pricingDiamond?.carat ? `${pricingDiamond.carat}ct` : prodMeta?.carat_range));

                          if (quality && quality !== "NA") parts.push(quality);
                          if (carat && carat !== "NA" && !String(carat).startsWith("0ct")) parts.push(carat);
                        }

                        // If no diamond parts were added, or it's not a diamond product, show metal purity
                        if (parts.length === 0) {
                          let metalPurity = variantMeta?.metal_purity || activeKarat;
                          const karatKey = String(activeKarat || "").replace(/s+/g, "").toLowerCase();
                          const isPlatinum = karatKey === "plt" || karatKey === "pt950" || karatKey === "platinum" || String(product.title).toLowerCase().includes("platinum");

                          if (metalPurity) {
                            const mp = String(metalPurity).replace(/\s+/g, "").toLowerCase();
                            if (mp === "9k" || mp === "9kt" || mp === "9ct") metalPurity = "9KT";
                            else if (mp === "pt950" || mp === "plt" || mp === "platinum") metalPurity = "PLT";
                          } else if (isPlatinum) {
                            metalPurity = "PLT";
                          }

                          if (metalPurity) parts.push(metalPurity);
                        }

                        // 3. Metal Weight
                        const weightVal = variantMeta?.metal_weight || prodMeta?.weight;
                        const weight = weightVal ? `${weightVal}${String(weightVal).toLowerCase().includes('g') ? '' : 'g'}` : null;
                        if (weight) parts.push(weight);

                        if (parts.length === 0) return null;

                        return (
                          <p className="font-figtree text-[11px] min-[375px]:text-xs lg:text-sm font-medium text-gray-800 tracking-tight truncate">
                            {parts.join(" · ")}
                          </p>
                        );
                      })()}
                      <ProductSocialProofBand socialProof={socialProof} />
                    </div>
                    {/* Rating */}
                    {(reviewStats.count > 0) && (
                      <div
                        className="flex shrink-0 items-center gap-1 cursor-pointer hover:opacity-80 transition-opacity"
                        onClick={() => handleSafeScroll(reviewsRef)}
                      >
                        <Star
                          size={14}
                          fill="currentColor"
                          className="text-amber-400"
                        />
                        <span className="font-figtree text-[11px] min-[375px]:text-xs lg:text-sm font-semibold text-gray-800 tracking-tight">
                          {parseFloat(reviewStats.average).toFixed(1)} ({reviewStats.count})
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Price */}
              <div className="w-full">
                <div className="flex flex-row flex-wrap items-center justify-between gap-2 xl:gap-3">
                  <div className="flex flex-wrap items-center gap-2 xl:gap-3">
                    <span className="flex items-baseline gap-2">
                      <span className="text-lg md:text-2xl leading-tight font-bold text-black">&#8377;{formatPrice(currentPrice)}</span>
                      {currentComparePrice > currentPrice && (
                        <span className="text-base md:text-[1.375rem] leading-tight font-medium text-[#909090] line-through decoration-1">
                          &#8377;{formatPrice(currentComparePrice)}
                        </span>
                      )}
                    </span>
                    {currentComparePrice > currentPrice && (
                      <span className="shrink-0 bg-[#ECF7F2] text-[#189351] text-xs md:text-sm leading-none md:leading-none font-semibold px-2 py-1.5 rounded-[4px]">
                        {Math.round((1 - currentPrice / currentComparePrice) * 100)}% OFF
                      </span>
                    )}
                  </div>
                  <button
                    onClick={() => handleSafeScroll(productDetailsRef)}
                    className="text-xs sm:text-sm lg:max-xl:text-xs font-medium text-gray-800 underline underline-offset-4 decoration-gray-400 hover:text-black hover:decoration-black transition-colors hover:cursor-pointer sm:ml-auto whitespace-nowrap">
                    See Savings Breakup
                  </button>
                </div>

                <p className="text-xs lg:text-[0.8125rem] text-gray-500 font-medium mt-1">
                  Inclusive of all taxes.
                </p>
              </div>

              {/* Savings Banners Slider */}
              {(() => {
                const raw = priceBreakup?.raw_breakup;
                const diamondDiscount = raw?.diamond?.discount_percent || 0;
                const mcDiscount = raw?.making_charges?.discount_percent || 0;
                const isDiamondJewelry = (raw?.diamond?.final || 0) > 0;
                const currentTotalPrice = activeVariant?.price || 0;
                const isGoldCoinEligible = isDiamondJewelry && currentTotalPrice >= goldCoinConfig.threshold;

                const slides = [];

                // if (currentTotalPrice >= 30000) {
                //   slides.push({
                //     icon: (
                //       <img 
                //         src="https://cdn.shopify.com/s/files/1/0739/8516/3482/files/necklace_8ab6afc5-2f06-4bf9-b04d-1bd0b3343d87.png" 
                //         alt="Free Pendant" 
                //         className="w-5 h-5 object-contain inline-block align-middle"
                //       />
                //     ),
                //     text: <>Free <span className="font-bold text-black">Diamond Pendant</span> Worth ₹10,000/-</>
                //   });
                // }

                if (diamondDiscount > 0) {
                  slides.push({
                    icon: (
                      <img
                        src="https://cdn.shopify.com/s/files/1/0739/8516/3482/files/basil_diamond-outline_1.png?v=1782295703"
                        alt="Diamond Discount"
                        className="w-[1.125rem] h-[1.125rem] object-contain"
                      />
                    ),
                    text: <>You&rsquo;re saving flat <span className="font-bold text-black">{diamondDiscount}% OFF</span> on diamond prices.</>
                  });
                }
                if (mcDiscount > 0) {
                  slides.push({
                    icon: (
                      <img
                        src="https://cdn.shopify.com/s/files/1/0739/8516/3482/files/image_3147_5.png?v=1782295698"
                        alt="Making Charges Discount"
                        className="w-[1.125rem] h-[1.125rem] object-contain"
                      />
                    ),
                    text: <>You&rsquo;re saving flat <span className="font-bold text-black">{mcDiscount}% OFF</span> on making charges.</>
                  });
                }
                if (isGoldCoinEligible && goldCoinConfig.enabled) {
                  slides.push({
                    icon: "🪙",
                    text: <>{goldCoinConfig.message || "Complimentary Gold Coin available on this order"}</>
                  });
                }

                if (slides.length === 0) return null;

                return (
                  <div className="mt-4 -mr-5 md:mr-0">
                    <Swiper
                      spaceBetween={12}
                      slidesOffsetAfter={32}
                      slidesPerView={'auto'}
                      speed={1200}
                      grabCursor={true}
                      allowTouchMove={true}
                      touchStartPreventDefault={false}
                      loop={slides.length > 2}
                      className="w-full md:[mask-image:linear-gradient(to_right,black_calc(100%-32px),transparent)]"
                    >
                      {slides.map((slide, idx) => (
                        <SwiperSlide key={`promo-slide-${idx}`} style={{ width: 'auto', display: 'flex' }}>
                          <div className="relative rounded-[0.25rem] px-3.5 py-2.5 flex items-center gap-2 bg-[#F1E4D14A] h-full w-fit whitespace-nowrap">
                            {/* Drawn rather than a CSS dashed border, whose dashes are too short for the design. */}
                            <svg className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden="true">
                              <rect x="0.5" y="0.5" style={{ width: "calc(100% - 1px)", height: "calc(100% - 1px)" }} rx="3.5" fill="none" stroke="#E9DAC5" strokeWidth="1" strokeDasharray="5 4.5" />
                            </svg>
                            <span className="flex items-center text-base leading-none shrink-0">{slide.icon}</span>
                            <p className="font-figtree font-medium text-[0.8125rem] md:text-[0.875rem] leading-[1.4] tracking-normal text-black whitespace-normal md:whitespace-nowrap">
                              {slide.text}
                            </p>
                          </div>
                        </SwiperSlide>
                      ))}
                    </Swiper>
                  </div>
                );
              })()}
            </div>

            <Separator className="mt-4 bg-gray-200" />

            <div className="space-y-6 mt-4">
              {/* Mobile Customizer */}
              <div ref={customizeRef} className="lg:hidden space-y-4 mb-4">
                <ProductCustomizerMobile
                  activeColor={activeColor}
                  activeKarat={activeKarat}
                  selectedSize={selectedSize}
                  handleGoldSelection={handleGoldSelection}
                  handleSizeSelection={handleSizeSelection}
                  availableSizes={availableSizes}
                  product={product}
                  isColorInStock={isColorInStock}
                  isSizeInStock={isSizeInStock}
                  nearestStore={nearestStore}
                  availableStores={availableStores}
                  availableStoreCount={availableStoreCount}
                  deliveryInfo={deliveryInfo}
                  getStoreDisplayName={getStoreDisplayName}
                  currentPrice={formatPrice(currentPrice)}
                  currentComparePrice={formatPrice(currentComparePrice)}
                />

                {availableSizes.length > 0 && availableSizes[0] !== null && availableSizes[0] !== undefined && (
                  <p className="text-sm text-black font-medium">Didn&apos;t get the size right? We&apos;ll exchange it.</p>
                )}

                {renderDispatchBanner()}
              </div>

              {/* Desktop Selection Blocks */}
              <div className="hidden lg:block space-y-6">
                {/* Gold Selection */}
                {(() => {
                  const combinations = [];
                  product.variants?.forEach(v => {
                    const karat = v.metafields?.metal_purity || String(v.color || v.title || "").split(" ")[0];
                    const metal = v.metafields?.metal_color || String(v.color || v.title || "").split(" ").slice(1).join(" ");

                    if (karat && metal && !combinations.find(c => c.karat === karat && c.metal === metal)) {
                      combinations.push({ karat, metal });
                    }
                  });

                  if (combinations.length <= 1) return null;

                  // Sort combinations based on collection context
                  const handles = product.collectionHandles || [];
                  const isStrict9kt = collectionContext === "9kt-collection" &&
                    handles.includes("9kt-collection") &&
                    !handles.some(h => h !== "9kt-collection" && h !== "all" && h !== product.type?.toLowerCase() &&
                      ["sports-collection", "cotton-candy", "hexa-collection", "solitaire-collection"].includes(h));

                  const karatOrder = ["9KT", "14KT", "18KT"];
                  const metalOrder = ["Yellow Gold", "Rose Gold", "White Gold"];

                  combinations.sort((a, b) => {
                    const aKaratVal = parseInt(String(a.karat).replace(/\D/g, ""), 10) || 0;
                    const bKaratVal = parseInt(String(b.karat).replace(/\D/g, ""), 10) || 0;

                    if (aKaratVal !== bKaratVal) return aKaratVal - bKaratVal;

                    const aMetalIdx = metalOrder.findIndex(m => a.metal.toLowerCase().includes(m.split(" ")[0].toLowerCase()));
                    const bMetalIdx = metalOrder.findIndex(m => b.metal.toLowerCase().includes(m.split(" ")[0].toLowerCase()));

                    return (aMetalIdx === -1 ? 99 : aMetalIdx) - (bMetalIdx === -1 ? 99 : bMetalIdx);
                  });

                  const colorMap = {
                    yellow: "linear-gradient(147.45deg, #c59922 17.98%, #ead59e 48.14%, #c59922 83.84%)",
                    rose: "linear-gradient(154.36deg, #f2b5b5 10.36%, #f8dbdb 68.09%)",
                    white: "linear-gradient(143.06deg, #dfdfdf 29.61%, #f3f3f3 48.83%, #dfdfdf 66.43%)",
                    platinum: "linear-gradient(154.03deg, #DDDDDD 27.25%, #FFFFFF 47.58%, #DDDDDD 74.61%)",
                  };

                  return (
                    <div className="space-y-3">
                      <div className="text-base font-semibold">
                        Select Gold Color & Karat: <span className="text-gray-700 font-medium ml-1">{activeKarat} {activeColor?.includes("-") ? activeColor.replace(" Gold", "") : activeColor}</span>
                      </div>
                      <div className="grid grid-cols-3 gap-3">
                        {combinations.map(({ karat, metal }) => {
                          let colorClass = colorMap.yellow;
                          const lowerMetal = metal.toLowerCase();
                          if (lowerMetal.includes("yellow") && lowerMetal.includes("white")) {
                            colorClass = "linear-gradient(to right, #c59922 50%, #dfdfdf 50%)";
                          } else if (lowerMetal.includes("rose") && lowerMetal.includes("white")) {
                            colorClass = "linear-gradient(to right, #f2b5b5 50%, #dfdfdf 50%)";
                          } else if (lowerMetal.includes("white")) {
                            colorClass = colorMap.white;
                          } else if (lowerMetal.includes("rose")) {
                            colorClass = colorMap.rose;
                          } else if (lowerMetal.includes("platinum")) {
                            colorClass = colorMap.platinum;
                          }

                          const normalize = (s) => String(s || "").toLowerCase().replace(/kt/g, "k").trim();
                          const isActive = normalize(activeColor) === normalize(metal) && normalize(activeKarat) === normalize(karat);

                          return (
                            <GoldOption
                              key={`${karat}-${metal}`}
                              metal={metal.includes("-") ? metal.replace(" Gold", "") : metal}
                              karat={karat}
                              onClick={() => handleGoldSelection(metal, karat)}
                              active={isActive}
                              color={colorClass}
                              inStock={isColorInStock(metal, karat)}
                            />
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}

                {/* Ring Size */}
                <div className="space-y-4">
                  {availableSizes.length > 0 && availableSizes[0] !== null && availableSizes[0] !== undefined && (
                    <>
                      <div className="flex justify-between items-center text-sm">
                        <span className="font-semibold text-base">Select {(product.type || "").replace(/s$/, "")} Size: <span className="text-gray-700 font-medium ml-1">{formatSizeLabel(selectedSize)}{/inch/i.test(formatSizeLabel(selectedSize)) ? "" : " IND"}</span></span>
                        {String(product.type || "").toLowerCase().includes("ring") && (
                          <SizeGuideSheet product={product}>
                            <button
                              className="text-sm font-medium underline underline-offset-4 decoration-gray-300 hover:cursor-pointer"
                              onClick={() => handlePromoClick('Size Guide Clicked', null, { location_id: 'pdp' }, true)}
                            >
                              Size Guide
                            </button>
                          </SizeGuideSheet>
                        )}
                      </div>

                      {String(product.type || "").toLowerCase().includes("ring") && (
                        <Dialog>
                          <DialogTrigger asChild>
                            <div
                              className="bg-[#F8F9FA] rounded flex items-center gap-4 px-4 py-2.5 border border-gray-100 cursor-pointer hover:bg-gray-50 transition-colors"
                              onClick={() => handlePromoClick('Size guide video bar', null, { location_id: 'pdp' }, true)}
                            >
                              <div className="bg-white rounded shadow-sm">
                                <Image loader={shopifyLoader} src="https://cdn.shopify.com/s/files/1/0739/8516/3482/files/Sizing_A_ring_thumb_fead0dba-6cb0-4c0c-95d1-e0b673d42401.jpg" alt="Video Icon" aspect-ratio="3/4" width={60} height={25} />
                                {/* <Video size={16} fill="black" /> */}
                              </div>
                              <span className="text-base text-black">
                                Watch this quick video to measure your ring right.
                              </span>
                            </div>
                          </DialogTrigger>

                          <DialogContent className="sm:max-w-[800px] p-0 overflow-hidden border-none bg-transparent shadow-none">
                            <DialogHeader className="sr-only">
                              <DialogTitle>Ring Measurement Tutorial</DialogTitle>
                            </DialogHeader>

                            <div className="relative w-full aspect-video bg-black rounded overflow-hidden">
                              <video
                                src="https://cdn.shopify.com/videos/c/o/v/b6bd45e165384f7bb50a9598b5986822.mp4"
                                className="w-full h-full"
                                autoPlay
                                muted
                                playsInline
                                controls
                              />
                            </div>
                          </DialogContent>
                        </Dialog>
                      )}

                      <div className={product.type === "Bracelets" ? 'grid grid-cols-[repeat(auto-fit,minmax(100px,1fr))] gap-3' : "grid grid-cols-7 gap-3"}>
                        {availableSizes.map(sizeStr => {
                          const inStock = isSizeInStock(sizeStr);
                          return (
                            <button
                              key={`size-${sizeStr}`}
                              type="button"
                              aria-pressed={sizeStr === selectedSize}
                              onClick={() => handleSizeSelection(sizeStr)}
                              className={`relative border rounded h-11 px-0.5 flex items-center justify-center text-sm text-black cursor-pointer transition-colors ${OPTION_FOCUS} ${sizeStr === selectedSize
                                ? `${OPTION_SELECTED} font-semibold`
                                : `${OPTION_IDLE} font-medium`
                                }`}
                            >
                              {formatSizeLabel(sizeStr)}
                              {inStock && <span className="absolute top-1.5 left-1.5 w-1.5 h-1.5 bg-[#2DB36F] rounded-full"><span className="sr-only">In stock</span></span>}
                            </button>
                          );
                        })}
                      </div>
                      <p className="text-sm text-black font-medium">Didn&apos;t get the size right? We&apos;ll exchange it.</p>
                    </>
                  )}
                  {renderDispatchBanner()}
                </div>
              </div>

              <Separator className="bg-gray-200" />
            </div>

            <div className="space-y-2 mb-4">
              <Drawer open={showSimilar} onOpenChange={setShowSimilar}>
                <DrawerContent className="max-h-[90vh] h-[90vh] bg-white rounded-t-[20px] flex flex-col">
                  <div className="mx-auto w-full flex flex-col h-full overflow-hidden">
                    <DrawerHeader className="px-10 py-6 flex flex-row items-center justify-between border-b border-zinc-100 !text-left !flex-row shrink-0">
                      <DrawerTitle className="text-xl font-medium text-black uppercase">VIEW SIMILAR</DrawerTitle>
                      <DrawerClose asChild>
                        <button className="text-zinc-400 hover:text-black transition-colors hover:cursor-pointer p-1">
                          <X size={22} strokeWidth={1.5} />
                        </button>
                      </DrawerClose>
                    </DrawerHeader>

                    <div className="sm:px-10 sm:py-10 px-5 py-5 overflow-y-auto flex-1">
                      {loadingSimilar ? (
                        <div className="flex flex-col items-center justify-center py-20 gap-4 w-full">
                          <Loader2 className="animate-spin text-zinc-400" size={40} />
                          <p className="text-sm font-bold uppercase tracking-widest text-zinc-400">Searching matching designs...</p>
                        </div>
                      ) : similarProducts.length > 0 ? (
                        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 sm:gap-x-8 gap-x-4 sm:gap-y-12 gap-y-6 pb-10">
                          {similarProducts.slice(0, 10).map((item) => (
                            <div key={item.shopifyId || item._id || item.id} className="space-y-4">
                              <Link href={`/products/${item.handle}`} prefetch={false} onClick={() => setShowSimilar(false)} className="block space-y-4 group">
                                <div className="aspect-square relative rounded-md bg-[#F9F9F9] overflow-hidden transition-all duration-300 group-hover:bg-[#f3f3f3]">
                                  <Image
                                    src={getValidSrc(item.image)}
                                    alt={item.title || "Similar product"}
                                    fill
                                    unoptimized={String(item.image).includes("cdn.shopify.com") || String(item.image).includes("myshopify.com")}
                                    className="w-full h-full object-contain p-4 mix-blend-multiply transition-transform duration-500 group-hover:scale-105"
                                  />
                                </div>
                                <div className="space-y-2 px-0">
                                  <h4 className="text-[13px] font-normal text-zinc-900 line-clamp-1 leading-relaxed tracking-tight">{item.title}</h4>
                                  <div className="space-y-2">
                                    <div className="flex items-center gap-2">
                                      <p className="text-[14px] font-bold text-black tracking-tight">₹{formatPrice(item.price)}</p>
                                      {(Number(item.compare_price || item.compareAtPrice || 0) > Number(item.price || 0)) && (
                                        <p className="text-[12px] text-zinc-400 line-through font-medium">₹{formatPrice(item.compare_price || item.compareAtPrice)}</p>
                                      )}
                                    </div>
                                    <div className="flex items-center gap-1 group/link">
                                      <span className="text-[10px] font-bold text-zinc-900 uppercase tracking-widest border-b border-zinc-200 pb-0.5 group-hover/link:border-black transition-colors">
                                        VIEW DETAILS
                                      </span>
                                      <ChevronRight size={10} className="text-zinc-900" />
                                    </div>
                                  </div>
                                </div>
                              </Link>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="flex flex-col items-center justify-center py-20 text-center gap-4 w-full">
                          <div className="w-16 h-16 bg-zinc-50 rounded-full flex items-center justify-center">
                            <Copy className="text-zinc-300" size={30} />
                          </div>
                          <p className="font-bold text-zinc-500 uppercase tracking-widest text-sm">No similar items found for this design.</p>
                        </div>
                      )}
                    </div>
                  </div>
                </DrawerContent>
              </Drawer>
            </div>

            <div ref={mainAtcRef} className="mb-6">
              <div className="flex gap-2">
                <button
                  onClick={() => handleAddToCart("pdp page cta")}
                  disabled={addingToCart}
                  className="flex-1 h-12 md:h-14 bg-primary text-white font-semibold text-base rounded-sm flex items-center justify-center gap-2 disabled:opacity-70 hover:bg-[#8F5D5D] transition-colors hover:cursor-pointer tracking-wider relative overflow-hidden shimmer-btn"
                >
                  {addingToCart ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      ADDING...
                    </>
                  ) : (
                    <span className="flex items-center justify-center">
                      {isMounted && (
                        <motion.span
                          initial={{ width: 0, marginRight: 0, x: -350 }}
                          animate={{
                            width: [0, 0, 28],
                            marginRight: [0, 0, 8],
                            x: [-350, 0]
                          }}
                          transition={{
                            ease: [0.16, 1, 0.3, 1],
                            x: { duration: 2.2, delay: 2 },
                            width: { duration: 2.2, times: [0, 0.6, 1], delay: 2 },
                            marginRight: { duration: 2.2, times: [0, 0.6, 1], delay: 2 }
                          }}
                          className="flex items-center justify-center shrink-0 overflow-hidden"
                        >
                          <svg width={28} height={18} viewBox="0 0 23 22" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ width: "28px", height: "18px" }}>
                            <path d="M1 1H3L4.07085 6M4.07085 6L5.66 13.42C5.75758 13.8749 6.01067 14.2815 6.37571 14.5699C6.74075 14.8582 7.19491 15.0103 7.66 15H17.44C17.8952 14.9993 18.3365 14.8433 18.691 14.5578C19.0456 14.2724 19.2921 13.8745 19.39 13.43L21.04 6H4.07085ZM7.95 19.95C7.95 20.5023 7.50228 20.95 6.95 20.95C6.39772 20.95 5.95 20.5023 5.95 19.95C5.95 19.3977 6.39772 18.95 6.95 18.95C7.50228 18.95 7.95 19.3977 7.95 19.95ZM18.95 19.95C18.95 20.5023 18.5023 20.95 17.95 20.95C17.3977 20.95 16.95 20.5023 16.95 19.95C16.95 19.3977 17.3977 18.95 17.95 18.95C18.5023 18.95 18.95 19.3977 18.95 19.95Z" stroke="white" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
                          </svg>
                        </motion.span>
                      )}
                      <span>ADD TO CART</span>
                    </span>
                  )}
                </button>
                <Button
                  variant="outline"
                  size="icon"
                  onClick={handleToggleWishlist}
                  disabled={wishlistLoading}
                  className={`h-12 w-12 md:h-14 md:w-14 shrink-0 rounded border-gray-200 bg-white shadow-none transition-colors hover:bg-white hover:border-gray-300 hover:cursor-pointer group/wish ${isWishlisted ? "text-rose-500" : "text-black"}`}
                >
                  <Heart
                    size={24}
                    fill={isWishlisted ? "currentColor" : "none"}
                    className={`transition-colors ${isWishlisted ? "text-rose-500" : "text-black group-hover/wish:text-rose-500"}`}
                  />
                </Button>
              </div>
            </div>

            {/* DGRP Entry Banner */}
            {isDgrpEligible && (
              <div className="mb-6">
                <DgrpPdpBanner
                  advanceAmount={dgrpAdvanceAmount}
                  monthlyEmi={dgrpMonthlyEmi}
                  tenureMonths={dgrpTenureMonths}
                  isDiamond={isDgrpDiamond}
                  onClick={() => openDgrpDrawer("PDP DGRP Banner")}
                />
              </div>
            )}

            {/* Engraving */}
            {hasEngraving && (
              <div className="mb-6">
                <div className="space-y-2">
                  <h3 className="font-semibold text-base">Complimentary Engraving (optional)</h3>
                  <p className="text-sm text-black leading-relaxed font-medium">
                    Personalise your ring with a custom engraving. Your chosen message will
                    be carefully laser-engraved on the inner band.
                  </p>
                </div>

                <div className="flex gap-4 items-center mt-4 group cursor-pointer" onClick={() => {
                  setIsEngravingDrawerOpen(true);
                }}>
                  <div className="relative flex-1">
                    <div className="h-12 bg-white border border-gray-300 rounded px-4 flex items-center text-gray-400 text-sm group-hover:border-primary transition-colors">
                      {savedEngraving.text ? (
                        <span style={{ fontFamily: `var(--font-${savedEngraving.font.toLowerCase()})` }} className="text-black text-base">
                          {savedEngraving.text}
                        </span>
                      ) : (
                        "Type your text here"
                      )}
                    </div>
                    <Button variant="ghost" className="absolute right-2 top-1/2 -translate-y-1/2 text-sm font-bold text-gray-400 group-hover:text-primary rounded">
                      ENGRAVE
                    </Button>
                  </div>
                </div>

                {isMobile ? (
                  <MobileSheet
                    isOpen={isEngravingDrawerOpen}
                    onClose={() => setIsEngravingDrawerOpen(false)}
                    detents={[0.9]}
                  >
                    <MobileSheet.Container className={`z-[499] bg-white ${lobster.variable} ${yellowtail.variable} ${satisfy.variable} ${abeezee.variable}`}>
                      <MobileSheet.Header />
                      <MobileSheet.Content>
                        <div className="flex flex-col h-full bg-white">
                          <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
                            <h2 className="text-base font-semibold font-figtree text-[#1A1A1A]">Engraving</h2>
                            <button onClick={() => setIsEngravingDrawerOpen(false)} className="p-1.5 text-gray-400 hover:text-black rounded-full hover:bg-gray-100 transition-colors">
                              <X size={20} />
                            </button>
                          </div>
                          {renderEngravingContent()}
                          <div className="p-4 border-t border-gray-100 bg-white">
                            <Button
                              onClick={handleSaveEngraving}
                              className="w-full h-12 font-figtree font-semibold rounded-[6px] bg-[#5A413F] hover:bg-[#4A312F] text-white uppercase tracking-wider disabled:opacity-40 transition-all shadow-sm"
                              disabled={!engraving}
                            >
                              SAVE
                            </Button>
                          </div>
                        </div>
                      </MobileSheet.Content>
                    </MobileSheet.Container>
                    <MobileSheet.Backdrop />
                  </MobileSheet>
                ) : (
                  <Sheet open={isEngravingDrawerOpen} onOpenChange={setIsEngravingDrawerOpen}>
                    <SheetContent showCloseButton={false} side="right" className={`w-full sm:max-w-[450px] p-0 flex flex-col bg-white ${lobster.variable} ${yellowtail.variable} ${satisfy.variable} ${abeezee.variable}`}>
                      <SheetHeader className="px-6 py-5 border-b border-gray-100 flex flex-row items-center justify-between space-y-0">
                        <SheetTitle className="text-base font-semibold font-figtree text-[#1A1A1A]">Engraving</SheetTitle>
                        <SheetClose asChild>
                          <button className="text-zinc-400 hover:text-black transition-colors hover:cursor-pointer p-1.5 rounded-full hover:bg-gray-100">
                            <X size={20} />
                          </button>
                        </SheetClose>
                      </SheetHeader>

                      {renderEngravingContent()}

                      <div className="p-6 border-t border-gray-100 bg-white">
                        <Button
                          onClick={handleSaveEngraving}
                          className="w-full h-12 font-figtree font-semibold rounded-[6px] bg-[#5A413F] hover:bg-[#4A312F] text-white uppercase tracking-wider disabled:opacity-40 transition-all shadow-sm"
                          disabled={!engraving}
                        >
                          SAVE
                        </Button>
                      </div>
                    </SheetContent>
                  </Sheet>
                )}

                {savedEngraving.text && (
                  <div className="mt-3 flex items-center gap-2 text-[#5A413F] font-semibold text-sm bg-[#FAF7F5] w-fit px-3.5 py-1.5 rounded-full border border-[#EBE0D8]">
                    <Check size={14} className="text-[#5A413F]" />
                    Engraving Saved:
                    <span style={{ fontFamily: `var(--font-${savedEngraving.font.toLowerCase()})` }} className="ml-1 text-base underline decoration-dotted">
                      {savedEngraving.text}
                    </span>
                    <button
                      onClick={() => {
                        setSavedEngraving({ text: "", font: "" });
                        setEngraving("");
                      }}
                      className="ml-2 p-1 hover:bg-[#5A413F]/10 rounded-full transition-colors text-[#5A413F]/70 hover:text-[#5A413F]"
                      title="Remove Engraving"
                    >
                      <X size={12} />
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Features */}
            <div className="space-y-4">
              <div className="grid grid-cols-2 md:grid-cols-2 gap-y-3.5 gap-x-4 xl:gap-x-5 py-1 text-[11.5px] 2xl:text-[12.5px] font-medium text-[#2B2321]">
                <Feature
                  icon={
                    <svg width="22" height="22" viewBox="0 0 26 26" fill="none" xmlns="http://www.w3.org/2000/svg">
                      <path d="M21.125 18.9583C21.125 19.6766 20.8397 20.3655 20.3317 20.8734C19.8238 21.3813 19.135 21.6667 18.4167 21.6667C17.6984 21.6667 17.0095 21.3813 16.5016 20.8734C15.9937 20.3655 15.7083 19.6766 15.7083 18.9583C15.7083 18.24 15.9937 17.5512 16.5016 17.0433C17.0095 16.5353 17.6984 16.25 18.4167 16.25C19.135 16.25 19.8238 16.5353 20.3317 17.0433C20.8397 17.5512 21.125 18.24 21.125 18.9583ZM10.2917 18.9583C10.2917 19.6766 10.0063 20.3655 9.49841 20.8734C8.9905 21.3813 8.30163 21.6667 7.58333 21.6667C6.86504 21.6667 6.17616 21.3813 5.66825 20.8734C5.16034 20.3655 4.875 19.6766 4.875 18.9583C4.875 18.24 5.16034 17.5512 5.66825 17.0433C6.17616 16.5353 6.86504 16.25 7.58333 16.25C8.30163 16.25 8.9905 16.5353 9.49841 17.0433C10.0063 17.5512 10.2917 18.24 10.2917 18.9583ZM21.125 18.9585H10.2917M21.1251 18.9585H21.9517C22.19 18.9585 22.3092 18.9585 22.4088 18.9455C22.7675 18.9008 23.101 18.7379 23.3566 18.4824C23.6123 18.227 23.7755 17.8936 23.8204 17.535C23.8334 17.4342 23.8334 17.3151 23.8334 17.0767V14.0835C23.8334 12.2159 23.0915 10.4249 21.771 9.10429C20.4504 7.78372 18.6593 7.04183 16.7917 7.04183M16.2501 16.7918V7.5835C16.2501 6.05166 16.2501 5.28575 15.7734 4.81016C15.2989 4.3335 14.533 4.3335 13.0001 4.3335H5.41675C3.88491 4.3335 3.119 4.3335 2.64341 4.81016C2.16675 5.28466 2.16675 6.05058 2.16675 7.5835V16.2502C2.16675 17.2631 2.16675 17.769 2.3845 18.146C2.52712 18.393 2.73224 18.5981 2.97925 18.7407C3.35625 18.9585 3.86216 18.9585 4.87508 18.9585" stroke="#5A413F" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  }
                  text="Free & Insured Shipping"
                />
                <Feature
                  icon={
                    <svg width="22" height="22" viewBox="-2 -2 30 30" fill="none" xmlns="http://www.w3.org/2000/svg">
                      <g clipPath="url(#clip0_2_68952)">
                        <path d="M0.8125 15.4375V25.1875M0.8125 23.5625H18.6875C18.6875 22.7005 18.3451 21.8739 17.7356 21.2644C17.1261 20.6549 16.2995 20.3125 15.4375 20.3125H11.375M11.375 20.3125C11.375 19.4505 11.0326 18.6239 10.4231 18.0144C9.8136 17.4049 8.98695 17.0625 8.125 17.0625H0.8125M11.375 20.3125H7.3125M7.1825 0.8125H23.6925C24.0929 0.81821 24.4747 0.982005 24.7548 1.26816C25.0349 1.55431 25.1904 1.93961 25.1875 2.34V11.7433C25.1904 12.1437 25.0349 12.529 24.7548 12.8152C24.4747 13.1013 24.0929 13.2651 23.6925 13.2708H7.1825C6.78214 13.2651 6.40028 13.1013 6.12021 12.8152C5.84015 12.529 5.6846 12.1437 5.6875 11.7433V2.34C5.6846 1.93961 5.84015 1.55431 6.12021 1.26816C6.40028 0.982005 6.78214 0.81821 7.1825 0.8125Z" stroke="#5A413F" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                        <path d="M8.66663 4.3335H10.2916M20.5833 9.75016H22.2083M13 7.04183C13 7.68829 13.2568 8.30828 13.7139 8.7654C14.171 9.22252 14.791 9.47933 15.4375 9.47933C16.0839 9.47933 16.7039 9.22252 17.161 8.7654C17.6182 8.30828 17.875 7.68829 17.875 7.04183C17.875 6.39536 17.6182 5.77538 17.161 5.31826C16.7039 4.86114 16.0839 4.60433 15.4375 4.60433C14.791 4.60433 14.171 4.86114 13.7139 5.31826C13.2568 5.77538 13 6.39536 13 7.04183Z" stroke="#5A413F" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                      </g>
                      <defs>
                        <clipPath id="clip0_2_68952">
                          <rect width="26" height="26" fill="white" />
                        </clipPath>
                      </defs>
                    </svg>
                  }
                  text="15-day Money Back Guarantee"
                />
                <Feature
                  icon={
                    <svg width="22" height="22" viewBox="0 0 26 26" fill="none" xmlns="http://www.w3.org/2000/svg">
                      <path d="M18.3917 21.1248C20.2953 19.8642 21.6962 17.9755 22.3501 15.788C23.004 13.6005 22.8694 11.2529 21.9699 9.15437C21.0704 7.05588 19.463 5.33961 17.4279 4.30473C15.3927 3.26984 13.0589 2.98199 10.8333 3.49135M22.2083 21.1248H18.3917V17.3331M7.58333 4.89209C5.68631 6.15733 4.29275 8.04743 3.64498 10.2337C2.99721 12.42 3.13622 14.7642 4.03782 16.8586C4.93942 18.9531 6.54659 20.6652 8.57984 21.6974C10.6131 22.7296 12.9438 23.0165 15.1667 22.5082M3.79167 4.89209H7.58333V8.66643" stroke="#5A413F" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  }
                  text="Lifetime Exchange and 100% Value Guarantee"
                />
                <Feature
                  icon={
                    <svg width="22" height="22" viewBox="0 0 26 26" fill="none" xmlns="http://www.w3.org/2000/svg">
                      <path fillRule="evenodd" clipRule="evenodd" d="M7.07957 3.521C6.76741 3.5211 6.4601 3.59828 6.18494 3.74569C5.90977 3.8931 5.67527 4.10618 5.50224 4.366L1.61416 10.1965C1.37691 10.554 1.34874 11.0112 1.54049 11.3947C3.66944 15.6493 6.6262 19.4362 10.2375 22.5335L12.1333 24.1596C12.3748 24.3666 12.6824 24.4804 13.0005 24.4804C13.3186 24.4804 13.6262 24.3666 13.8677 24.1596L15.7636 22.5346C19.3754 19.4371 22.3325 15.6498 24.4617 11.3947C24.6534 11.0112 24.6242 10.554 24.3869 10.1965L20.4967 4.366C20.3236 4.10653 20.0892 3.89376 19.8143 3.74655C19.5393 3.59934 19.2323 3.52224 18.9204 3.52208L7.07957 3.521ZM6.85424 5.26625C6.87901 5.22922 6.91253 5.19887 6.95184 5.17789C6.99115 5.15691 7.03502 5.14596 7.07957 5.146H9.61457L7.53999 10.125C7.49389 10.2394 7.45765 10.3576 7.43166 10.4782C6.6687 10.4213 5.90667 10.3526 5.14582 10.2723L3.62374 10.1131L6.85424 5.26625ZM3.55332 11.7392C5.49823 15.3049 8.06409 18.4948 11.1302 21.1587L7.74474 12.1302C6.82109 12.0667 5.89866 11.9866 4.97791 11.8897L3.55332 11.7392ZM9.51816 12.231L13 21.5195L16.4829 12.231C14.1622 12.3362 11.8378 12.3362 9.51707 12.231M18.2563 12.1302L14.8709 21.1587C17.937 18.4948 20.5028 15.3049 22.4477 11.7392L21.0232 11.8897C20.1023 11.9858 19.18 12.066 18.2563 12.1302ZM22.3762 10.1131L20.8531 10.2734C20.0922 10.3537 19.3302 10.4223 18.5672 10.4792C18.5417 10.3583 18.5058 10.2398 18.46 10.125L16.3854 5.146H18.9204C18.965 5.14596 19.0088 5.15691 19.0481 5.17789C19.0874 5.19887 19.121 5.22922 19.1457 5.26625L22.3762 10.1131ZM16.8913 10.5843C14.2978 10.7187 11.7036 10.7187 9.10866 10.5843L11.375 5.146H14.625L16.8913 10.5843Z" fill="#5A413F" />
                    </svg>
                  }
                  text="Certified Diamond & Gold Jewelry"
                />
              </div>

              <Separator className="bg-gray-200" />

              {/* Lucira Coins. Insets follow the card's own width: the column is
                  as narrow on a small desktop as on a phone. */}
              <div className="@container">
                <div className="relative overflow-hidden min-h-[62px] flex items-center bg-[#FEF5F1] rounded-[4px] py-2 pl-[68px] pr-3 @[460px]:pl-[100px] @[460px]:pr-4">
                  {/* Ribbon hanging from the top edge, coin included in the image. */}
                  <Image
                    loader={shopifyLoader}
                    src="https://cdn.shopify.com/s/files/1/0739/8516/3482/files/Frame_1437256550.png?v=1798628613"
                    alt=""
                    width={42}
                    height={60}
                    className="absolute top-0 left-3 @[460px]:left-8 w-[42px] h-auto pointer-events-none"
                  />
                  <div className="space-y-[3px] text-black">
                    <p className="text-[0.8125rem] sm:text-sm font-semibold leading-snug text-balance">
                      Earn {formatPrice(Math.floor(currentPrice * 0.04))} Lucira Coins worth ₹{formatPrice(Math.floor(currentPrice * 0.04))} with this order
                    </p>
                    <p className="text-[0.8125rem] sm:text-sm font-medium leading-snug">
                      1 Lucira Coin = ₹1
                    </p>
                  </div>
                </div>
              </div>

              <Separator className="bg-gray-200" />
            </div>

            <div ref={deliveryRef} className="space-y-4 mt-4">
              {/* Pincode & Delivery */}
              <div className="space-y-2.5 pt-1">
                <h3 className="font-figtree text-[0.9375rem] lg:text-[1.125rem] font-medium text-[#1C1810] tracking-normal">
                  Check delivery date &amp; availability
                </h3>
                <div className={`flex items-center justify-between gap-2.5 h-[2.875rem] lg:h-[40px] 2xl:h-[2.875rem] bg-white border rounded-[4px] pl-2 pr-[3px] transition-colors ${deliveryInfo.status === "undeliverable" ? "border-red-300" : "border-[#E5E0DC] focus-within:border-[#5A413F]"}`}>
                  <div className="flex items-center gap-2.5 flex-1 min-w-0">
                    <span
                      aria-hidden="true"
                      className={`flex size-7 shrink-0 items-center justify-center rounded-full transition-colors ${
                        deliveryInfo.status === "undeliverable"
                          ? "bg-red-50 text-red-500"
                          : hasConfirmedPincode
                            ? "bg-[#ECF7F2] text-[#189351]"
                            : "bg-[#F6F5F3] text-[#7A726D]"
                      }`}
                    >
                      <MapPin size={15} />
                    </span>
                    {hasConfirmedPincode ? (
                      <div className="flex items-baseline gap-2 min-w-0">
                        <span className="font-figtree font-semibold text-sm lg:text-[0.975rem] text-[#1C1810] tracking-wide tabular-nums">
                          {localPincode}
                        </span>
                        {confirmedCity && (
                          <span className="font-figtree text-[0.8125rem] lg:text-[0.875rem] text-[#7A726D] truncate">
                            {confirmedCity}
                          </span>
                        )}
                      </div>
                    ) : (
                      <input
                        ref={pincodeInputRef}
                        aria-label="Delivery pincode"
                        autoComplete="postal-code"
                        placeholder="Enter pincode"
                        value={localPincode}
                        onChange={(e) => {
                          const value = e.target.value.replace(/\D/g, "").slice(0, 6);
                          setLocalPincode(value);
                          dispatch(setPincode(value));
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !hasConfirmedPincode) {
                            handlePincodeCheck(localPincode);
                          }
                        }}
                        maxLength={6}
                        inputMode="numeric"
                        pattern="[0-9]*"
                        className="w-full bg-transparent outline-none font-figtree font-medium text-sm text-[#1C1810] placeholder:text-[#7A726D]"
                      />
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (hasConfirmedPincode) {
                        resetPincodeState();
                        // The field replaces the confirmed pincode on the next paint.
                        requestAnimationFrame(() => pincodeInputRef.current?.focus());
                        return;
                      }
                      if (showLocateMeAction) {
                        handleLocateMe();
                        return;
                      }
                      handlePincodeCheck(localPincode);
                    }}
                    disabled={checkingPincode || locatingPincode}
                    aria-label={checkingPincode || locatingPincode ? "Checking pincode" : hasConfirmedPincode ? `Change pincode ${localPincode}` : undefined}
                    className={`self-stretch my-[3px] px-3.5 rounded-[4px] text-[11px] lg:text-xs font-figtree font-semibold uppercase tracking-wider shrink-0 transition-colors cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#5A413F] ${
                      hasConfirmedPincode
                        ? "border border-[#5A413F]/35 bg-white text-[#1C1810] hover:bg-[#F7F5F3]"
                        : "bg-[#543C38] text-white hover:bg-[#46302D]"
                    }`}
                  >
                    {checkingPincode || locatingPincode ? (
                      <Loader2 className="animate-spin" size={16} />
                    ) : hasConfirmedPincode ? (
                      "CHANGE"
                    ) : showLocateMeAction ? (
                      <>
                        <MapPin size={13} />
                        LOCATE ME
                      </>
                    ) : (
                      "CHECK"
                    )}
                  </button>
                </div>
                {deliveryInfo.status === "undeliverable" ? (
                  <div role="alert" className="text-[0.8125rem] lg:text-sm flex items-center gap-2 text-red-500">
                    <X size={16} className="shrink-0" />
                    <span className="font-medium">{deliveryMessage}</span>
                  </div>
                ) : (hasConfirmedPincode || checkingPincode || locatingPincode) ? (
                  <div className="text-[0.8125rem] lg:text-sm flex items-center gap-2 text-[#1C1810]">
                    {expressOpen ? (
                      <Zap size={15} className="fill-[#189351] text-[#189351] shrink-0" />
                    ) : (
                      <Truck size={15} className={(checkingPincode || locatingPincode) ? "animate-pulse text-[#189351] shrink-0" : "text-[#189351] shrink-0"} />
                    )}
                    <span className="font-medium">{deliveryMessage}</span>
                  </div>
                ) : null}
              </div>

              {/* Nearest Store Card */}
              {isCentralInStock && isAvailableInAnyStore && (() => {
                const featuredStore =
                  (dashboardStock?.store && activeVariant?.storeStock?.[dashboardStock.store.code] > 0
                    ? availableStores.find((s) => s.code === dashboardStock.store.code)
                    : null) ||
                  nearbyAvailableStore ||
                  nearestAvailableStore ||
                  nearestStore;
                const featuredShortName = featuredStore
                  ? shortStoreName(getStoreDisplayName(featuredStore.name))
                  : "Lucira Store";
                const featuredImage =
                  featuredStore?.image ||
                  "https://cdn.shopify.com/s/files/1/0739/8516/3482/files/Available_Store_1.png?v=1784981054";
                const bookTargetName = nearbyAvailableStore
                  ? getStoreDisplayName(nearbyAvailableStore.name)
                  : featuredStore
                    ? getStoreDisplayName(featuredStore.name)
                    : "Lucira";

                const isDashboardStoreInStock =
                  dashboardStock?.store && activeVariant?.storeStock?.[dashboardStock.store.code] > 0;
                const canBookNearby = hasConfirmedPincode && nearbyAvailableStore;
                const showAllStoresCta = hasConfirmedPincode && !nearbyAvailableStore;

                const handleBookVisit = () => {
                  pushToDataLayer({
                    event: "promoClick",
                    promoClick: {
                      creative_name: "book store visit cta pdp",
                      promo_id: String(getNumericId(activeVariant?.id) || ""),
                      promo_name: bookTargetName,
                      promo_position: "Product Details Section",
                      location_id: "pdp",
                      product_id: String(getNumericId(product?.shopifyId || product?.id) || ""),
                      product_name: product?.title || "",
                      sku: activeVariant?.sku || "",
                      variant_id: String(getNumericId(activeVariant?.id) || ""),
                      product_url: productPageUrl,
                      product_image: getValidSrc(activeVariant?.image || getColorSpecificImage(product, activeColor) || product.featuredImage || (product.media && product.media[0]?.url)),
                      price: Number(activeVariant?.price || 0),
                      offer_price: Number(activeVariant?.compareAtPrice || activeVariant?.price || 0),
                    }
                  });
                  window.open(
                    `https://api.whatsapp.com/send/?phone=+917304029488&text=${encodeURIComponent(
                      `Hi, I'd like to book a store visit at your ${bookTargetName} store for ${product?.title || ""}${productPageUrl ? ` ${productPageUrl}` : ""}`
                    )}&type=phone_number&app_absent=0`,
                    "_blank"
                  );
                };

                const handleOpenStores = () => {
                  setIsStoreDrawerOpen(true);
                  pushToDataLayer({
                    event: "promoClick",
                    promoClick: {
                      creative_name: showAllStoresCta ? "view all stores cta pdp" : "find nearest store cta pdp",
                      promo_id: getNumericId(activeVariant?.id),
                      promo_name: nearestStore ? getStoreDisplayName(nearestStore.name) : (availableStoreCount > 0 ? `Available in ${availableStoreCount} stores` : "Find Store"),
                      promo_position: "Product Details Section",
                      location_id: "pdp",
                      product_image: getValidSrc(activeVariant?.image || getColorSpecificImage(product, activeColor) || product.featuredImage || (product.media && product.media[0]?.url))
                    }
                  });
                };

                return (
                  <div className="flex gap-3 xl:gap-4 bg-white border border-gray-200 rounded-[4px] p-3 xl:p-3.5 font-figtree">
                    <div className="w-[92px] xl:w-[120px] shrink-0 self-stretch min-h-[112px] rounded-[4px] bg-gray-200 relative overflow-hidden">
                      <Image
                        loader={shopifyLoader}
                        src={featuredImage}
                        alt={featuredShortName}
                        fill
                        className="object-cover"
                      />
                    </div>

                    <div className="flex-1 min-w-0 flex flex-col justify-center items-start gap-2">
                      <div className="flex items-start gap-1.5 text-[13px] leading-snug font-medium text-black">
                        <Store size={15} strokeWidth={1.8} className="shrink-0 mt-[2px] text-primary" />
                        <span>
                          {isDashboardStoreInStock ? (
                            <>
                              In stock at <span className="italic font-normal">{dashboardStock.store.name}</span>
                              <button
                                type="button"
                                onClick={() => setIsStoreDrawerOpen(true)}
                                className="ml-2 text-[12px] underline underline-offset-2 cursor-pointer"
                              >
                                Change
                              </button>
                            </>
                          ) : !hasConfirmedPincode ? (
                            <>Available at our <span className="italic font-normal">Lucira Store</span></>
                          ) : canBookNearby ? (
                            <>
                              Nearest Store - <span className="italic font-normal">
                                {getStoreDisplayName(nearbyAvailableStore.name)}
                                {nearbyAvailableStore.distance !== null ? ` (${Math.round(nearbyAvailableStore.distance)}\u00a0km)` : ""}
                              </span>
                            </>
                          ) : (
                            <span className="italic font-normal">Available, but not at nearby stores.</span>
                          )}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 bg-[#ECF7F2] rounded-full pl-1.5 pr-2.5 py-1">
                        <span className="size-[14px] rounded-full bg-[#189351] text-white flex items-center justify-center">
                          <Check size={9} strokeWidth={3} />
                        </span>
                        <span className="text-[11px] leading-none font-medium text-black">Design Available</span>
                      </div>

                      {canBookNearby && otherAvailableStoreCount > 0 && (
                        <p className="text-[12px] leading-snug font-normal text-gray-700">
                          Also available in{" "}
                          <button
                            type="button"
                            onClick={handleOpenStores}
                            className="font-medium text-black underline underline-offset-2 hover:text-primary cursor-pointer"
                          >
                            {otherAvailableStoreCount} {otherAvailableStoreCount === 1 ? "other store" : "other stores"}
                          </button>
                        </p>
                      )}

                      <Button
                        type="button"
                        onClick={canBookNearby ? handleBookVisit : handleOpenStores}
                        className="w-full h-[38px] mt-0.5 rounded-[4px] font-medium tracking-[0.03em] text-[12px] bg-primary hover:bg-[#46302D] text-white uppercase cursor-pointer"
                      >
                        {canBookNearby ? "Book Store Visit" : showAllStoresCta ? "View All Stores" : "Find Store"}
                      </Button>
                    </div>
                  </div>
                );
              })()}
              <Separator className="bg-gray-200" />
            </div>

            {/* Explore Section - only once the shopper's pincode is known. Without
                one there is no store context, so the Find Store card above is the
                only prompt; with one, the nearest-store CTA books the visit and
                these two cover the remote options. */}
            {isCentralInStock && hasConfirmedPincode && (
              <div className="space-y-4 mt-4">
                <h3 className="text-base font-semibold">More Ways To Explore:</h3>
                {/* A home trial is served from a nearby store, so it is only offered
                    when one was found; a video call works from anywhere. */}
                {nearbyAvailableStore && (
                  <ExploreCard
                    key="try-at-home"
                    title="Try At Home"
                    description="Try your selected pieces from the comfort of your home. Available in all major cities"
                    action="BOOK HOME TRIAL"
                    img="https://cdn.shopify.com/s/files/1/0739/8516/3482/files/Homepage_Explore_TryAtHome.jpg"
                    url={`https://api.whatsapp.com/send/?phone=+917304029488&text=${encodeURIComponent(
                      `Hi, I'd like to book a free home trial for ${product?.title || ""}${productPageUrl ? ` ${productPageUrl}` : ""}`
                    )}&type=phone_number&app_absent=0`}
                    onClick={() => pushToDataLayer({
                      event: 'promoClick',
                      promoClick: {
                        promo_id: activeVariant?.sku || String(getNumericId(product.id) || ""),
                        promo_name: product.title,
                        creative_name: 'Try at Home Section',
                        location_id: 'PDP',
                        product_id: String(getNumericId(product.shopifyId || product.id) || ""),
                        product_name: product.title || "",
                        sku: activeVariant?.sku || "",
                        variant_id: String(getNumericId(activeVariant?.id) || ""),
                        product_url: productPageUrl,
                        product_image: getValidSrc(activeVariant?.image || getColorSpecificImage(product, activeColor) || product?.featuredImage || (product?.media && product?.media[0]?.url)) || "",
                        price: Number(activeVariant?.price || 0),
                        offer_price: Number(activeVariant?.compareAtPrice || activeVariant?.price || 0),
                      }
                    })}
                  />
                )}
                <ExploreCard
                  key="video-call"
                  title="Video Call"
                  description="Explore and try your favorite designs virtually, with expert guidance from our in-store team."
                  action="BOOK APPOINTMENT"
                  img="https://cdn.shopify.com/s/files/1/0739/8516/3482/files/store_5f7eef5f-e3ba-4088-8fc0-c2b42ce7624e.jpg"
                  url={`https://api.whatsapp.com/send/?phone=+917304029488&text=${encodeURIComponent(
                    `Hi, I'd like to schedule a video call for ${product?.title || ""}${productPageUrl ? ` ${productPageUrl}` : ""}`
                  )}&type=phone_number&app_absent=0`}
                  onClick={() => pushToDataLayer({
                    event: 'promoClick',
                    promoClick: {
                      promo_id: String(getNumericId(product.shopifyId || product.id) || ""),
                      promo_name: product.title || "",
                      creative_name: 'Video Call Button clicked',
                      location_id: 'Pdp',
                      product_id: String(getNumericId(product.shopifyId || product.id) || ""),
                      product_name: product.title || "",
                      sku: activeVariant?.sku || "",
                      variant_id: String(getNumericId(activeVariant?.id) || ""),
                      product_url: productPageUrl,
                      product_image: getValidSrc(activeVariant?.image || getColorSpecificImage(product, activeColor) || product?.featuredImage || (product?.media && product?.media[0]?.url)) || "",
                      price: Number(activeVariant?.price || 0),
                      offer_price: Number(activeVariant?.compareAtPrice || activeVariant?.price || 0),
                    }
                  })}
                />
                <Separator className="bg-gray-200" />
              </div>
            )}

            {/* Product Details Section */}
            <div ref={detailsSectionRef} className="space-y-4 mt-6">
              <div className="flex flex-wrap justify-between items-center gap-x-2.5 gap-y-1">
                <h2 className="text-[17px] 2xl:text-lg font-semibold capitalize whitespace-nowrap">Product Details</h2>
                {activeVariant?.sku && (
                  <div
                    className="flex items-center gap-1.5 cursor-pointer group"
                    title="Click to copy SKU"
                    onClick={() => {
                      // Caught so a blocked clipboard (unfocused document, or a
                      // webview without permission) cannot surface as an
                      // unhandled promise rejection.
                      // Caught so a blocked clipboard (unfocused document, or a
                      // webview without permission) cannot surface as an
                      // unhandled promise rejection.
                      navigator.clipboard?.writeText(activeVariant.sku)
                        .then(() => setCopiedSku(activeVariant.sku))
                        .catch(() => { });

                      // Same share-intent sheet as a text copy. An explicit SKU
                      // copy is the strongest send-intent signal on the page, and
                      // a programmatic writeText fires no `copy` event, so the
                      // detection hook cannot see this one - it is triggered here.
                      // Mobile only, and never when the sheet is already up.
                      const opensShareSheet = isMobileView && !shareIntent;

                      // The sheet is bottom-anchored and so is this toast, so a
                      // bottom-center toast would land straight on top of the
                      // sheet's WhatsApp CTA. Move it out of the way instead of
                      // dropping it - the shopper still needs to know the copy
                      // succeeded.
                      toast.success("SKU Copied!", {
                        position: opensShareSheet ? "top-center" : "bottom-center",
                        autoClose: 1500,
                        hideProgressBar: true,
                        theme: "light"
                      });

                      if (opensShareSheet) {
                        handleShareIntent({
                          trigger: "copy_sku_button",
                          signal: "sku",
                          copiedText: activeVariant.sku,
                          // The button's contract (and its toast) is "SKU copied",
                          // so the clipboard is left exactly as promised.
                          linkAppended: false,
                          url: window.location.href,
                        });
                      }
                    }}
                  >
                    <span className="text-[11px] xl:text-xs font-medium text-gray-800 uppercase tracking-[0.02em] whitespace-nowrap group-hover:text-primary transition-colors">
                      <span className="text-gray-500">SKU:</span> {activeVariant.sku}
                    </span>
                    {copiedSku === activeVariant.sku ? (
                      <Check size={13} strokeWidth={2.5} className="shrink-0 text-[#189351]" />
                    ) : (
                      <Copy size={13} className="shrink-0 text-gray-500 group-hover:text-primary transition-colors" />
                    )}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 md:grid-cols-2 gap-3.5 xl:gap-4 [&>*:last-child:nth-child(odd)]:col-span-2">
                {/* Metal Card */}
                <div className="bg-[#F9F9F9] rounded p-3.5 xl:p-5 space-y-3.5 xl:space-y-4">
                  <div className="flex items-center gap-2 font-semibold text-xs xl:text-[0.8125rem] uppercase tracking-wider text-black">
                    <Image loader={shopifyLoader} src="https://cdn.shopify.com/s/files/1/0739/8516/3482/files/PDPIcons_metal.svg" alt="Metal" width={18} height={18} />
                    Metal <Info size={14} className="text-gray-400 cursor-pointer ml-auto" onClick={() => setActiveInfoSheet("metal")} />
                  </div>
                  {(() => {
                    let compsList = [];
                    try {
                      const raw = activeVariant?.metafields?.components;
                      const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
                      compsList = parsed?.components || (Array.isArray(parsed) ? parsed : []);
                    } catch (e) {}

                    const isMetal = (name) => {
                      const g = String(name || "").trim().toLowerCase();
                      return g.includes("gold") || g.includes("platin") || g.includes("silver");
                    };

                    const metalComps = compsList.filter(c => isMetal(c?.item_group_name));
                    const isMultiMetal = metalComps.length > 1;

                    // Context to determine gold tone (Rose, Yellow, White)
                    const allContext = [
                      activeColor,
                      activeVariant?.color,
                      activeVariant?.metafields?.metal_color,
                      activeVariant?.title,
                      product?.title,
                      ...(activeVariant?.selectedOptions || []).map(o => o?.value),
                      ...Object.values(activeVariant?.options || {})
                    ].filter(Boolean).join(" ").toLowerCase();

                    let goldTone = "Rose Gold";
                    if (allContext.includes("rose")) goldTone = "Rose Gold";
                    else if (allContext.includes("yellow")) goldTone = "Yellow Gold";
                    else if (allContext.includes("white")) goldTone = "White Gold";

                    let displayPurity = activeVariant?.metafields?.metal_purity;
                    let displayColor = activeVariant?.metafields?.metal_color;
                    let displayNetWeight = activeVariant?.metafields?.metal_weight;

                    if (isMultiMetal) {
                      const hasPt = metalComps.some(m => String(m.item_group_name).toLowerCase().includes("platin"));
                      const hasAu = metalComps.some(m => String(m.item_group_name).toLowerCase().includes("gold"));

                      const purities = [];
                      metalComps.forEach(m => {
                        const g = String(m.item_group_name || "").toLowerCase();
                        if (g.includes("platin")) {
                          purities.push(m.karat_code ? `${m.karat_code} PLT` : "950 PLT");
                        } else if (g.includes("gold") && m.karat_code) {
                          purities.push(`${m.karat_code}KT`);
                        } else if (g.includes("silver")) {
                          purities.push(m.karat_code ? `${m.karat_code} Silver` : "Silver");
                        }
                      });
                      if (purities.length > 0) {
                        displayPurity = purities.join(" & ");
                      }

                      if (hasPt && hasAu) {
                        displayColor = `Platinum & ${goldTone}`;
                      }

                      const totalWt = metalComps.reduce((sum, m) => sum + (Number(m.weight) || 0), 0);
                      if (totalWt > 0) {
                        displayNetWeight = Number(totalWt.toFixed(3));
                      }
                    }

                    if (displayPurity) {
                      displayPurity = String(displayPurity)
                        .replace(/\bplatinum\b/gi, "PLT")
                        .replace(/\bplt\b/gi, "PLT")
                        .replace(/(\d+)\s*kt\b/gi, "$1KT")
                        .replace(/(\d+)\s*k\b/gi, "$1KT");
                    }

                    if (displayColor) {
                      displayColor = String(displayColor)
                        .replace(/\bplt\b/gi, "Platinum");
                    }

                    return (
                      <div className="space-y-2">
                        {displayPurity && (
                          <div className="flex justify-between items-center gap-1.5 text-xs xl:text-sm">
                            <span className="text-gray-500 shrink-0">Purity</span>
                            <span className="font-medium text-right whitespace-nowrap">{displayPurity}</span>
                          </div>
                        )}
                        {displayColor && (
                          <div className="flex justify-between items-center gap-1.5 text-xs xl:text-sm">
                            <span className="text-gray-500 shrink-0">Color</span>
                            <span className="font-medium text-right whitespace-nowrap">{displayColor}</span>
                          </div>
                        )}
                        {isMultiMetal ? (
                          <>
                            {metalComps.map((m, idx) => {
                              const g = String(m.item_group_name || "").toLowerCase();
                              let label = "Metal Wt";
                              if (g.includes("platin")) {
                                label = "PLT Wt";
                              } else if (g.includes("gold")) {
                                label = `${goldTone} Wt`;
                              } else if (g.includes("silver")) {
                                label = "Silver Wt";
                              } else if (m.item_group_name) {
                                label = `${m.item_group_name} Wt`;
                              }
                              return (
                                <div key={`multi-metal-${idx}`} className="flex justify-between items-center gap-1.5 text-xs xl:text-sm">
                                  <span className="text-gray-500 shrink-0">{label}</span>
                                  <span className="font-medium text-right whitespace-nowrap">{m.weight} g</span>
                                </div>
                              );
                            })}
                            {displayNetWeight && (
                              <div className="flex justify-between items-center gap-1.5 text-xs xl:text-sm">
                                <span className="text-gray-500 shrink-0">Net Wt</span>
                                <span className="font-medium text-right whitespace-nowrap">{displayNetWeight} g</span>
                              </div>
                            )}
                          </>
                        ) : (
                          displayNetWeight && (
                            <div className="flex justify-between items-center gap-1.5 text-xs xl:text-sm">
                              <span className="text-gray-500 shrink-0">Net Wt</span>
                              <span className="font-medium text-right whitespace-nowrap">{displayNetWeight} g</span>
                            </div>
                          )
                        )}
                      </div>
                    );
                  })()}
                </div>

                {/* Dimensions Card */}
                <div className="bg-[#F9F9F9] rounded p-3.5 xl:p-5 space-y-3.5 xl:space-y-4">
                  <div className="flex items-center gap-2 font-semibold text-xs xl:text-[0.8125rem] uppercase tracking-wider text-black">
                    <Image loader={shopifyLoader} src="https://cdn.shopify.com/s/files/1/0739/8516/3482/files/PDPIcons_dimension.svg" alt="Dimensions" width={18} height={18} />
                    Dimension <Info size={14} className="text-gray-400 cursor-pointer ml-auto" onClick={() => setActiveInfoSheet("dimension")} />
                  </div>
                  <div className="space-y-2">
                    {activeVariant?.metafields?.top_height && (
                      <div className="flex justify-between items-center gap-1.5 text-xs xl:text-sm">
                        <span className="text-gray-500 shrink-0">Height</span>
                        <span className="font-medium text-right whitespace-nowrap">{activeVariant.metafields.top_height} mm</span>
                      </div>
                    )}
                    {activeVariant?.metafields?.top_width && (
                      <div className="flex justify-between items-center gap-1.5 text-xs xl:text-sm">
                        <span className="text-gray-500 shrink-0">Width</span>
                        <span className="font-medium text-right whitespace-nowrap">{activeVariant.metafields.top_width} mm</span>
                      </div>
                    )}
                    {activeVariant?.metafields?.gross_weight && (
                      <div className="flex justify-between items-center gap-1.5 text-xs xl:text-sm">
                        <span className="text-gray-500 shrink-0">Gross Wt</span>
                        <span className="font-medium text-right whitespace-nowrap">{activeVariant.metafields.gross_weight} g</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Single Diamond Card */}
                {!isGoldCoin && activeVariant?.metafields?.diamonds && activeVariant.metafields.diamonds.length === 1 && (
                  <div className={`bg-[#F9F9F9] rounded p-3.5 xl:p-5 space-y-3.5 xl:space-y-4 ${(activeVariant?.metafields?.gemstones && activeVariant.metafields.gemstones.length === 1) ? "" : "col-span-2"}`}>
                    <div className="flex items-center gap-2 font-semibold text-xs xl:text-[0.8125rem] uppercase tracking-wider text-black">
                      <Image loader={shopifyLoader} src="https://cdn.shopify.com/s/files/1/0739/8516/3482/files/PDPIcons_diamond.svg" alt="Diamond" width={18} height={18} />
                      Diamond <Info size={14} className="text-gray-400 cursor-pointer ml-auto" onClick={() => setActiveInfoSheet("diamond")} />
                    </div>
                    <div className="space-y-2">
                      {activeVariant.metafields.diamonds[0].quality && (
                        <div className="flex justify-between items-center gap-1.5 text-xs xl:text-sm">
                          <span className="text-gray-500 shrink-0">Quality</span>
                          <span className="font-medium text-right whitespace-nowrap">{activeVariant.metafields.diamonds[0].quality}</span>
                        </div>
                      )}
                      {activeVariant.metafields.diamonds[0].shape && (
                        <div className="flex justify-between items-center gap-1.5 text-xs xl:text-sm">
                          <span className="text-gray-500 shrink-0">Shape</span>
                          <span className="font-medium text-right whitespace-nowrap">{mapShapeCode(activeVariant.metafields.diamonds[0].shape) || activeVariant.metafields.diamonds[0].shape}</span>
                        </div>
                      )}
                      <div className="flex justify-between items-center gap-1.5 text-xs xl:text-sm">
                        <span className="text-gray-500 shrink-0">Quantity</span>
                        <span className="font-medium text-right whitespace-nowrap">{activeVariant.metafields.diamonds[0].pieces || "1"}pcs</span>
                      </div>
                      <div className="flex justify-between items-center gap-1.5 text-xs xl:text-sm">
                        <span className="text-gray-500 shrink-0">Carat</span>
                        <span className="font-medium text-right whitespace-nowrap">{activeVariant.metafields.diamonds[0].weight}ct</span>
                      </div>
                    </div>
                  </div>
                )}

                {/* Multiple Diamond Card */}
                {!isGoldCoin && activeVariant?.metafields?.diamonds && activeVariant.metafields.diamonds.length > 1 && (
                  <div className="bg-[#F9F9F9] rounded p-5 space-y-5 col-span-2">
                    <div className="flex items-center gap-2 font-semibold text-xs xl:text-[0.8125rem] uppercase tracking-wider text-black">
                      <Image loader={shopifyLoader} src="https://cdn.shopify.com/s/files/1/0739/8516/3482/files/PDPIcons_diamond.svg" alt="Diamond" width={18} height={18} />
                      Diamond <Info size={14} className="text-gray-400 cursor-pointer ml-auto" onClick={() => setActiveInfoSheet("diamond")} />
                    </div>

                    <div className="flex gap-4 md:gap-6 overflow-x-auto pb-2 scrollbar-hide">
                      {/* Labels Column */}
                      <div className="space-y-1 shrink-0">
                        <div className="text-sm text-gray-500 font-medium h-5 flex items-center">Quality :</div>
                        <div className="text-sm text-gray-500 font-medium h-5 flex items-center">Shape :</div>
                        <div className="text-sm text-gray-500 font-medium h-5 flex items-center">Quantity :</div>
                        <div className="text-sm text-gray-500 font-medium h-5 flex items-center">Carat :</div>
                      </div>

                      {/* Values Columns */}
                      {activeVariant.metafields.diamonds.map((d, i) => (
                        <div key={`dia-col-${i}`} className="space-y-1 shrink-0">
                          <div className="text-sm font-semibold h-5 flex items-center text-gray-900 whitespace-nowrap">{d.quality || ""}</div>
                          <div className="text-sm font-semibold h-5 flex items-center text-gray-900 whitespace-nowrap">{mapShapeCode(d.shape) || d.shape || "-"}</div>
                          <div className="text-sm font-semibold h-5 flex items-center text-gray-900 whitespace-nowrap">{d.pieces || "1"}pcs</div>
                          <div className="text-sm font-semibold h-5 flex items-center text-gray-900 whitespace-nowrap">{d.weight}ct</div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Single Gemstone Card */}
                {activeVariant?.metafields?.gemstones && activeVariant.metafields.gemstones.length === 1 && (
                  <div className={`bg-[#F9F9F9] rounded p-3.5 xl:p-5 space-y-3.5 xl:space-y-4 ${(activeVariant?.metafields?.diamonds && activeVariant.metafields.diamonds.length === 1) ? "" : "col-span-2"}`}>
                    <div className="flex items-center gap-2 font-semibold text-xs xl:text-[0.8125rem] uppercase tracking-wider text-black">
                      <Image src="/images/icons/gemstone.svg" alt="Gemstone" width={18} height={18} className="grayscale opacity-70" />
                      Gemstone <Info size={14} className="text-gray-400 cursor-pointer ml-auto" onClick={() => setActiveInfoSheet("gemstone")} />
                    </div>
                    <div className="space-y-2">
                      {activeVariant.metafields.gemstones[0].color && (
                        <div className="flex justify-between items-center gap-1.5 text-xs xl:text-sm">
                          <span className="text-gray-500 shrink-0">Color</span>
                          <span className="font-medium text-right whitespace-nowrap">{activeVariant.metafields.gemstones[0].color}</span>
                        </div>
                      )}
                      {activeVariant.metafields.gemstones[0].shape && activeVariant.metafields.gemstones[0].shape !== "NA" && mapShapeCode(activeVariant.metafields.gemstones[0].shape) && (
                        <div className="flex justify-between items-center gap-1.5 text-xs xl:text-sm">
                          <span className="text-gray-500 shrink-0">Shape</span>
                          <span className="font-medium text-right whitespace-nowrap">{mapShapeCode(activeVariant.metafields.gemstones[0].shape)}</span>
                        </div>
                      )}
                      <div className="flex justify-between items-center gap-1.5 text-xs xl:text-sm">
                        <span className="text-gray-500 shrink-0">Quantity</span>
                        <span className="font-medium text-right whitespace-nowrap">{activeVariant.metafields.gemstones[0].pieces || "1"}pcs</span>
                      </div>
                      <div className="flex justify-between items-center gap-1.5 text-xs xl:text-sm">
                        <span className="text-gray-500 shrink-0">Carat</span>
                        <span className="font-medium text-right whitespace-nowrap">{activeVariant.metafields.gemstones[0].weight || "0"}ct</span>
                      </div>
                    </div>
                  </div>
                )}

                {/* Multiple Gemstone Card */}
                {activeVariant?.metafields?.gemstones && activeVariant.metafields.gemstones.length > 1 && (
                  <div className="bg-[#F9F9F9] rounded p-5 space-y-5 col-span-2">
                    <div className="flex items-center gap-2 font-semibold text-xs xl:text-[0.8125rem] uppercase tracking-wider text-black">
                      <Image src="/images/icons/gemstone.svg" alt="Gemstone" width={18} height={18} className="grayscale opacity-70" />
                      Gemstone <Info size={14} className="text-gray-400 cursor-pointer ml-auto" />
                    </div>

                    <div className="flex gap-10 md:gap-16 overflow-x-auto pb-2 scrollbar-hide">
                      {/* Labels Column */}
                      <div className="space-y-3 shrink-0">
                        <div className="text-sm text-gray-500 font-medium h-5 flex items-center">Color :</div>
                        {activeVariant.metafields.gemstones.some(g => g.shape && g.shape !== "NA" && mapShapeCode(g.shape)) && (
                          <div className="text-sm text-gray-500 font-medium h-5 flex items-center">Shape :</div>
                        )}
                        <div className="text-sm text-gray-500 font-medium h-5 flex items-center">Quantity :</div>
                        <div className="text-sm text-gray-500 font-medium h-5 flex items-center">Carat :</div>
                      </div>

                      {/* Values Columns */}
                      {activeVariant.metafields.gemstones.map((g, i) => (
                        <div key={`gem-col-${i}`} className="space-y-3 shrink-0">
                          <div className="text-sm font-semibold h-5 flex items-center text-gray-900 whitespace-nowrap">{g.color || "-"}</div>
                          {activeVariant.metafields.gemstones.some(gem => gem.shape && gem.shape !== "NA" && mapShapeCode(gem.shape)) && (
                            <div className="text-sm font-semibold h-5 flex items-center text-gray-900 whitespace-nowrap">{mapShapeCode(g.shape) || "-"}</div>
                          )}
                          <div className="text-sm font-semibold h-5 flex items-center text-gray-900 whitespace-nowrap">{g.pieces || "1"}pcs</div>
                          <div className="text-sm font-semibold h-5 flex items-center text-gray-900 whitespace-nowrap">{g.weight || "0"}ct</div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Other Material Card (beads, evil eye, steel, flexi belt, etc.) */}
                {(() => {
                  let config = {};
                  try {
                    config = JSON.parse(activeVariant?.metafields?.variant_config || "{}");
                  } catch (e) { }

                  const hasVariantConfigMaterial = Boolean(
                    config.additional_item_type ||
                    (config.additional_item_charges && Number(config.additional_item_charges) > 0)
                  );

                  const filteredOtherMaterials = (activeVariant?.metafields?.otherMaterials || []).filter(m => {
                    const mat = String(m?.material || "").toLowerCase();
                    return !mat.includes("platin") && !mat.includes("gold") && !mat.includes("silver");
                  });
                  const hasOtherMaterials = filteredOtherMaterials.length > 0;

                  if (!hasOtherMaterials && !hasVariantConfigMaterial) return null;

                  return (
                    <div className="bg-[#F9F9F9] rounded p-3.5 xl:p-5 space-y-3.5 xl:space-y-5 col-span-2">
                      <div className="flex items-center gap-2 font-semibold text-xs xl:text-[0.8125rem] uppercase tracking-wider text-black">
                        <svg width="18" height="18" viewBox="-2 -2 23 23" fill="none" xmlns="http://www.w3.org/2000/svg">
                          <path d="M9.61794 18.625L11.4269 9.62529M11.4269 9.62529L18.4666 12.4908M11.4269 9.62529L6.44997 0.897371M8.96454 0.810074C8.14227 0.535717 7.24861 0.567263 6.44773 0.898916C5.64685 1.23057 4.99254 1.84006 4.60499 2.61542L1.00502 9.81518C0.612643 10.6 0.520397 11.5011 0.745622 12.3491C0.970847 13.1971 1.49804 13.9336 2.22811 14.4203L7.62806 18.0202C8.21945 18.4145 8.91434 18.6249 9.62514 18.6249C10.3359 18.6249 11.0308 18.4145 11.6222 18.0202L17.0222 14.4203C17.6791 13.9823 18.1737 13.3405 18.43 12.5938C18.6863 11.847 18.69 11.0367 18.4405 10.2877L16.6406 4.88784C16.4638 4.35761 16.1661 3.87581 15.7709 3.4806C15.3756 3.0854 14.8938 2.78764 14.3636 2.61092L8.96454 0.810074Z" stroke="#785754" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                        Other Material
                        <Info size={14} className="text-gray-400 cursor-pointer ml-auto" onClick={() => setActiveInfoSheet("other_material")} />
                      </div>

                      <div className="space-y-2">
                        {hasVariantConfigMaterial ? (
                          <>
                            <div className="flex justify-between items-center gap-1.5 text-xs xl:text-sm">
                              <span className="text-gray-500 shrink-0">Material</span>
                              <span className="font-medium text-right whitespace-nowrap">{config.additional_item_type || "-"}</span>
                            </div>
                            <div className="flex justify-between items-center gap-1.5 text-xs xl:text-sm">
                              <span className="text-gray-500 shrink-0">Weight</span>
                              <span className="font-medium text-right whitespace-nowrap">{config.additional_item_weight ? `${config.additional_item_weight} gm` : "-"}</span>
                            </div>
                          </>
                        ) : (
                          filteredOtherMaterials.map((m, i) => (
                            <div key={`other-mat-${i}`} className="space-y-2">
                              <div className="flex justify-between items-center gap-1.5 text-xs xl:text-sm">
                                <span className="text-gray-500 shrink-0">Material</span>
                                <span className="font-medium text-right whitespace-nowrap">{m.material || "-"}</span>
                              </div>
                              {m.color && m.color !== "NA" && (
                                <div className="flex justify-between items-center gap-1.5 text-xs xl:text-sm">
                                  <span className="text-gray-500 shrink-0">Color</span>
                                  <span className="font-medium text-right whitespace-nowrap">{m.color}</span>
                                </div>
                              )}
                              <div className="flex justify-between items-center gap-1.5 text-xs xl:text-sm">
                                <span className="text-gray-500 shrink-0">Quantity</span>
                                <span className="font-medium text-right whitespace-nowrap">{m.pieces || "1"}pcs</span>
                              </div>
                              <div className="flex justify-between items-center gap-1.5 text-xs xl:text-sm">
                                <span className="text-gray-500 shrink-0">Weight</span>
                                <span className="font-medium text-right whitespace-nowrap">{m.weight || "0"}g</span>
                              </div>
                              {i < filteredOtherMaterials.length - 1 && (
                                <div className="h-px bg-gray-200 my-3" />
                              )}
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  );
                })()}
              </div>

              <div ref={productDetailsRef} className="mt-6">
                <h2 className="text-[17px] 2xl:text-lg font-semibold capitalize mb-4">Price &amp; Savings Details:</h2>
                <PriceSavingsDetails
                  priceBreakup={augmentedPriceBreakup}
                  onTabChange={(tab) => {
                    if (tab === 'price') {
                      const totalSavingsAmount = priceBreakup?.raw_breakup?.total_savings || 0;
                      handlePromoClick('priceBreakup', 'Product Details Section', { savings_amount: totalSavingsAmount });
                    } else if (tab === 'comparison') {
                      const savingsStr = priceBreakup?.price_breakup?.comparison?.savings || '₹0';
                      const savingsAmount = parseFloat(savingsStr.replace(/[^\d.]/g, '')) || 0;
                      handlePromoClick('yourSavings', savingsAmount, { savings_amount: savingsAmount });
                    }
                  }}
                />
              </div>

            </div>

            {/* Total saving box + "Unlock Exclusive Offers" strip. The strip replaced
                the Unlock Coupon block that used to sit under the price; offers
                are gated behind login via the add-to-cart style popup/sheet. */}
            {(() => {
              const hasSavingsBox =
                priceBreakupMatches &&
                augmentedPriceBreakup?.total_savings &&
                augmentedPriceBreakup.total_savings !== "₹0";
              const showOffersStrip =
                !(product?.tags?.some(tag => tag.toLowerCase().replace("-", " ") === "plain gold" || tag.toLowerCase() === "byj")) &&
                !String(product?.handle || "").toLowerCase().includes("byj");

              if (!pricingSettled) return null;
              if (!hasSavingsBox && !showOffersStrip) return null;

              return (
                <div className="mt-4">
                  {hasSavingsBox && (
                    <div className="relative z-[1] flex justify-between items-center gap-3 bg-success/8 border border-success rounded-[4px] px-3.5 xl:px-5 py-3.5">
                      <span className="text-[14px] 2xl:text-[15px] font-semibold text-black capitalize tracking-normal leading-snug">Total saving on this jewelry</span>
                      <span className="text-base 2xl:text-lg leading-snug font-bold text-success tabular-nums shrink-0">{augmentedPriceBreakup.total_savings}</span>
                    </div>
                  )}
                  {showOffersStrip && (
                    <OffersStrip
                      user={user}
                      toast={toast}
                      currentPrice={currentPrice}
                      productId={getNumericId(product?.shopifyId || product?.id) || ""}
                      productCategory={
                        product?.tags?.some((tag) => tag.toLowerCase().replace("-", " ") === "plain gold")
                          ? OFFER_CATEGORY.GOLD
                          : OFFER_CATEGORY.DIAMOND
                      }
                      productImage={getValidSrc(
                        activeVariant?.image ||
                        getColorSpecificImage(product, activeColor) ||
                        product.featuredImage ||
                        product.media?.[0]?.url,
                        null
                      )}
                      attached={!!hasSavingsBox}
                    />
                  )}
                </div>
              );
            })()}

            {/* Promo Cards Slider */}
            {(() => {
              const raw = priceBreakup?.raw_breakup;
              const isDiamondJewelry = (raw?.diamond?.final || 0) > 0;
              const currentTotalPrice = activeVariant?.price || 0;

              const isGoldCoinEligible =
                isDiamondJewelry &&
                currentTotalPrice >= goldCoinConfig.threshold &&
                goldCoinConfig.enabled;

              const slides = [];

              if (isGoldCoinEligible) {
                slides.push({
                  img: "https://cdn.shopify.com/s/files/1/0739/8516/3482/files/PDPGoldCoin.png",
                  title: "Complimentary Gold Coin",
                  desc: goldCoinConfig.message || "Receive a free gold coin with this ring, making your order even more special."
                });
              }

              slides.push({
                img: "https://cdn.shopify.com/s/files/1/0739/8516/3482/files/PDPOldGoldExchange.jpg",
                title: "Old Gold Exchange",
                desc: "Exchange your old gold at the best value and upgrade to new Lucira Jewelry with ease."
              });

              if (!isGoldOrCoinProduct) {
                slides.push({
                  img: "https://cdn.shopify.com/s/files/1/0739/8516/3482/files/PDPScheme.png",
                  title: "9 + 1 Scheme",
                  desc: "Complete 9 monthly payments and enjoy an extra month benefit from Lucira Jewelry."
                });
              }

              return (
                <div className="space-y-4 mt-4">
                  <div className="overflow-hidden">
                    <Swiper
                      spaceBetween={12}
                      slidesPerView={1.1}
                      onSlideChange={(swiper) =>
                        setActivePromoSlide(swiper.activeIndex + 1)
                      }
                      className="w-full overflow-visible!"
                    >
                      {slides.map((item, i) => (
                        <SwiperSlide key={`promo-${i}`}>
                          <div className="bg-[#F9F9F9] border border-gray-100 rounded p-2 md:p-5 flex items-stretch gap-2.5 md:gap-5 h-full">
                            <div className="relative w-18 h-18 rounded overflow-hidden shrink-0">
                              <Image loader={shopifyLoader}
                                src={item.img}
                                alt={item.title}
                                fill
                                className="object-cover"
                              />
                            </div>

                            <div className="space-y-2">
                              <p className="text-base md:text-lg font-semibold italic leading-tight">
                                {item.title}
                              </p>

                              <p className="text-xs md:text-sm leading-relaxed">
                                {item.desc}
                              </p>
                            </div>
                          </div>
                        </SwiperSlide>
                      ))}
                    </Swiper>
                    <div className="flex items-center gap-5 mt-4">
                      <div className="flex-1 h-0.75 bg-gray-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-black rounded-full transition-all duration-300"
                          style={{ width: `${(activePromoSlide / slides.length) * 100}%` }}
                        ></div>
                      </div>
                      <span className="text-[12px] font-bold tracking-tight text-black">{activePromoSlide}/{slides.length}</span>
                    </div>
                  </div>
                </div>

              );
            })()}

            {/* Certification */}
            {!isGoldCoin && (
              <div className="pt-6">
                <div className="bg-gray-50 border border-gray-100 rounded p-4">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-1 md:gap-4 mb-4">
                    <span className="text-base font-semibold text-black whitespace-nowrap">Certified Quality Guaranteed.</span>
                    <Button variant="link" className="text-sm font-semibold underline underline-offset-[6px] decoration-black p-0 h-auto shrink-0 whitespace-nowrap self-start md:self-auto" asChild>
                      <a href="/images/certificate/SampleCertificate.jpg" alt="Sample Certificate" download>
                        See Sample Certificate
                      </a>
                    </Button>
                  </div>
                  <div className="flex items-center justify-start gap-7 flex-wrap">
                    <div className="w-14 h-14 relative">
                      <Image loader={shopifyLoader} src="https://cdn.shopify.com/s/files/1/0739/8516/3482/files/IGI.png" alt="IGI" fill className="object-contain" />
                    </div>
                    <div className="w-14 h-14 relative">
                      <Image loader={shopifyLoader} src="https://cdn.shopify.com/s/files/1/0739/8516/3482/files/SGL_528e2e93-e563-40b6-a8a6-c098475a6de9.png" alt="SGL" fill className="object-contain" />
                    </div>
                    <div className="w-14 h-14 relative">
                      <Image loader={shopifyLoader} src="https://cdn.shopify.com/s/files/1/0739/8516/3482/files/BIS.png" alt="BIS Hallmark" fill className="object-contain" />
                    </div>
                  </div>
                  <div className="mt-4">
                    {product.tags?.includes("Tennis Bracelets") || product.tags?.includes("Eternity") ? (
                      <p className="text-sm text-black text-left"><strong>Note: </strong>
                        Handcrafted and personalized with care - slight variations in metal weight, diamond weight and quantity are natural with different sizes.
                      </p>
                    ) :
                      <p className="text-sm text-black text-left"><strong>Note: </strong>
                        Handcrafted and personalized with care - slight variations in metal weight are natural with different sizes.
                      </p>
                    }
                    {product.tags?.includes("Only Pendant") && (
                      <p className="text-sm text-black text-left mt-1">Chain is not included in the purchase.</p>
                    )}
                  </div>
                </div>
              </div>
            )}

            <ProductAccordion emiContent={product.jewelryOnEmi} />
            {/* Wear This With Slider - hidden on the product page */}
            {/* {complementaryProducts.length > 0 && <WearThisWith products={complementaryProducts} />} */}
          </div>
        </div>
      </div>
      <LuxuryMarquee prop={["bg-tertiary", "text-white", "mt-10", "text-md", "font-semibold"]} />
      {collectionStory ? (
        <CollectionStory story={collectionStory} />
      ) : product.tags?.includes("Sports Collection") ? (
        <Suspense fallback={<div className="h-20 bg-gray-100 animate-pulse"></div>}>
          <OnTheMoveStory tags={product.tags} />
        </Suspense>
      ) : (
        <ProductStory description={product.description} />
      )}

      {isCentralInStock ? (
        <FindLuciraStore
          pincode={localPincode}
          setPincode={setLocalPincode}
          handlePincodeCheck={handlePincodeCheck}
          checkingPincode={checkingPincode}
          deliveryInfo={deliveryInfo}
          availableStores={availableStores}
          product={product}
          activeVariant={activeVariant}
          hasConfirmedPincode={hasConfirmedPincode}
          resetPincodeState={resetPincodeState}
          storePages={storePages}
        />
      ) : (
        <Suspense fallback={<div className="h-20 bg-gray-100 animate-pulse"></div>}>
          <StoreLocatorSection locationId="product page" storePages={storePages} surface="productPage" />
        </Suspense>
      )}

      <div ref={reviewsRef}>
        <CustomerReviews
          reviews={product.reviews}
          productId={product.shopifyId}
          productTitle={product.title}
          productImage={getValidSrc(product.image)}
          productHandle={product.handle}
        />
      </div>

      {matchedCollectionTag ? (
        <StyledByLuciraCollection collectionHandle={matchedCollectionTag} videos={styledCollectionVideos} />
      ) : (
        <Suspense fallback={<div className="h-20 bg-gray-100 animate-pulse"></div>}>
          <StyledByLucira />
        </Suspense>
      )}

      {matchingProducts.length > 0 && (
        <ProductSlider
          title="From the Same Collection"
          subtitle="Discover matching pieces that perfectly complement one another"
          products={matchingProducts}
          promoClickMeta={{
            creative_name: "from the same collection - pdp",
            location_id: "pdp",
            promoIdFromVariant: true,
          }}
        />
      )}

      {youMayAlsoLikeProducts.length > 0 && (
        <section className="w-full bg-white my-10 md:my-16 overflow-hidden">
          <div className="max-w-480 mx-auto px-5 md:px-17">
            <div className="text-center mb-10 md:mb-12">
              <h2 className="text-2xl lg:text-4xl font-extrabold font-abhaya mb-1 text-black">From the Same Collection</h2>
              <p className="text-black font-normal md:text-base text-sm leading-[1.4] tracking-normal align-middle">Discover matching pieces that perfectly complement one another.</p>
            </div>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-4 gap-y-8 md:gap-x-8 md:gap-y-12">
              {youMayAlsoLikeProducts.map((p) => (
                <ProductCard
                  key={p.id}
                  product={p}
                  promoClickMeta={{
                    creative_name: "from the same collection - pdp",
                    location_id: "pdp",
                    promoIdFromVariant: true,
                  }}
                />
              ))}
            </div>
          </div>
        </section>
      )}

      <OurProcess />

      <ProductSlider
        title={recentlyViewedState?.title || "Recently Viewed"}
        products={filteredRecentlyViewed.length > 0 ? filteredRecentlyViewed.slice(0, 12) : undefined}
        preservePriceOnColorChange={true}
        disableLastViewed={true}
      />
      {!isGoldCoin && <DiamondComparison />}
      <FAQSection />
      {/* <ExploreOtherRings /> */}
      {isMobile ? (<ExploreRange />) : (<CategorySlider />)}
      <JoinLuciraCommunity />

      {isMobileView ? (
        <MobileSheet
          isOpen={isStoreDrawerOpen}
          onClose={() => setIsStoreDrawerOpen(false)}
          detents={[0.9, 0.5]}
        >
          <MobileSheet.Container className="z-[499]">
            <MobileSheet.Header />
            <MobileSheet.Content>
              <div className="h-[100dvh] flex flex-col bg-white">
                <div className="flex items-center justify-between px-5 pb-4 border-b border-[#EFECE8]">
                  <h2 className="font-figtree text-lg font-semibold text-[#1C1810]">Store Availability</h2>
                  <button
                    type="button"
                    onClick={() => setIsStoreDrawerOpen(false)}
                    className="w-8 h-8 rounded-[4px] border border-[#E5E0DC] flex items-center justify-center text-[#5A524C] hover:bg-[#F7F6F4]"
                    aria-label="Close"
                  >
                    <X size={16} />
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
                  {sheetStores.length > 0 ? (
                    sheetStores.map((store) => (
                      <div key={store.id || store.shopifyId} className="rounded-[4px] p-4 space-y-3.5 bg-[#FAFAFA]">
                        <div className="flex justify-between items-start gap-3">
                          <div className="min-w-0">
                            <h3 className="font-figtree font-semibold text-[1.05rem] text-[#1C1810] leading-snug">
                              {store.displayName || `${getStoreDisplayName(store.name)}`}
                            </h3>
                            {store.distance !== null && (
                              <div className="flex items-center gap-1.5 text-[#5A413F] font-medium text-[0.84rem] mt-1">
                                <MapPin size={14} className="shrink-0 text-[#5A413F]" />
                                <span>{Math.round(store.distance)} km away</span>
                              </div>
                            )}
                          </div>
                          {store.isInStock ? (
                            <div className="bg-[#ECFDF5] text-[#059669] border border-[#A7F3D0] px-2.5 py-1 rounded-full flex items-center gap-1.5 shrink-0">
                              <span className="w-1.5 h-1.5 bg-[#10B981] rounded-full" />
                              <span className="text-[11px] font-semibold uppercase tracking-wider">In Stock</span>
                            </div>
                          ) : showShipsToStore ? (
                            <div className="bg-[#FFFBEB] text-[#B45309] border border-[#FDE68A] px-2.5 py-1 rounded-full flex items-center gap-1.5 shrink-0">
                              <span className="w-1.5 h-1.5 bg-[#F59E0B] rounded-full" />
                              <span className="text-[11px] font-semibold uppercase tracking-wider">Ships to Store</span>
                            </div>
                          ) : (
                            <div className="bg-gray-100 text-gray-700 border border-gray-200 px-2.5 py-1 rounded-full flex items-center gap-1.5 shrink-0">
                              <span className="w-1.5 h-1.5 bg-gray-400 rounded-full" />
                              <span className="text-[11px] font-semibold uppercase tracking-wider">Made to Order</span>
                            </div>
                          )}
                        </div>

                        <div className="space-y-2.5 text-[0.875rem]">
                          <div className="flex items-start gap-2.5 text-[#5A524C]">
                            <MapPin size={16} className="shrink-0 text-[#9B948F] mt-0.5" />
                            <p className="leading-relaxed">{store.addressFormatted || `${store.address1 || store.address}, ${store.city}`}</p>
                          </div>
                          <div className="flex items-center gap-2.5 text-[#5A524C]">
                            <Phone size={16} className="shrink-0 text-[#9B948F]" />
                            <p>{store.phone || "+91 91724 99912"}</p>
                          </div>
                          <div className="flex items-center gap-2.5">
                            <Package size={16} className="shrink-0 text-[#9B948F]" />
                            <p className={store.isInStock ? "text-[#189351] font-medium" : "text-[#5A524C]"}>
                              {store.isInStock
                                ? "Ready for pickup in 2-4 hours"
                                : showShipsToStore
                                  ? "Ready for pickup in 5-6 Days"
                                  : `Ready for pickup in ${leadDays}-${leadDays + 3} Days`}
                            </p>
                          </div>
                        </div>

                        <div className="border-t border-[#E6E2DD] pt-3 flex items-center gap-2.5">
                          <a
                            href={`https://api.whatsapp.com/send/?phone=+917304029488&text=${encodeURIComponent(
                              `Hi, is the ${product?.title || ""} available to see at your ${store.displayName || getStoreDisplayName(store.name)} store?${productPageUrl ? ` ${productPageUrl}` : ""}`
                            )}&type=phone_number&app_absent=0`}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => {
                              pushPromoClick({
                                promo_id: activeVariant?.sku || String(getNumericId(activeVariant?.id || product?.shopifyId || product?.id) || ""),
                                promo_name: product?.title || "",
                                creative_name: "Store Availability WhatsApp",
                                location_id: "pdp",
                                store_name: store.displayName || getStoreDisplayName(store.name),
                                product_id: String(getNumericId(product?.shopifyId || product?.id) || ""),
                                product_name: product?.title || "",
                                sku: activeVariant?.sku || "",
                                variant_id: String(getNumericId(activeVariant?.id || activeVariant?.shopifyId) || ""),
                                product_url: productPageUrl,
                                product_image: getValidSrc(activeVariant?.image || getColorSpecificImage(product, activeColor) || product?.featuredImage || (product?.media && product?.media[0]?.url)) || "",
                                price: Number(activeVariant?.price || 0),
                                offer_price: Number(activeVariant?.compareAtPrice || activeVariant?.price || 0),
                              });
                            }}
                            className="w-10 h-10 bg-[#22C55E] hover:bg-[#16A34A] rounded-[4px] flex items-center justify-center shrink-0 transition-colors"
                            aria-label="WhatsApp Store"
                          >
                            <div className="relative w-5 h-5">
                              <Image loader={shopifyLoader} src="https://cdn.shopify.com/s/files/1/0739/8516/3482/files/whatsapp_white.png" alt="WhatsApp" fill className="object-contain" />
                            </div>
                          </a>
                          <a
                            href={`tel:${store.phone || "+917304029488"}`}
                            className="flex-1 h-10 rounded-[4px] bg-white border border-[#5A413F]/35 hover:bg-[#FAF8F6] text-[#1C1810] font-figtree font-semibold text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 transition-colors"
                          >
                            <Phone size={14} className="shrink-0" />
                            <span>CALL STORE</span>
                          </a>
                          <a
                            href={store.mapLink || "#"}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex-1 h-10 rounded-[4px] bg-[#543C38] hover:bg-[#46302D] text-white font-figtree font-semibold text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 transition-colors"
                          >
                            <Send size={14} className="shrink-0" />
                            <span>DIRECTIONS</span>
                          </a>
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="flex flex-col items-center justify-center py-20 text-center gap-4">
                      <div className="w-16 h-16 bg-gray-50 rounded-full flex items-center justify-center">
                        <Store className="text-gray-300" size={32} />
                      </div>
                      <div className="space-y-1">
                        <p className="font-bold text-gray-900">No Stores with Stock</p>
                        <p className="text-sm text-gray-500">This design is currently not available in any nearby stores.</p>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </MobileSheet.Content>
          </MobileSheet.Container>
          <MobileSheet.Backdrop />
        </MobileSheet>
      ) : (
        <Sheet open={isStoreDrawerOpen} onOpenChange={setIsStoreDrawerOpen}>
          <SheetContent side="right" className="w-full sm:max-w-[460px] p-0 flex flex-col bg-white">
            <SheetHeader className="px-6 py-5 border-b border-[#EFECE8] flex flex-row items-center justify-between">
              <SheetTitle className="font-figtree text-lg font-semibold text-[#1C1810]">Store Availability</SheetTitle>
            </SheetHeader>

            <div className="flex-1 overflow-y-auto px-5 py-5">
              <div className="space-y-4">
                {sheetStores.length > 0 ? (
                  sheetStores.map((store) => (
                    <div key={store.id || store.shopifyId} className="rounded-[4px] p-4 sm:p-5 space-y-3.5 bg-[#FAFAFA]">
                      <div className="flex justify-between items-start gap-3">
                        <div className="min-w-0">
                          <h3 className="font-figtree font-semibold text-[1.0625rem] text-[#1C1810] leading-snug">
                            {store.displayName || `${getStoreDisplayName(store.name)}`}
                          </h3>
                          {store.distance !== null && (
                            <div className="flex items-center gap-1.5 text-[#5A413F] font-medium text-[0.84rem] mt-1">
                              <MapPin size={14} className="shrink-0 text-[#5A413F]" />
                              <span>{Math.round(store.distance)} km away</span>
                            </div>
                          )}
                        </div>
                        {store.isInStock ? (
                          <div className="bg-[#ECFDF5] text-[#059669] border border-[#A7F3D0] px-2.5 py-1 rounded-full flex items-center gap-1.5 shrink-0">
                            <span className="w-1.5 h-1.5 bg-[#10B981] rounded-full" />
                            <span className="text-[11px] font-semibold uppercase tracking-wider">In Stock</span>
                          </div>
                        ) : showShipsToStore ? (
                          <div className="bg-[#FFFBEB] text-[#B45309] border border-[#FDE68A] px-2.5 py-1 rounded-full flex items-center gap-1.5 shrink-0">
                            <span className="w-1.5 h-1.5 bg-[#F59E0B] rounded-full" />
                            <span className="text-[11px] font-semibold uppercase tracking-wider">Ships to Store</span>
                          </div>
                        ) : (
                          <div className="bg-gray-100 text-gray-700 border border-gray-200 px-2.5 py-1 rounded-full flex items-center gap-1.5 shrink-0">
                            <span className="w-1.5 h-1.5 bg-gray-400 rounded-full" />
                            <span className="text-[11px] font-semibold uppercase tracking-wider">Made to Order</span>
                          </div>
                        )}
                      </div>

                      <div className="space-y-2.5 text-[0.875rem]">
                        <div className="flex items-start gap-2.5 text-[#5A524C]">
                          <MapPin size={16} className="shrink-0 text-[#9B948F] mt-0.5" />
                          <p className="leading-relaxed">{store.addressFormatted || `${store.address1 || store.address}, ${store.city}`}</p>
                        </div>
                        <div className="flex items-center gap-2.5 text-[#5A524C]">
                          <Phone size={16} className="shrink-0 text-[#9B948F]" />
                          <p>{store.phone || "+91 7208934782"}</p>
                        </div>
                        <div className="flex items-center gap-2.5">
                          <Package size={16} className="shrink-0 text-[#9B948F]" />
                          <p className={store.isInStock ? "text-[#189351] font-medium" : "text-[#5A524C]"}>
                            {store.isInStock
                              ? "Ready for pickup in 2-4 hours"
                              : showShipsToStore
                                ? "Ready for pickup in 5-6 Days"
                                : `Ready for pickup in ${leadDays}-${leadDays + 3} Days`}
                          </p>
                        </div>
                      </div>

                      <div className="border-t border-[#E6E2DD] pt-3 flex items-center gap-2.5">
                        <a
                          href={`https://api.whatsapp.com/send/?phone=+917304029488&text=${encodeURIComponent(
                            `Hi, is the ${product?.title || ""} available to see at your ${store.displayName || getStoreDisplayName(store.name)} store?${productPageUrl ? ` ${productPageUrl}` : ""}`
                          )}&type=phone_number&app_absent=0`}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => {
                            pushPromoClick({
                              promo_id: activeVariant?.sku || String(getNumericId(activeVariant?.id || product?.shopifyId || product?.id) || ""),
                              promo_name: product?.title || "",
                              creative_name: "Store Availability WhatsApp",
                              location_id: "pdp",
                              store_name: store.displayName || getStoreDisplayName(store.name),
                              product_id: String(getNumericId(product?.shopifyId || product?.id) || ""),
                              product_name: product?.title || "",
                              sku: activeVariant?.sku || "",
                              variant_id: String(getNumericId(activeVariant?.id || activeVariant?.shopifyId) || ""),
                              product_url: productPageUrl,
                              product_image: getValidSrc(activeVariant?.image || getColorSpecificImage(product, activeColor) || product?.featuredImage || (product?.media && product?.media[0]?.url)) || "",
                              price: Number(activeVariant?.price || 0),
                              offer_price: Number(activeVariant?.compareAtPrice || activeVariant?.price || 0),
                            });
                          }}
                          className="w-10 h-10 bg-[#22C55E] hover:bg-[#16A34A] rounded-[4px] flex items-center justify-center shrink-0 transition-colors"
                          aria-label="WhatsApp Store"
                        >
                          <div className="relative w-5 h-5">
                            <Image loader={shopifyLoader} src="https://cdn.shopify.com/s/files/1/0739/8516/3482/files/whatsapp_white.png" alt="WhatsApp" fill className="object-contain" />
                          </div>
                        </a>
                        <a
                          href={`tel:${store.phone || "+917304029488"}`}
                          className="flex-1 h-10 rounded-[4px] bg-white border border-[#5A413F]/35 hover:bg-[#FAF8F6] text-[#1C1810] font-figtree font-semibold text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 transition-colors"
                        >
                          <Phone size={14} className="shrink-0" />
                          <span>CALL STORE</span>
                        </a>
                        <a
                          href={store.mapLink || "#"}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex-1 h-10 rounded-[4px] bg-[#543C38] hover:bg-[#46302D] text-white font-figtree font-semibold text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 transition-colors"
                        >
                          <Send size={14} className="shrink-0" />
                          <span>DIRECTIONS</span>
                        </a>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="flex flex-col items-center justify-center py-20 text-center gap-4">
                    <div className="w-16 h-16 bg-gray-50 rounded-full flex items-center justify-center">
                      <Store className="text-gray-300" size={32} />
                    </div>
                    <div className="space-y-1">
                      <p className="font-bold text-gray-900">No Stores with Stock</p>
                      <p className="text-sm text-gray-500">This design is currently not available in any nearby stores.</p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </SheetContent>
        </Sheet>
      )}

      <PdpInfoSheet
        type={activeInfoSheet}
        isOpen={!!activeInfoSheet}
        onOpenChange={(open) => !open && setActiveInfoSheet(null)}
      />

      {isMobileView && (
        <ShareIntentSheet
          isOpen={!!shareIntent}
          onClose={() => setShareIntent(null)}
          intent={shareIntent}
          product={product}
          price={shareIntentPrice}
          comparePrice={shareIntentComparePrice}
          image={shareIntentImage}
          shareUrl={shareIntent?.url || ""}
          onShare={handleShareIntentChannel}
          isWishlisted={isWishlisted}
          onToggleWishlist={handleToggleWishlist}
        />
      )}

      {/* DGRP Drawer Flow */}
      {isDgrpEligible && (
        <DgrpDrawer
          isOpen={isDgrpDrawerOpen}
          onClose={() => setIsDgrpDrawerOpen(false)}
          product={product}
          activeVariant={activeVariant}
          currentPrice={currentPrice}
          lockedGoldRate={priceBreakup?.raw_breakup?.metal?.rate_per_gram || liveGoldRate}
          isDiamond={isDgrpDiamond}
          tenureMonths={dgrpTenureMonths}
          advanceAmount={dgrpAdvanceAmount}
          monthlyEmi={dgrpMonthlyEmi}
          priceBreakup={priceBreakup}
          activeColor={activeColor}
          activeKarat={activeKarat}
          selectedSize={selectedSize}
          shippingDate={getShippingDateValue(dispatchConfig, {
            inStock: activeVariant?.inStock === true || activeVariant?.inStock === "true",
            leadTime: product?.productMetafields?.lead_time,
          })}
        />
      )}
    </div>
  );
}

function ProductPageLive(props) {
  const searchParams = useSearchParams();
  return <ProductPageView {...props} searchParams={searchParams} />;
}

// Product pages are prerendered (ISR). useSearchParams() cannot run during a
// prerender, so Next.js bails the nearest Suspense boundary out to client-side
// rendering. Before this wrapper, that boundary was layout.js's
// <Suspense fallback={null}>, which left cached HTML blank (~19 words) and hid
// the Product JSON-LD from AI and search crawlers.
//
// Rendering ProductPageView with EMPTY_SEARCH_PARAMS as the fallback keeps the
// full server-rendered PDP (title, price, description, variants, specs, and
// schema) in the HTML while the browser mounts ProductPageLive to honour
// ?variant= and ?store= params seamlessly.
export default function ProductPageClient(props) {
  return (
    <Suspense fallback={<ProductPageView {...props} searchParams={EMPTY_SEARCH_PARAMS} />}>
      <ProductPageLive {...props} />
    </Suspense>
  );
}

function DiamondDetail({ img, shape, pcs, carat, quality }) {
  return (
    <div className="flex-1 ps-6 pe-6 first:ps-0 last:pe-0 flex flex-col items-start">
      <div className="flex justify-start w-full mb-5">
        <div className="w-10 h-10 rounded-full border border-gray-200 flex items-center justify-center overflow-hidden bg-white">
          <Image loader={shopifyLoader} src={getValidSrc(img)} alt={`${shape} diamond shape`} width={40} height={40} className="object-cover" />
        </div>
      </div>
      <div className="space-y-2 text-12px w-full">
        {quality && <div className="flex justify-between"><span className="w-18">Quality:</span><span className="font-medium">{quality}</span></div>}
        <div className="flex justify-between"><span className="w-18">Shape:</span><span className="font-medium">{shape}</span></div>
        <div className="flex justify-between"><span className="w-18">No. of Pcs:</span><span className="font-medium">{pcs}</span></div>
        <div className="flex justify-between"><span className="w-18">Carat:</span><span className="font-medium">{carat}</span></div>
      </div>
    </div>
  );
}

function ExploreCard({ title, description, action, img, url, onClick }) {
  return (
    <div className="bg-white border border-[#5A413F]/10 rounded-[4px] shadow-[0_2px_12px_rgba(90,65,63,0.08)] p-3 md:p-4 flex items-center gap-3 md:gap-4">
      <div className="w-24 sm:w-28 min-h-[4.5rem] shrink-0 self-stretch rounded-[4px] bg-gray-200 relative overflow-hidden">
        {img && (<Image loader={shopifyLoader} src={getValidSrc(img)} alt={title} fill className="object-cover" />)}
      </div>
      <div className="flex-1 min-w-0 flex flex-col gap-1.5 md:gap-1">
        <p className="text-sm md:text-base font-semibold leading-tight"> {title} </p>
        <p className="text-xs md:text-sm font-normal leading-[1.5] text-gray-800"> {description} </p>
        <Button variant="link" className="mt-0.5 p-0 m-0 h-auto w-fit text-xs md:text-sm font-bold uppercase tracking-wide underline underline-offset-4 text-[#5A413F] justify-start" asChild>
          <a href={url} target="_blank" rel="noopener noreferrer" onClick={onClick}>
            {action}
          </a>
        </Button>
      </div>
    </div>
  );
}

function Feature({ icon, text }) {
  return (
    <div className="flex items-center gap-2.5">
      <div className="shrink-0 [&>svg]:size-[18px]">{icon}</div>
      <span className="leading-snug text-balance">{text}</span>
    </div>
  );
}

// Shared look of the colour and size options, so the two pickers always match.
const OPTION_SELECTED = "border-[#B77767] bg-[#FAF7F5]";
const OPTION_IDLE = "border-gray-200 bg-white hover:border-[#B77767]/60";
const OPTION_FOCUS = "outline-none focus-visible:ring-2 focus-visible:ring-primary/50 focus-visible:ring-offset-1";

function GoldOption({ metal, karat, color, active, onClick, inStock }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={() => onClick(metal, karat)}
      className={`border rounded py-3 px-2 cursor-pointer relative flex flex-col items-center gap-2.5 transition-colors ${OPTION_FOCUS} ${active ? OPTION_SELECTED : OPTION_IDLE}`}
    >
      {inStock && <span className="absolute top-2 left-2 w-1.5 h-1.5 rounded-full bg-[#2DB36F]"><span className="sr-only">In stock</span></span>}
      <span className="w-7 h-7 rounded-full ring-1 ring-black/5 shadow-inner" style={{ background: color }} aria-hidden="true" />
      <span className="text-center leading-tight uppercase flex flex-col gap-1">
        <span className="text-sm text-black font-semibold">{parseInt(String(karat).replace(/\D/g, ""), 10)}KT</span>
        <span className={`text-[0.8125rem] font-medium ${active ? "text-black" : "text-gray-800"}`}>{metal}</span>
      </span>
    </button>
  );
}

