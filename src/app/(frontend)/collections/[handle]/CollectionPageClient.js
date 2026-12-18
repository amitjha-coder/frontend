"use client";

import { useState, useEffect, useCallback, useMemo, use, useRef, Fragment, useTransition, Suspense, useSyncExternalStore } from "react";
import { useStoreOrdering } from "@/hooks/useStoreOrdering";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import shopifyLoader from "@/utils/shopifyLoader";
import { Sheet } from "react-modal-sheet";
import ProductCard from "@/components/product/ProductCard";
import ProductCardSkeleton from "@/components/product/ProductCardSkeleton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ChevronDown, ChevronRight, XIcon, ChevronsDown, Hammer, Filter as FilterIcon, LayoutDashboard, ShoppingBag, Loader2, ListFilter, ArrowUpDown, LayoutGrid, X, SlidersHorizontal, Check } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Slider } from "@/components/ui/slider";
import { ScrollArea } from "@/components/ui/scroll-area"
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb"
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { useSelector, useDispatch } from "react-redux";
import { openAuthModal } from "@/redux/features/user/userSlice";
import CategoryCarousel from "@/components/collection/CategoryCarousel";
import { selectRecentlyViewed } from "@/redux/features/recentlyViewed/recentlyViewedSlice";
import { pushProductImpression, getStandardImpressionProducts, pushPromoClick } from "@/lib/gtm";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import StoreCollectionBanner from "@/components/collections/StoreCollectionBanner";
import EternaBandsSection from "@/components/collections/EternaBandsSection";
import RakhiLandingPage from "@/components/collections/RakhiLandingPage";
import JewelleryEmiStrip from "@/components/collections/JewelleryEmiStrip";
import PlpHeroPicture from "@/components/collections/PlpHeroPicture";
import { apiFetch as backendApiFetch } from "@/lib/api";
import { storeCollectionHandles } from "@/lib/storeContent";
import { dashboardStoreFetch, dashboardStoresEnabled, inHandFetch } from "@/lib/dashboardStores";
import DashboardStoreHeader from "@/components/collections/DashboardStoreHeader";
import StorePickupDrawer from "@/components/collections/StorePickupDrawer";
import StorePincodePopup from "@/components/collections/StorePincodePopup";
import PickupTodayToggle from "@/components/collections/PickupTodayToggle";
import {
  AVAILABILITY_PARAM,
  getPickupToday,
  lookupStores,
  parseStoreParam,
  pickupWithin,
  setPickupToday,
  subscribePickupToday,
} from "@/lib/storePickup";
import { useUserPincode } from "@/hooks/useUserPincode";
import { Store as StoreIcon } from "lucide-react";

// Filter groups never shown on collection pages: store availability now lives on
// the dashboard store pages (/collections/<store handle>), not in a facet.
const HIDDEN_FILTER_GROUPS = /in\s*store\s*avail/i;

// Material Type is the first filter group on collection pages and starts open.
const MATERIAL_GROUP = /^material(\s*type)?$/i;
const firstFilterGroup = (keys) => {
  const visible = keys.filter((k) => !HIDDEN_FILTER_GROUPS.test(k));
  return visible.find((k) => MATERIAL_GROUP.test(k)) || visible[0];
};

// Which collections show the store hero instead of the usual PLP banner, and
// the hero's content, are both managed in Dashboard → Stores and delivered via
// /api/settings/store-pages (see initialData.storePages, fetched in
// collections/[handle]/page.js). A new store needs no change here.

// PLP banners (top banner + in-grid promo banners) are managed from the admin
// dashboard and delivered via /api/settings/plp-banners (see initialData.plpBanners,
// fetched in collections/[handle]/page.js). These fallbacks only apply if that
// endpoint is unreachable at build/render time — they mirror the dashboard's
// own PLP_BANNER_DEFAULTS so there's no visual regression either way.
const FALLBACK_TOP_DEFAULT = {
  desktopImage: "https://cdn.shopify.com/s/files/1/0739/8516/3482/files/Offer-Mobile1.jpg?v=1787998995",
  mobileImage: "https://cdn.shopify.com/s/files/1/0739/8516/3482/files/Offer-Mobile1.jpg?v=1787998995",
  alt: "Offers",
};

const FALLBACK_TOP_PLAIN_GOLD = {
  desktopImage: "https://cdn.shopify.com/s/files/1/0739/8516/3482/files/gold_ring_plp.jpg?v=1792042102&width=1920",
  mobileImage: "https://cdn.shopify.com/s/files/1/0739/8516/3482/files/gold_ring_plp.jpg?v=1792042102&width=1920",
  alt: "Plain Gold Jewellery Offers",
  handles: [
    'plain-gold-rings', 'plain-gold-earrings', 'plain-gold-chains', 'plain-gold-necklaces', 'plain-gold-coins', 'plain-gold-nose-rings',
    'gold-jewelry', 'gold-rings', 'gold-chains', 'gold-earrings', 'gold-bracelets', 'gold-necklaces', 'gold-coins',
    '1-gram-gold-jewellery', '10-gram-gold-jewellery', '14k-gold-jewellery', '18k-gold-jewellery', '22k-gold-jewellery'
  ],
};

// `mobileSrc` is the key the dashboard's MOBILE BANNER IMAGE field writes and
// the one /api/settings/plp-banners persists, so these carry it too — the
// comment above promises these mirror PLP_BANNER_DEFAULTS, and that default
// points both at the same creative.
const FALLBACK_INPAGE_BANNERS = [
  { src: "https://cdn.shopify.com/s/files/1/0739/8516/3482/files/Desktop-Inpage_3_eaa604a9-de30-4c5c-be84-ab17a0812a15.jpg", mobileSrc: "https://cdn.shopify.com/s/files/1/0739/8516/3482/files/Desktop-Inpage_3_eaa604a9-de30-4c5c-be84-ab17a0812a15.jpg", alt: "Promo", href: "/collections/rakhi" },
  { src: "https://cdn.shopify.com/s/files/1/0739/8516/3482/files/Desktop-Inpage_3_eaa604a9-de30-4c5c-be84-ab17a0812a15.jpg", mobileSrc: "https://cdn.shopify.com/s/files/1/0739/8516/3482/files/Desktop-Inpage_3_eaa604a9-de30-4c5c-be84-ab17a0812a15.jpg", alt: "Promo", href: "/collections/rakhi" },
];

const SORT_OPTIONS = [
  { value: "manual", label: "Featured" },
  { value: "best_selling", label: "Best selling" },
  { value: "discount_desc", label: "Discount: High to Low" },
  { value: "created_at_desc", label: "Date: New to Old" },
  { value: "created_at_asc", label: "Date: Old to New" },
  { value: "price_low_high", label: "Price: low to high" },
  { value: "price_high_low", label: "Price: high to low" },
  { value: "az", label: "Alphabetically: A-Z" },
];

// Custom caret used in the filter accordion headers. Base orientation points up (^);
// callers rotate it 180° to point down (v) when a section is expanded.
const FilterChevron = ({ className = "" }) => (
  <svg
    width="10"
    height="5.4"
    viewBox="0 0 13 7"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <path d="M12.2219 6.01562L6.32839 0.87798L0.434863 6.01562" stroke="currentColor" strokeWidth="1.32364" />
  </svg>
);

const FilterSidebarSkeleton = () => (
  <div className="space-y-6 px-4 animate-pulse">
    <div className="flex justify-between items-center border-b pb-3">
      <div className="h-4 w-20 bg-gray-200 rounded" />
      <div className="h-3 w-12 bg-gray-100 rounded" />
    </div>
    {[1, 2, 3, 4, 5].map((i) => (
      <div key={i} className="border-b pb-5">
        <div className="flex justify-between items-center mb-4">
          <div className="h-4 w-24 bg-gray-200 rounded" />
          <div className="h-4 w-4 bg-gray-100 rounded" />
        </div>
        <div className="space-y-3">
          {[1, 2, 3].map((j) => (
            <div key={j} className="flex items-center gap-3">
              <div className="h-4 w-4 bg-gray-100 rounded" />
              <div className="h-3 w-32 bg-gray-50 rounded" />
            </div>
          ))}
        </div>
      </div>
    ))}
  </div>
);

// Instant, for the same reason as scrollToProductsTop: sort, price and Clear All
// all replace the grid, so an animated scroll would race the reflow.
const scrollToTop = () => {
  window.scrollTo({ top: 0 });
};

// ─────────────────────────────────────────────────────────────────────────────
// Last-rendered grid per (view + ordering), so returning to a collection does
// not visibly re-sort itself.
//
// WHY: this page is statically generated, and the SSG payload is fetched with no
// `stores` parameter (see page.js), so `initialData` is always the UN-ordered
// build-time order. React state dies on unmount, so every arrival — including
// Back from a PDP — used to paint that un-ordered order and then swap the
// store-ordered one in. On /collections/earrings the two pages share only 7 of
// 25 products with 0 in the same position, so that swap reads as the whole grid
// reshuffling under the shopper.
//
// Module scope, so it survives client-side navigation (Back included) but not a
// full reload — exactly the lifetime of the problem. The fetch still runs and
// still refreshes the grid; it just no longer has anything visible to change.
// ─────────────────────────────────────────────────────────────────────────────
const ORDERED_VIEW_CACHE = new Map();
const MAX_CACHED_VIEWS = 8;

// How long the first paint may wait for a known pincode's store-ordered page
// before giving up and showing the default order anyway (see
// awaitingPincodeOrder below). This is a last resort for a dead network or a
// backend outage, NOT the expected path: a warm store-ordered response is a few
// hundred ms and a cold one is well under this, so the shopper sees skeletons
// and then the correct order — never the default order followed by a reshuffle.
const PINCODE_ORDER_WAIT_TIMEOUT_MS = 4000;

// ─────────────────────────────────────────────────────────────────────────────
// The collection's UNNARROWED facet list, per handle.
//
// Two different jobs need it, and neither can use the narrowed list a filtered
// response comes back with:
//
//   1. Translating URL params back into Shopify filter inputs. A selected value
//      the narrowed list no longer mentions used to translate to nothing, so the
//      filter was silently dropped — visible on page 2 of infinite scroll, which
//      rebuilt the payload from the narrowed list.
//   2. Rendering the sidebar. Options are sorted by count, so every apply
//      re-sorted every other group and rows moved under the shopper's cursor; an
//      option that fell to zero disappeared even when it was ticked, leaving a
//      filter that was applied but had no checkbox and no chip to remove it.
//
// Module scope so a second visit to the same collection reuses it, and the
// blocking `limit=1` request that used to precede EVERY product fetch is gone.
// On a statically rendered page it is never fetched at all: page.js already ships
// the same unfiltered facet list in initialData.collData.filters.
// ─────────────────────────────────────────────────────────────────────────────
const BASE_FILTER_CACHE = new Map();

// Predictive cache to store in-flight API requests when the user hovers over a filter
const PREFETCH_CACHE = new Map();

// Does the URL actually select any facet? Matched against the collection's own
// facet list rather than "has any query param", so UTM/gclid/fbclid landings are
// not mistaken for a filtered view.
//
// Needed because page.js builds initialData with NO filters, so on a filtered URL
// the statically rendered grid is the whole collection while the checkbox already
// reads as ticked. Painting that and correcting it seconds later is
// indistinguishable from the filter returning the wrong products, so when this is
// true the grid starts empty and shows skeletons.
// Any query key other than ad/analytics tracking means the URL asks for a
// view the server payload does not describe (a filter, a sort, a cursor, …).
// Unknown keys deliberately count as "different" so the fetch runs, as before.
const TRACKING_PARAM = /^(utm_|fbclid$|gclid$|_)/;
function urlAsksForADifferentView(searchParams) {
  for (const key of searchParams.keys()) {
    if (!TRACKING_PARAM.test(key)) return true;
  }
  return false;
}

function urlHasActiveFilters(searchParams, baseFilters) {
  for (const [key, value] of searchParams.entries()) {
    if (key.startsWith("filter.")) return true;
    if (["sort", "cursor", "limit", "q", "page", "availability_in_store"].includes(key)) continue;
    const group = Object.entries(baseFilters || {}).find(
      ([groupKey]) => groupKey.toLowerCase() === key.toLowerCase()
    );
    const options = group?.[1];
    if (!Array.isArray(options)) continue;
    if (options.some((opt) => String(opt.value) === value || opt.label === value)) return true;
  }
  return false;
}

function rememberView(key, value) {
  if (!key) return;
  ORDERED_VIEW_CACHE.delete(key); // re-insert so iteration order is LRU-ish
  ORDERED_VIEW_CACHE.set(key, value);
  while (ORDERED_VIEW_CACHE.size > MAX_CACHED_VIEWS) {
    ORDERED_VIEW_CACHE.delete(ORDERED_VIEW_CACHE.keys().next().value);
  }
}

// Simple rich text renderer for SEO content
const renderShopifyRichText = (content) => {
  if (!content) return null;

  // If it's a JSON string (Shopify Rich Text format)
  if (typeof content === "string" && content.trim().startsWith("{")) {
    try {
      const parsed = JSON.parse(content);
      if (parsed.type === "root") {
        return <div className="rich-text-content">{renderRichTextNodes(parsed.children)}</div>;
      }
    } catch (e) {
      // Fallback to HTML if JSON parse fails
    }
  }

  // If it's already an object (already parsed)
  if (typeof content === "object" && content.type === "root") {
    return <div className="rich-text-content">{renderRichTextNodes(content.children)}</div>;
  }

  // If it's HTML, we'll try to dangerously set it.
  return <div dangerouslySetInnerHTML={{ __html: content }} />;
};

const renderRichTextNodes = (nodes) => {
  if (!nodes || !Array.isArray(nodes)) return null;

  return nodes.map((node, index) => {
    switch (node.type) {
      case "root":
        return <div key={index}>{renderRichTextNodes(node.children)}</div>;
      case "heading":
        const HeadingTag = `h${node.level || 1}`;
        return (
          <HeadingTag key={index} className={`font-bold mt-6 mb-4 ${node.level === 1 ? 'text-2xl' : node.level === 2 ? 'text-xl' : 'text-lg'}`}>
            {renderRichTextNodes(node.children)}
          </HeadingTag>
        );
      case "paragraph":
        return <p key={index} className="mb-4 leading-relaxed">{renderRichTextNodes(node.children)}</p>;
      case "text":
        let text = node.value;
        if (node.bold) text = <strong key={index}>{text}</strong>;
        if (node.italic) text = <em key={index}>{text}</em>;
        return <Fragment key={index}>{text}</Fragment>;
      case "list":
        const ListTag = node.listType === "ordered" ? "ol" : "ul";
        return (
          <ListTag key={index} className={`mb-4 ml-6 ${node.listType === "ordered" ? "list-decimal" : "list-disc"}`}>
            {renderRichTextNodes(node.children)}
          </ListTag>
        );
      case "list-item":
        return <li key={index} className="mb-1">{renderRichTextNodes(node.children)}</li>;
      case "link":
        return (
          <a key={index} href={node.url} target={node.target} className="text-primary hover:underline">
            {renderRichTextNodes(node.children)}
          </a>
        );
      default:
        return null;
    }
  });
};

// Recently Viewed horizontal row with an always-visible 2px theme scrollbar.
// The native scrollbar is hidden and replaced by a custom indicator whose thumb
// width/position tracks the scroll offset, so it stays visible even on mobile.
function RecentlyViewedRow({ products }) {
  const scrollRef = useRef(null);
  const pathname = usePathname();
  const [thumb, setThumb] = useState({ width: 100, left: 0 });

  const updateThumb = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const { scrollLeft, scrollWidth, clientWidth } = el;
    if (scrollWidth <= clientWidth) {
      setThumb({ width: 100, left: 0 });
      return;
    }
    setThumb({
      width: (clientWidth / scrollWidth) * 100,
      left: (scrollLeft / scrollWidth) * 100,
    });
  }, []);

  useEffect(() => { updateThumb(); }, [updateThumb, products]);

  return (
    <div className="bg-[#FEF5F1]/60 rounded-[10px] px-4 py-4">
      <h3 className="font-figtree font-semibold text-xs leading-none tracking-normal text-black mb-3">
        RECENTLY VIEWED
      </h3>
      <div
        ref={scrollRef}
        onScroll={updateThumb}
        className="flex gap-3 overflow-x-auto snap-x"
        style={{ scrollbarWidth: "none", msOverflowStyle: "none" }}
      >
        {products.map((item) => {
          const imgSrc = item.images?.[0]?.url || item.image?.url || item.image;
          if (!imgSrc) return null;
          return (
            <Link
              prefetch={false}
              key={item.id || item.shopifyId || item.handle}
              href={`/products/${item.handle}`}
              onClick={() => {
                pushPromoClick({
                  creative_name: "Plp Mobile - Recently Viewed Carousel",
                  location_id: pathname,
                  promo_id: item.handle,
                  promo_name: item.title,
                });
              }}
              className="shrink-0 w-[144px] snap-start cursor-pointer"
            >
              <div className="relative aspect-square bg-white rounded-[8px] overflow-hidden">
                <Image
                  loader={shopifyLoader}
                  src={imgSrc}
                  alt={item.title || "Recently viewed"}
                  fill
                  sizes="144px"
                  className="object-contain mix-blend-multiply p-2"
                />
              </div>
            </Link>
          );
        })}
      </div>
      {/* Always-visible 2px custom scrollbar in theme colors */}
      <div className="relative mt-3 h-[2px] w-full rounded-full bg-[#5A413F]/10 overflow-hidden">
        <div
          className="absolute top-0 h-full rounded-full bg-gradient-to-r from-[#B77767] to-[#5A413F]"
          style={{ width: `${thumb.width}%`, left: `${thumb.left}%` }}
        />
      </div>
    </div>
  );
}

function CollectionPageView({ params: paramsPromise, initialData, storePages = null, collectionData = null, categoryGroups = [], dashboardStore = null, inHand = null, searchParams, isStaticShell = false }) {
  const params = use(paramsPromise);
  const handle = params?.handle || "all";

  // Store pages backed by the dashboard database: every collection request for
  // this page goes to the dashboard store API instead of the Shopify backend.
  // "Fast Shipping" collections (`inHand` = category, "" for all): the product
  // list comes from the dashboard's in-hand stock; everything else (header,
  // metadata) stays on the backend.
  const isDashboardStore = Boolean(dashboardStore);
  const isInHand = inHand !== null && inHand !== undefined;
  // Extra stores ticked in the Store Pickup drawer (?also=), named by the
  // dashboard response; the server-rendered page never has them.
  const [alsoStores, setAlsoStores] = useState([]);
  const apiFetch = useCallback(
    async (url, options) => {
      if (isDashboardStore) {
        const data = await dashboardStoreFetch(handle, url);
        if (data && Array.isArray(data.alsoStores)) setAlsoStores(data.alsoStores);
        if (data !== null) return data;
      } else if (isInHand) {
        const data = await inHandFetch(inHand, url);
        if (data !== null) return data;
      }
      return backendApiFetch(url, options);
    },
    [isDashboardStore, isInHand, inHand, handle]
  );
  // "Store Pickup" drawer (pincode -> nearest stores -> ticked stores first).
  const showStorePickup = dashboardStoresEnabled();
  const [isStorePickupOpen, setIsStorePickupOpen] = useState(false);
  // No saved pincode yet -> "Browse Designs In Stores" pincode popup first.
  const [isPincodePopupOpen, setIsPincodePopupOpen] = useState(false);
  const { pincode: savedPincode, commit: commitPincode } = useUserPincode();
  const openStorePickup = () => {
    if (!isDashboardStore && savedPincode.length !== 6) setIsPincodePopupOpen(true);
    else setIsStorePickupOpen(true);
  };

  // ?availability_in_store=malad,chembur-store : these stores' designs first,
  // then every other store nearest first (to the saved pincode), then
  // made-to-order. Read in the browser only (the page itself is cached).
  const pickupEnabled = showStorePickup && !isDashboardStore;
  const urlStores = useMemo(
    () => (pickupEnabled ? parseStoreParam(searchParams.get(AVAILABILITY_PARAM)) : []),
    [pickupEnabled, searchParams]
  );
  // "Pick Up Today" stays on across collection pages until switched off
  // (saved in the browser with the pincode it was chosen for).
  const savedPickup = useSyncExternalStore(subscribePickupToday, getPickupToday, () => null);
  // Stores near the saved pincode (same cached lookup the Store Pickup sheet
  // preloads): orders the rest after the chosen stores, and names the store
  // in "Pick Up Today at".
  const pickupKey = pickupEnabled && savedPincode.length === 6 ? `${savedPincode}|${pickupWithin(handle)}` : "";
  const [pickupView, setPickupView] = useState(null); // { key, stores } from the dashboard
  useEffect(() => {
    if (!pickupKey) return undefined;
    let live = true;
    lookupStores(savedPincode, pickupWithin(handle))
      .then((view) => live && setPickupView({ key: pickupKey, stores: view.stores || [] }))
      .catch(() => live && setPickupView({ key: pickupKey, stores: [] }));
    return () => {
      live = false;
    };
  }, [pickupKey, savedPincode, handle]);
  const pickupLoaded = Boolean(pickupKey) && pickupView?.key === pickupKey;
  const pickupStores = pickupLoaded ? pickupView.stores : [];
  // Nearest walk-in store with designs (head office / warehouse come last).
  const nearestPickupStore = pickupStores.find((s) => s.designs > 0) || pickupStores[0] || null;
  // The stores shown first: the URL, else the saved choice (for a new pincode:
  // its nearest store, once the lookup has answered).
  const savedOn = pickupEnabled && !urlStores.length && savedPickup?.on;
  // A choice saved without a pincode (e.g. from a shared link opened before the
  // pincode was read) applies to any pincode.
  const savedForThisPincode =
    savedOn && savedPickup.handles.length > 0 && (!savedPickup.pincode || savedPickup.pincode === savedPincode);
  const availabilityStores = urlStores.length
    ? urlStores
    : savedForThisPincode
      ? savedPickup.handles
      : savedOn && nearestPickupStore?.handle
        ? [nearestPickupStore.handle]
        : [];
  // Saved choice waiting for the nearby lookup: hold the first product fetch.
  const pickupPending = savedOn && !availabilityStores.length && Boolean(pickupKey) && !pickupLoaded;
  // A store choice in the URL (switch, store sheet, popup, shared link) is remembered.
  // The URL stays clean: the choice lives in the browser. A link that carries
  // ?availability_in_store= (shared / old link) is saved, then the parameter
  // is removed from the address bar.
  const stripAvailabilityParam = () => {
    if (!searchParams.get(AVAILABILITY_PARAM)) return;
    const params = new URLSearchParams(searchParams.toString());
    params.delete(AVAILABILITY_PARAM);
    params.delete("cursor");
    const qs = params.toString();
    router.replace(`${pathname}${qs ? `?${qs}` : ""}`, { scroll: false });
  };
  const urlStoresKey = urlStores.join(",");
  useEffect(() => {
    if (!urlStoresKey) return;
    setPickupToday({ on: true, handles: urlStoresKey.split(","), pincode: savedPincode });
    stripAvailabilityParam();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlStoresKey]);
  const availabilityOrder = availabilityStores.length
    ? [...availabilityStores, ...pickupStores.map((s) => s.handle).filter((h) => h && !availabilityStores.includes(h))].join(",")
    : "";
  // On = these stores first on every collection page; off = normal order.
  const setAvailability = (handles, pin = savedPincode) => {
    setPickupToday(handles.length ? { on: true, handles, pincode: pin } : null);
    stripAvailabilityParam();
  };
  // "Pick Up Today at" shows only once the shopper has given a pincode.
  const showPickupToday = savedPincode.length === 6;
  // "Pick Up Today at": the chosen store, else the nearest store with designs.
  const pickupTodayHandle = availabilityStores[0] || nearestPickupStore?.handle || "";
  const pickupTodayStore = pickupStores.find((s) => s.handle === pickupTodayHandle);
  const pickupTodayName = pickupTodayStore
    ? pickupTodayStore.display_name || String(pickupTodayStore.name || "").replace(/\s*Lucira\s+Store\s*$/i, "").trim()
    : pickupTodayHandle.replace(/-store$/, "").replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
  const onPickupTodayToggle = (on) => {
    if (!on) return setAvailability([]);
    if (!pickupTodayHandle) return openStorePickup();
    setAvailability([pickupTodayHandle]);
  };
  // Popup answer: save the pincode, then the nearest store with designs comes first.
  const onPincodeResolved = (pin, stores) => {
    commitPincode(pin);
    setIsPincodePopupOpen(false);
    const first = stores.find((s) => s.designs > 0) || stores[0];
    if (first?.handle) setAvailability([first.handle], pin);
  };

  // Dashboard-managed PLP banners (falls back to the default banner if no override exists).
  const plpBanners = initialData?.plpBanners || {};
  const topBannerDefault = plpBanners.topBanner?.default || FALLBACK_TOP_DEFAULT;
  const topBannerPlainGold = plpBanners.topBanner?.plainGold || FALLBACK_TOP_PLAIN_GOLD;
  const topBannerOverrides = Array.isArray(plpBanners.topBanner?.overrides)
    ? plpBanners.topBanner.overrides
    : [];
  const topBannerOverride = topBannerOverrides.find((o) => o.handles?.includes(handle)) || null;

  const isPlainGold = !topBannerOverride && Boolean(
    (topBannerPlainGold?.handles && topBannerPlainGold.handles.includes(handle)) ||
    handle.startsWith("plain-gold") ||
    handle.startsWith("gold-") ||
    handle.includes("plain-gold") ||
    handle.includes("gold-jewellery")
  );
  const effectiveTopDefault = (isPlainGold && topBannerPlainGold?.desktopImage)
    ? topBannerPlainGold
    : topBannerDefault;
  const allInpageBanners = plpBanners.inpageBanners?.length
    ? plpBanners.inpageBanners
    : FALLBACK_INPAGE_BANNERS;
  // Banners targeted at this collection (`handles`) replace the global ones here,
  // each shown once at its own `after` position; untargeted ones keep the 6/16 cadence.
  const scopedInpageBanners = allInpageBanners
    .filter((b) => b.handles?.includes(handle))
    .sort((a, b) => (a.after ?? 6) - (b.after ?? 6));
  const inpageBanners = scopedInpageBanners.length
    ? scopedInpageBanners
    : allInpageBanners.filter((b) => !b.handles?.length);

  // Dashboard-managed Jewelry on EMI content & calculator settings
  const emiSettings = initialData?.emiSettings || null;

  // Dashboard-managed store pages. `storeHandles` covers every store, including
  // ones whose hero is switched off — those collections then render no top
  // banner at all, which is what the old hard-coded STORE_HANDLES list did.
  const storeHandles = storeCollectionHandles(storePages);

  const router = useRouter();
  const pathname = usePathname();
  const [isPending, startTransition] = useTransition();
  const [optimisticParams, setOptimisticParams] = useState(searchParams);

  useEffect(() => {
    setOptimisticParams(searchParams);
  }, [searchParams]);

  const dispatch = useDispatch();
  const user = useSelector((state) => state.user.user);
  const recentlyViewed = useSelector(selectRecentlyViewed);
  const recentlyViewedProducts = recentlyViewed?.products || [];

  const limit = 16;

  const [expandedFilters, setExpandedFilters] = useState({ "Material Type": true, Material: true });
  const loadMoreRef = useRef(null);
  const productsTopRef = useRef(null);

  // Scroll up to where the product grid starts (just below the header/banner),
  // instead of jumping all the way to the top of the page.
  //
  // Deliberately INSTANT. A smooth scroll here animates for about a second while
  // the grid underneath it is being replaced — the result set changes length, the
  // sidebar reflows, and infinite scroll drops from whatever depth the shopper had
  // reached back to one page — so the animation spends its whole duration chasing a
  // target that keeps moving. Landing at the top immediately also means the height
  // changes that follow happen below the fold instead of shoving the viewport around.
  const scrollToProductsTop = useCallback(() => {
    productsTopRef.current?.scrollIntoView({ block: "start" });
  }, []);

  const isMobile = useMediaQuery("(max-width: 1023px)");
  const [activeMobileGroup, setActiveMobileGroup] = useState(null);
  const [isFilterSheetOpen, setIsFilterSheetOpen] = useState(false);
  const [isSortSheetOpen, setIsSortSheetOpen] = useState(false);

  // "Shop by …" category carousels — one per menu group that exists for this
  // collection's category (empty for categories without such groups). Built on
  // the server (page.js) and passed in as `categoryGroups`.

  // Helper to process filters
  const processFilters = useCallback((filtersData) => {
    const mergedData = {};
    Object.entries(filtersData || {}).forEach(([groupKey, options]) => {
      if (groupKey === "Price") {
        mergedData[groupKey] = options;
      } else if (Array.isArray(options)) {
        const mergedOptionsMap = new Map();
        options.forEach((opt) => {
          let label = (opt.label || "").trim();
          if (groupKey === "Metal Purity") {
            if (label === "14K") label = "14KT";
            else if (label === "18K") label = "18KT";
            else if (label === "9K") label = "9KT";
          }
          if (groupKey === "Metal Color") {
            if (label === "R" || label.toLowerCase() === "rose") label = "Rose Gold";
            if (label === "Y" || label.toLowerCase() === "yellow") label = "Yellow Gold";
            if (label === "W" || label.toLowerCase() === "white") label = "White Gold";
          }
          if (mergedOptionsMap.has(label)) {
            const existing = mergedOptionsMap.get(label);
            existing.count += opt.count || 0;
          } else {
            mergedOptionsMap.set(label, { ...opt, label, value: opt.value !== undefined ? opt.value : label });
          }
        });
        mergedData[groupKey] = Array.from(mergedOptionsMap.values());
      }
    });

    // Carat ranges must read in natural ascending order (Below 0.25 → 2.00+),
    // not by product count. Sort by each range's lower bound; "Below X" bands
    // always sort first.
    const caratLowerBound = (label) => {
      const l = (label || "").toLowerCase();
      if (l.includes("below") || l.includes("under") || l.includes("less than")) return -1;
      const match = label?.match(/[\d.]+/);
      return match ? parseFloat(match[0]) : Infinity;
    };

    // Material Type follows a fixed editorial order rather than product count.
    // Matched on a normalized key so spacing and Colour/Color spelling don't break it.
    const normalizeLabel = (label) =>
      (label || "").toLowerCase().replace(/colour/g, "color").replace(/[^a-z0-9]/g, "");
    const MATERIAL_TYPE_ORDER = [
      "Gold & Diamond",
      "Gold & Colour Diamond",
      "Gold,Diamond & Gemstone",
      "Plain Gold",
      "Platinum & Diamond",
    ].map(normalizeLabel);
    const materialTypeRank = (label) => {
      const idx = MATERIAL_TYPE_ORDER.indexOf(normalizeLabel(label));
      return idx === -1 ? Infinity : idx; // unknown labels sort to the end
    };

    const sortedData = {};
    Object.entries(mergedData).forEach(([groupKey, options]) => {
      if (groupKey === "Price") {
        sortedData[groupKey] = options;
      } else if (Array.isArray(options)) {
        if (/carat/i.test(groupKey)) {
          sortedData[groupKey] = [...options].sort(
            (a, b) => caratLowerBound(a.label) - caratLowerBound(b.label)
          );
        } else if (/material\s*type/i.test(groupKey)) {
          sortedData[groupKey] = [...options].sort(
            (a, b) => materialTypeRank(a.label) - materialTypeRank(b.label)
          );
        } else {
          sortedData[groupKey] = [...options].sort((a, b) => {
            if (b.count !== a.count) {
              return b.count - a.count;
            }
            const aLabel = a.label?.toString() || "";
            const bLabel = b.label?.toString() || "";
            const aNum = parseFloat(aLabel);
            const bNum = parseFloat(bLabel);
            if (!isNaN(aNum) && !isNaN(bNum)) return aNum - bNum;
            return aLabel.localeCompare(bLabel, undefined, { numeric: true, sensitivity: 'base' });
          });
        }
      }
    });

    // Ensure Price is exactly at the 4th index (index 3)
    const finalSortedData = {};
    const keys = Object.keys(sortedData).filter(k => k !== "Price");
    keys.splice(3, 0, "Price");

    keys.forEach(k => {
      if (sortedData[k]) {
        finalSortedData[k] = sortedData[k];
      }
    });

    return finalSortedData;
  }, []);

  // Data State
  // `availableFilters` is the NARROWED facet list from the last response — the live
  // counts. `baseFilters` is the collection's full facet list, which never narrows;
  // it is what URL params are translated against and what fixes the sidebar's
  // option order. See BASE_FILTER_CACHE above.
  const [availableFilters, setAvailableFilters] = useState(() => {
    // collData.filters FIRST. Both payloads are in initialData, but only this one is
    // the same facet list every later response carries. initialData.filterData comes
    // from the EXPO endpoint /api/products/filters, which names the same groups
    // differently ("Weight Ranges" vs "Weight", "Carat Range" vs "Carat range",
    // "Material" vs "Material Type", "Product Type" vs "Product Category"), reports
    // different counts (Chembur 272 vs 282) and carries Location-GID inputs instead
    // of native filter inputs. Seeding the sidebar from it meant every single page
    // load rewrote the whole filter panel — headings renamed, rows re-sorted, counts
    // jumping — the moment the real response landed. It stays only as a fallback.
    if (initialData?.collData?.filters) {
      return processFilters(initialData.collData.filters);
    }
    if (initialData && initialData.filterData) {
      return processFilters(initialData.filterData);
    }
    return {};
  });
  const [baseFilters, setBaseFilters] = useState(() => {
    const cached = BASE_FILTER_CACHE.get(handle);
    if (cached) return cached;
    if (initialData?.collData?.filters) {
      const processed = processFilters(initialData.collData.filters);
      BASE_FILTER_CACHE.set(handle, processed);
      return processed;
    }
    return {};
  });
  const [filtersLoading, setFiltersLoading] = useState(!initialData);
  const [collection, setCollection] = useState(() => {
    const src = initialData?.collData?.collection || collectionData;
    if (src) {
      return {
        title: src.title || collectionData?.title || handle.replace(/-/g, " "),
        description: src.description || collectionData?.description || "",
        descriptionHtml: src.descriptionHtml || collectionData?.descriptionHtml || "",
        metafields: src.metafields || collectionData?.metafields || {}
      };
    }
    return { title: "", description: "", descriptionHtml: "" };
  });

  useEffect(() => {
    if (!collection?.descriptionHtml && collectionData?.descriptionHtml) {
      setCollection(prev => ({
        ...prev,
        title: prev.title || collectionData.title,
        description: prev.description || collectionData.description,
        descriptionHtml: collectionData.descriptionHtml,
      }));
    }
  }, [collectionData, collection?.descriptionHtml]);

  // Ensure all tables in PLP HTML have horizontal scroll wrappers (overflow-x: auto)
  const formattedDescriptionHtml = useMemo(() => {
    if (!collection?.descriptionHtml || typeof collection.descriptionHtml !== "string") {
      return "";
    }
    const html = collection.descriptionHtml;
    return html.replace(
      /(<div[^>]*class=["'][^"']*(?:tw|table-scroll-wrapper|overflow-x)[^"']*["'][^>]*>[\s\S]*?<\/div>)|(<table[\s\S]*?<\/table>)/gi,
      (match, alreadyWrapped, rawTable) => {
        if (alreadyWrapped) return alreadyWrapped;
        if (rawTable) {
          return `<div class="tw table-scroll-wrapper overflow-x-auto max-w-full w-full my-6 rounded-lg border border-[#EADFD8] bg-white shadow-sm" style="overflow-x:auto;-webkit-overflow-scrolling:touch;max-width:100%;width:100%;display:block;">${rawTable}</div>`;
        }
        return match;
      }
    );
  }, [collection?.descriptionHtml]);

  const [dbCollection, setDbCollection] = useState(null);
  const [isProfileComplete, setIsProfileComplete] = useState(() => {
    if (typeof window !== 'undefined') {
      try {
        // Fallback: check both the logged-in key and the generic key on initial load
        const specificKey = user?.id ? `lucira_profile_data_${user.id.split('/').pop()}` : null;
        let raw = specificKey ? localStorage.getItem(specificKey) : null;
        if (!raw) raw = localStorage.getItem('lucira_profile_data');
        if (raw) {
          const p = JSON.parse(raw);
          return !!p.profileComplete;
        }
      } catch (e) { }
    }
    return false;
  });

  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        const key = user?.id ? `lucira_profile_data_${user.id.split('/').pop()}` : 'lucira_profile_data';
        const raw = localStorage.getItem(key);
        if (raw) {
          const p = JSON.parse(raw);
          setIsProfileComplete(!!p.profileComplete);
        } else {
          setIsProfileComplete(false);
        }
      } catch (e) { }
    }
  }, [user?.id]);

  // Expose the collection title globally so shared widgets (e.g. the floating
  // WhatsApp button) can read the exact collection name instead of parsing document.title.
  useEffect(() => {
    window.__LUCIRA_COLLECTION__ = collection?.title || "";
    return () => {
      delete window.__LUCIRA_COLLECTION__;
    };
  }, [collection?.title]);

  // Store-proximity ordering. Empty string = no pincode, unknown pincode, or no
  // store in range — in which case every request below is byte-for-byte what it
  // was before this feature existed. Resolved BEFORE the product state below so
  // the memo key is known while that state is still initialising.
  const { storesParam, storesReady: pincodeRankingReady, pincode } = useStoreOrdering();
  // Is the store ordering for this view known yet? Store Pickup (dashboard):
  // only while "Pick Up Today" is on, once the nearby-store lookup has answered.
  const storesReady = showStorePickup
    ? !pickupPending && (!availabilityStores.length || !pickupKey || pickupLoaded)
    : pincodeRankingReady;
  // Only the default sort is reordered; an explicit Price/Newest choice must win
  // outright. The backend enforces this too, but not sending the parameter keeps
  // sorted views on the same server cache entries they already had.
  // Store Pickup on (dashboard): stores order the list only while
  // "Pick Up Today" is switched on (?availability_in_store=); switched off is
  // the normal collection order. Dashboard off: the old pincode ranking.
  const effectiveStores = showStorePickup ? availabilityOrder : storesParam;
  const storeOrderParam =
    !isDashboardStore && effectiveStores && (searchParams.get("sort") || "manual") === "manual"
      ? `&stores=${encodeURIComponent(effectiveStores)}`
      : "";

  // Identifies one exact rendered result: the view AND the ordering applied to it.
  const viewCacheKey = `${handle}|${searchParams.toString()}|${limit}|${storeOrderParam}`;
  const cachedView = ORDERED_VIEW_CACHE.get(viewCacheKey);

  // The SSG payload is the WHOLE collection (page.js sends no filters), so it is
  // only a valid first paint for an unfiltered URL. On a filtered one it is the
  // wrong answer to the question the URL asked — see urlHasActiveFilters above.
  // A cached view always wins: that one was fetched for this exact URL.
  const ssgIsStale = !cachedView && urlHasActiveFilters(searchParams, baseFilters);

  // True whenever this mount WILL show a store-ordered grid but that ordering
  // has not arrived yet, so `initialData` (build-time order) must not be painted:
  //
  //   - storeOrderParam !== "" — the ranking is already known and this view's
  //     request carries it. This is the collection -> collection case: the
  //     ranking resolved on the PREVIOUS page, so storesReady is already true on
  //     arrival and the old `!storesReady` test missed it entirely. Measured on
  //     earrings -> rings: 1.2s of build-time order on screen before the ordered
  //     response replaced it, in full view of the shopper.
  //   - pincode saved but not yet resolved — the first page load in a tab.
  //
  // A cached view always wins: that one was fetched for this exact key already.
  // Read only at mount (via the lazy initializers below and the ref that freezes
  // it), because it describes a FIRST-PAINT decision, not a live one — later
  // renders are handled by the fetch effect's own reshuffle-avoidance logic.
  const awaitingPincodeOrder =
    !cachedView && (storeOrderParam !== "" || (pincode.length === 6 && !storesReady));

  const [products, setProducts] = useState(() => {
    if (cachedView) return cachedView.products;
    if (ssgIsStale || awaitingPincodeOrder) return [];
    return (initialData?.collData?.products || []).filter(p => !p.tags?.some(t => t?.toLowerCase() === 'hidden'));
  });
  const [pagination, setPagination] = useState(() =>
    cachedView?.pagination ||
    (ssgIsStale ? { hasNextPage: false, endCursor: null } : initialData?.collData?.pageInfo) ||
    { hasNextPage: false, endCursor: null }
  );
  const [productsLoading, setProductsLoading] = useState(
    ((!initialData || ssgIsStale) && !cachedView) || awaitingPincodeOrder
  );
  const [isFetchingNextPage, setIsFetchingNextPage] = useState(false);
  const [totalCount, setTotalCount] = useState(() =>
    cachedView?.totalCount || (ssgIsStale ? 0 : initialData?.collData?.totalProducts) || 0
  );

  // Safety valve: if the pincode -> store ranking lookup is unusually slow (flaky
  // network, backend hiccup — resolution is normally a ~40ms memoised lookup),
  // don't leave the shopper looking at skeletons forever. After the timeout, fall
  // back to painting `initialData`'s default order — exactly what happens today
  // when no wait is applied — and let the store-ordered fetch swap it in silently
  // whenever it does land. Mirrors the backend's own STORE_ORDER_BUDGET_MS
  // fallback: past the budget, serve the un-personalised order rather than block.
  //
  // Never paints a stale SSG payload though: on a filtered URL the whole
  // collection is the wrong answer (see ssgIsStale), so there the skeletons stay
  // until the real fetch settles.
  const awaitingPincodeOrderAtMount = useRef(awaitingPincodeOrder && !ssgIsStale).current;
  useEffect(() => {
    if (!awaitingPincodeOrderAtMount) return;
    const timer = setTimeout(() => {
      setProducts((prev) =>
        prev.length > 0
          ? prev
          : (initialData?.collData?.products || []).filter((p) => !p.tags?.some((t) => t?.toLowerCase() === "hidden"))
      );
      setProductsLoading((prev) => (prev ? false : prev));
    }, PINCODE_ORDER_WAIT_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [awaitingPincodeOrderAtMount, initialData]);

  // Set initial active mobile group if needed. Seeded from the base list so the
  // sheet always opens on the same group, whatever the current selection is.
  useEffect(() => {
    const seed = Object.keys(baseFilters).length > 0 ? baseFilters : availableFilters;
    if (initialData && Object.keys(seed).length > 0 && !activeMobileGroup) {
      setActiveMobileGroup(firstFilterGroup(Object.keys(seed)));
    }
  }, []);

  const isFirstRender = useRef(true);

  // Identifies "the same view" — handle, filters, sort, page size. When only the
  // store ordering changed, the grid on screen is still valid, so it is swapped
  // in place instead of being blanked to skeletons.
  const viewKeyRef = useRef("");

  const [trueMinPrice, setTrueMinPrice] = useState(null);
  const [trueMaxPrice, setTrueMaxPrice] = useState(null);

  // These two only refine the price SLIDER's end stops — availableFilters.Price
  // already carries usable bounds — yet they used to fire on every mount and take
  // ~5s each on the live backend, holding two of the browser's six connections to
  // that host while the product fetch queued behind them. Deferred until the shopper
  // actually opens Price, which is the only moment the value is visible.
  const priceBoundsWanted = !!expandedFilters?.Price || activeMobileGroup === "Price";

  useEffect(() => {
    if (!priceBoundsWanted) return;
    let isMounted = true;
    async function fetchTrueBounds() {
      try {
        const [minData, maxData] = await Promise.all([
          apiFetch(`/api/collection?handle=${handle}&sort=price_low_high&limit=1`),
          apiFetch(`/api/collection?handle=${handle}&sort=price_high_low&limit=1`)
        ]);

        if (isMounted) {
          if (minData?.products && minData.products.length > 0) {
            const minP = Number(minData.products[0].price) || 0;
            if (minP > 0) setTrueMinPrice(minP);
          }
          if (maxData?.products && maxData.products.length > 0) {
            const maxP = Number(maxData.products[0].price) || 0;
            if (maxP > 0) setTrueMaxPrice(maxP);
          }
        }
      } catch (e) {
        console.error("Failed to fetch true price bounds:", e);
      }
    }
    fetchTrueBounds();
    return () => { isMounted = false; };
  }, [handle, priceBoundsWanted]);

  const [absolutePrice, setAbsolutePrice] = useState({ min: null, max: null });

  useEffect(() => {
    if (availableFilters?.Price) {
      // Handle both Array (Shopify API format) and Object (Expo API format)
      const priceData = Array.isArray(availableFilters.Price) ? availableFilters.Price[0] : availableFilters.Price;

      setAbsolutePrice(prev => {
        let newMin = prev.min;
        if (priceData?.min !== undefined && priceData.min > 0) {
          newMin = prev.min === null ? priceData.min : Math.min(prev.min, priceData.min);
        } else if (prev.min === null || prev.min === 0) {
          newMin = trueMinPrice !== null ? trueMinPrice : prev.min;
        }

        let newMax = prev.max;
        if (priceData?.max !== undefined && priceData.max > 0) {
          newMax = prev.max === null ? priceData.max : Math.max(prev.max, priceData.max);
        } else if (prev.max === null || prev.max === 500000) {
          newMax = trueMaxPrice !== null ? trueMaxPrice : (prev.max || 500000);
        }

        return {
          min: newMin,
          max: newMax
        };
      });
    }
  }, [availableFilters, trueMinPrice, trueMaxPrice]);

  const [localPriceRange, setLocalPriceRange] = useState({
    min: searchParams.get("filter.v.price.gte") || "",
    max: searchParams.get("filter.v.price.lte") || ""
  });

  useEffect(() => {
    setLocalPriceRange({
      min: searchParams.get("filter.v.price.gte") || "",
      max: searchParams.get("filter.v.price.lte") || ""
    });
  }, [searchParams]);

  const isOptionSelected = useCallback(
    (groupKey, opt) => optimisticParams.getAll(opt.urlKey || groupKey).includes(String(opt.value)),
    [optimisticParams]
  );

  // ───────────────────────────────────────────────────────────────────────────
  // What the sidebar, the chips and the filter count all read.
  //
  // Membership and ORDER come from `baseFilters`, so applying one filter can no
  // longer re-sort the groups it did not touch — the rows a shopper is aiming at
  // stay where they were. Counts come from `availableFilters`, so they still
  // narrow live.
  //
  // A group is rendered only while its options are reachable: anything the current
  // selection has driven to zero drops out, EXCEPT an option that is itself
  // selected — that one always stays, otherwise the shopper is left with a filter
  // that is applied but has no checkbox and no chip to switch it off.
  // ───────────────────────────────────────────────────────────────────────────
  const displayFilters = useMemo(() => {
    const base = Object.keys(baseFilters).length > 0 ? baseFilters : availableFilters;
    const out = {};

    Object.entries(base).forEach(([groupKey, options]) => {
      if (HIDDEN_FILTER_GROUPS.test(groupKey)) return;
      if (groupKey === "Price") {
        out.Price = availableFilters.Price ?? options;
        return;
      }
      if (!Array.isArray(options)) return;

      // Absent group = this response carried no facet for it, so treat every option
      // as unreachable rather than silently keeping stale counts.
      const narrowed = Array.isArray(availableFilters[groupKey]) ? availableFilters[groupKey] : null;
      const liveCounts = new Map();
      if (narrowed) narrowed.forEach((o) => liveCounts.set(String(o.value), o.count || 0));

      const rows = options
        .map((opt) => {
          const isChecked = isOptionSelected(groupKey, opt);
          // Shopify already reports the right number for a checked row. Inside a group
          // that has a selection it counts as if only THIS value were ticked, narrowed by
          // every OTHER group — the convention for an OR group, which this is (Chembur 8 +
          // Malad 10 returns 15 items, the union). Two consequences: the response's count
          // beats the base count even when the row is checked, because the base one ignores
          // every other active group (Chembur+18KT shows 52 items; the API says 52, the base
          // list says 216); and a count above the view total is CORRECT, so capping it is
          // wrong — that flattened distinct rows onto one number (Chembur+Round gives 5
          // items with true counts 6/5/6/6/9/7/4, all but one printed as 5).
          //
          // The base count survives only as the fallback for a checked option this response
          // omitted, so its row keeps a number instead of dropping to 0 and being filtered
          // out below, which would leave an applied filter with no checkbox to switch off.
          const liveCount = narrowed ? liveCounts.get(String(opt.value)) : (opt.count || 0);
          const currentCount = liveCount ?? (isChecked ? (opt.count || 0) : 0);

          return {
            ...opt,
            count: currentCount,
          };
        })
        .filter((opt) => opt.count > 0 || isOptionSelected(groupKey, opt));

      if (rows.length > 0) out[groupKey] = rows;
    });

    // Material Type always leads the list.
    const materialKey = Object.keys(out).find((k) => MATERIAL_GROUP.test(k));
    if (!materialKey) return out;
    const { [materialKey]: material, ...rest } = out;
    return { [materialKey]: material, ...rest };
  }, [baseFilters, availableFilters, isOptionSelected]);

  // A group whose every option has been narrowed away is no longer rendered, so the
  // mobile sheet would show an empty right-hand pane if it was the one open.
  useEffect(() => {
    const keys = Object.keys(displayFilters);
    if (keys.length > 0 && activeMobileGroup && !keys.includes(activeMobileGroup)) {
      setActiveMobileGroup(keys[0]);
    }
  }, [displayFilters, activeMobileGroup]);

  const activeFilterCount = useMemo(() => {
    let count = 0;
    Object.entries(displayFilters).forEach(([groupKey, options]) => {
      if (groupKey === "Price") {
        if (optimisticParams.get("filter.v.price.gte") || optimisticParams.get("filter.v.price.lte")) count++;
      } else if (Array.isArray(options)) {
        options.forEach((opt) => {
          if (isOptionSelected(groupKey, opt)) count++;
        });
      }
    });
    return count;
  }, [displayFilters, optimisticParams, isOptionSelected]);

  const applyPriceFilter = useCallback((committedValues) => {
    const params = new URLSearchParams(optimisticParams.toString());
    const minVal = committedValues && Array.isArray(committedValues) ? String(committedValues[0]) : localPriceRange.min;
    const maxVal = committedValues && Array.isArray(committedValues) ? String(committedValues[1]) : localPriceRange.max;

    if (minVal && minVal !== "0") params.set("filter.v.price.gte", minVal);
    else params.delete("filter.v.price.gte");
    if (maxVal && maxVal !== "0") params.set("filter.v.price.lte", maxVal);
    else params.delete("filter.v.price.lte");

    // Fire promoClick datalayer when the price slider is committed, mirroring toggleFilter
    pushPromoClick({
      creative_name: "Plp Filters",
      location_id: pathname,
      promo_id: "filter.v.price",
      promo_name: `Price: ₹${new Intl.NumberFormat("en-IN").format(Number(minVal) || 0)} - ₹${new Intl.NumberFormat("en-IN").format(Number(maxVal) || 0)}`,
    });

    params.delete("cursor");
    setOptimisticParams(params);
    startTransition(() => {
      router.push(`${pathname}?${params.toString()}`, { scroll: false });
    });
    scrollToTop();
  }, [localPriceRange, optimisticParams, pathname, router]);

  // Live-drag: apply after a short pause so results update while dragging,
  // not only on release, without firing a fetch on every pixel of movement.
  const priceDebounceRef = useRef(null);

  const handlePriceDrag = useCallback(([min, max]) => {
    setLocalPriceRange({ min: String(min), max: String(max) });
    if (priceDebounceRef.current) clearTimeout(priceDebounceRef.current);
    priceDebounceRef.current = setTimeout(() => {
      priceDebounceRef.current = null;
      applyPriceFilter([min, max]);
    }, 400);
  }, [applyPriceFilter]);

  const handlePriceCommit = useCallback((values) => {
    if (priceDebounceRef.current) {
      clearTimeout(priceDebounceRef.current);
      priceDebounceRef.current = null;
    }
    applyPriceFilter(values);
  }, [applyPriceFilter]);

  useEffect(() => () => {
    if (priceDebounceRef.current) clearTimeout(priceDebounceRef.current);
  }, []);

  const resetPriceFilter = useCallback(() => {
    setLocalPriceRange({ min: "", max: "" });
    const params = new URLSearchParams(optimisticParams.toString());
    params.delete("filter.v.price.gte");
    params.delete("filter.v.price.lte");
    params.delete("cursor");
    setOptimisticParams(params);
    startTransition(() => {
      router.push(`${pathname}?${params.toString()}`, { scroll: false });
    });
    scrollToTop();
  }, [optimisticParams, pathname, router]);

  const toggleFilter = (urlKey, value, groupKey, optLabel) => {
    const params = new URLSearchParams(optimisticParams.toString());
    const currentValues = params.getAll(urlKey);
    const isRemoving = currentValues.includes(value);
    if (isRemoving) {
      const remaining = currentValues.filter((v) => v !== value);
      params.delete(urlKey);
      remaining.forEach((v) => params.append(urlKey, v));
    } else {
      params.append(urlKey, value);
      // Fire promoClick datalayer when a filter is applied (not removed)
      pushPromoClick({
        creative_name: "Plp Filters",
        location_id: pathname,
        promo_id: urlKey,
        promo_name: `${groupKey || urlKey}: ${optLabel || value}`,
      });
    }
    params.delete("cursor");
    setOptimisticParams(params);
    startTransition(() => {
      router.push(`${pathname}?${params.toString()}`, { scroll: false });
    });
    scrollToProductsTop();
  };

  const getActiveFiltersForShopify = useCallback((currentSearchParams, currentAvailableFilters) => {
    const filters = [];
    currentSearchParams.forEach((value, key) => {
      if (key.startsWith("filter.")) {
        try {
          if (key === "filter.v.price.gte" || key === "filter.v.price.lte") {
            let existingPrice = filters.find(f => f.price);
            if (existingPrice) {
              if (key === "filter.v.price.gte") existingPrice.price.min = parseFloat(value);
              else existingPrice.price.max = parseFloat(value);
            } else {
              filters.push({
                price: {
                  min: key === "filter.v.price.gte" ? parseFloat(value) : 0,
                  max: key === "filter.v.price.lte" ? parseFloat(value) : 5000000
                }
              });
            }
          } else {
            filters.push({ [key.replace("filter.", "")]: value });
          }
        } catch (e) { }
      } else if (!["sort", "cursor", "limit", "q", "page", "availability_in_store"].includes(key)) {
        // Find matching option in currentAvailableFilters
        let found = false;
        Object.entries(currentAvailableFilters || {}).forEach(([groupName, group]) => {
          if (Array.isArray(group)) {
            // Check if groupName matches the key (case-insensitive)
            const groupMatchesKey = groupName.toLowerCase() === key.toLowerCase();

            group.forEach(opt => {
              if (
                (opt.urlKey === key || opt.label === key || groupMatchesKey) &&
                (opt.value === value || opt.label === value)
              ) {
                filters.push(typeof opt.input === 'string' ? JSON.parse(opt.input) : opt.input);
                found = true;
              }
            });
          }
        });

        // Fallback for productType which is common
        if (!found && key.toLowerCase() === "producttype") {
          filters.push({ productType: value });
        }
      }
    });
    return filters;
  }, []);

  const prefetchFilter = useCallback((urlKey, value) => {
    const params = new URLSearchParams(searchParams.toString());
    const currentValues = params.getAll(urlKey);
    if (currentValues.includes(value)) return;

    params.append(urlKey, value);
    params.delete("cursor");

    const sort = params.get("sort") || "manual";
    const baseSortedData = BASE_FILTER_CACHE.get(handle) || baseFilters || availableFilters;
    const activeFilters = getActiveFiltersForShopify(params, baseSortedData);
    const filterParams = activeFilters.length > 0 ? `&filters=${encodeURIComponent(JSON.stringify(activeFilters))}` : "";

    const apiUrl = `/api/collection?handle=${handle}${filterParams}&sort=${sort}&limit=${limit}${storeOrderParam}`;

    if (!PREFETCH_CACHE.has(apiUrl)) {
      const promise = apiFetch(apiUrl).catch(() => null);
      PREFETCH_CACHE.set(apiUrl, promise);
      setTimeout(() => PREFETCH_CACHE.delete(apiUrl), 10000);
    }
  }, [searchParams, handle, baseFilters, availableFilters, limit, storeOrderParam, getActiveFiltersForShopify]);

  // Initial Fetch & Filter Changes
  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    async function fetchData() {
      // A real pincode whose ordering has not resolved yet. Firing now would
      // fetch the un-ordered page, paint it, and then immediately refetch and
      // repaint the ordered one — two product fetches and the reshuffle the memo
      // above exists to prevent. Resolution is a memoised ~40ms pincode lookup,
      // so waiting for it is cheaper than the request being skipped.
      //
      // Gated on `initialData` so this can never leave an empty grid: with no SSG
      // payload to display there is nothing to protect, and fetching something
      // beats showing nothing.
      if (!storesReady && initialData) return;

      const isInitialMount = isFirstRender.current;
      isFirstRender.current = false;

      // Re-running with an unchanged view means only the store ordering moved.
      // The products on screen are still the right products, so keep them visible
      // and swap the order in when it lands — blanking a populated grid to
      // skeletons would be a worse experience than a brief stale order.
      const viewKey = `${handle}|${searchParams.toString()}|${limit}`;
      const storeOrderOnly = viewKeyRef.current === viewKey;
      viewKeyRef.current = viewKey;

      // The server-rendered payload IS this view when the URL carries nothing
      // (no filter, sort or cursor; tracking params don't count) and no store
      // ordering applies. Re-requesting it only repainted identical data: the
      // route re-renders every minute and the backend caches ten, so this
      // request can never be fresher than the HTML, and every card still checks
      // its own price live. Keep the grid as is. Anything that changes the
      // view — a filter, a sort, a pincode ordering resolving, a missing SSR
      // payload — re-runs this effect with different inputs and fetches exactly
      // as before.
      if (
        isInitialMount &&
        initialData?.collData?.products?.length > 0 &&
        !ssgIsStale &&
        storeOrderParam === "" &&
        !urlAsksForADifferentView(searchParams)
      ) {
        rememberView(viewCacheKey, {
          products: (initialData.collData.products || []).filter(
            (p) => !p.tags?.some((t) => t?.toLowerCase() === "hidden")
          ),
          pagination: initialData.collData.pageInfo || { hasNextPage: false, endCursor: null },
          totalCount: initialData.collData.totalProducts || 0,
        });
        return;
      }

      // Only show loading skeletons if this is NOT the initial mount (e.g. user clicked a filter)
      // On initial mount, we keep the SSG data visible while we fetch fresh data in the background (SWR pattern).
      if (!isInitialMount && !storeOrderOnly) {
        setProductsLoading(true);
        setFiltersLoading(true);
      }

      try {
        const sort = searchParams.get("sort") || "manual";

        // 1. Base mappings. Taken from initialData / the module cache whenever we
        // already have them, which is the normal case — the collection's facet list
        // does not depend on the filters, so re-fetching it on every apply only added
        // a serialised round-trip in front of the products (measured at 2-5s on the
        // live backend) with nothing new to show for it. The request survives purely
        // as the cold path: no SSG payload, first visit. It deliberately does NOT use
        // /api/products/filters, whose Location GIDs are incompatible with the native
        // Shopify filter inputs.
        let baseSortedData = BASE_FILTER_CACHE.get(handle);
        if (!baseSortedData) {
          const baseData = await apiFetch(`/api/collection?handle=${handle}&limit=1`, { signal: controller.signal });
          if (cancelled) return;
          baseSortedData = processFilters(baseData.filters || {});
          BASE_FILTER_CACHE.set(handle, baseSortedData);
          setBaseFilters(baseSortedData);
        }

        // 2. Map the URL parameters to native Shopify input payloads using the base mappings
        const activeFilters = getActiveFiltersForShopify(searchParams, baseSortedData);
        const filterParams = activeFilters.length > 0 ? `&filters=${encodeURIComponent(JSON.stringify(activeFilters))}` : "";

        // 3. Fetch products and narrowed filters from Shopify
        const apiUrl = `/api/collection?handle=${handle}${filterParams}&sort=${sort}&limit=${limit}${storeOrderParam}`;

        let collData;
        if (PREFETCH_CACHE.has(apiUrl)) {
          const promise = PREFETCH_CACHE.get(apiUrl);
          PREFETCH_CACHE.delete(apiUrl);
          try {
            collData = await promise;
          } catch (e) {
            collData = null;
          }
          // prefetchFilter swallows its own failures into null, so a failed
          // prefetch lands here as a resolved null rather than a rejection —
          // without this the null falls through to collData.filters and throws.
          if (!collData) collData = await apiFetch(apiUrl, { signal: controller.signal });
        } else {
          collData = await apiFetch(apiUrl, { signal: controller.signal });
        }
        
        if (cancelled) return;

        // Update UI with narrowed filters
        const narrowedSortedData = processFilters(collData.filters || {});
        setAvailableFilters(narrowedSortedData);
        if (activeFilters.length === 0) {
          BASE_FILTER_CACHE.set(handle, narrowedSortedData);
          setBaseFilters(narrowedSortedData);
        }
        // Seeded from the base list, not the narrowed one, so the mobile sheet's
        // opening group is the same every time rather than whatever the current
        // selection happens to leave first.
        const groupSeed = Object.keys(baseSortedData).length > 0
          ? Object.keys(baseSortedData)
          : Object.keys(narrowedSortedData);
        if (groupSeed.length > 0 && !activeMobileGroup) {
          setActiveMobileGroup(firstFilterGroup(groupSeed));
        }
        setFiltersLoading(false);

        const freshProducts = (collData.products || []).filter(p => !p.tags?.some(t => t?.toLowerCase() === 'hidden'));
        const freshPagination = collData.pageInfo || { hasNextPage: false, endCursor: null };
        const freshTotal = collData.totalProducts || 0;

        setProducts(freshProducts);
        setPagination(freshPagination);
        setTotalCount(freshTotal);

        // Remember this exact (view + ordering) so coming back to it repaints
        // the same grid instead of the un-ordered build-time one.
        rememberView(viewCacheKey, {
          products: freshProducts,
          pagination: freshPagination,
          totalCount: freshTotal,
        });

        try {
          const dbData = await apiFetch(`/api/collection/metadata?handle=${handle}`, { signal: controller.signal });
          if (dbData.success) setDbCollection(dbData.collection);
        } catch (e) { }
      } catch (err) {
        // Ask the signal, not the error: an aborted fetch can surface as a
        // DOMException, a wrapped Error, or the raw abort reason depending on
        // the runtime, and name-matching misses the ones that are not "AbortError".
        if (controller.signal.aborted || err?.name === "AbortError") return;
        console.error("Failed to fetch initial data:", err);
        // The store-ordered first paint starts from an EMPTY grid (see
        // awaitingPincodeOrder). If that fetch fails, fall back to the build-time
        // order rather than leaving the shopper with nothing. Except on a filtered
        // URL, where that payload is the wrong answer (see ssgIsStale).
        if (!cancelled && !ssgIsStale) {
          setProducts((prev) =>
            prev.length > 0
              ? prev
              : (initialData?.collData?.products || []).filter((p) => !p.tags?.some((t) => t?.toLowerCase() === "hidden"))
          );
        }
      } finally {
        if (!cancelled) setProductsLoading(false);
      }
    }
    fetchData().catch((err) => {
      const isAbort =
        err?.name === "AbortError" ||
        err?.code === 20 ||
        controller.signal.aborted ||
        cancelled ||
        String(err?.message || "").toLowerCase().includes("abort");
      if (!isAbort) {
        console.error("Unhandled error in collection fetchData:", err);
      }
    });
    // Abort WITH a reason. Without one the browser mints an anonymous
    // "signal is aborted without reason" DOMException whose only stack frame is
    // this abort() call — the construction site, not whatever promise failed to
    // handle it — which is why this error was untraceable in the dev overlay.
    // Named, any future sighting says where it came from. `name` stays
    // "AbortError" so every existing abort check below still matches.
    return () => {
      cancelled = true;
      controller.abort(new DOMException("collection view changed", "AbortError"));
    };
  }, [handle, searchParams, limit, getActiveFiltersForShopify, processFilters, initialData, storeOrderParam, storesReady, viewCacheKey]);

  // Fetch Next Page
  const fetchNextPage = useCallback(async () => {
    if (!pagination.hasNextPage || isFetchingNextPage) return;
    // `pagination` still describes the PREVIOUS view while a filter change is in
    // flight, so paging here would append a slice of the old result set — or, in
    // store-order mode where the cursor is an offset, an arbitrary slice of the new
    // one — on top of products that are about to be replaced wholesale.
    if (productsLoading) return;
    setIsFetchingNextPage(true);
    try {
      const sort = searchParams.get("sort") || "manual";
      // Mapped against the base facets, exactly as page one was. Using the narrowed
      // list here dropped any selected option the current response no longer
      // mentioned, so page two could arrive filtered more loosely than page one and
      // mix in products the shopper had filtered out.
      const activeFilters = getActiveFiltersForShopify(
        searchParams,
        BASE_FILTER_CACHE.get(handle) || baseFilters || availableFilters
      );
      const filterParams = activeFilters.length > 0 ? `filters=${encodeURIComponent(JSON.stringify(activeFilters))}` : "";

      // `stores` must be carried on every page, not just the first: it is what
      // tells the endpoint to read the cursor as an offset into the ordered list.
      const apiUrl = `/api/collection?handle=${handle}&${filterParams}&sort=${sort}&limit=${limit}&cursor=${pagination.endCursor || ""}${storeOrderParam}`;

      const collData = await apiFetch(apiUrl);

      const nextPagination = collData.pageInfo || { hasNextPage: false, endCursor: null };

      setProducts((prev) => {
        const nextProducts = collData.products || [];
        const existingIds = new Set(prev.map(p => p.id));
        const filteredNew = nextProducts.filter(p => !existingIds.has(p.id) && !p.tags?.some(t => t?.toLowerCase() === 'hidden'));
        const merged = [...prev, ...filteredNew];
        // Keep the memo at the full scrolled depth, so Back from a PDP restores
        // everything the shopper had loaded rather than snapping to page one.
        rememberView(viewCacheKey, {
          products: merged,
          pagination: nextPagination,
          totalCount: collData.totalProducts || collData.pagination?.total || 0,
        });
        return merged;
      });

      setPagination(nextPagination);

      if (collData.totalProducts) setTotalCount(collData.totalProducts);
      else if (collData.pagination?.total) setTotalCount(collData.pagination.total);
    } catch (err) {
      console.error("Failed to load more products:", err);
    } finally {
      setIsFetchingNextPage(false);
    }
  }, [handle, searchParams, pagination, isFetchingNextPage, productsLoading, limit, baseFilters, availableFilters, getActiveFiltersForShopify, storeOrderParam, viewCacheKey]);

  // Infinite scroll trigger
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && pagination.hasNextPage && !isFetchingNextPage && !productsLoading) {
          fetchNextPage();
        }
      },
      {
        rootMargin: "0px 0px 800px 0px", // Increased margin for earlier pre-fetching
        threshold: 0
      }
    );
    if (loadMoreRef.current) observer.observe(loadMoreRef.current);
    return () => observer.disconnect();
  }, [pagination.hasNextPage, isFetchingNextPage, productsLoading, fetchNextPage]);

  // Track product impressions when products are loaded
  const impressionSentRef = useRef(false);
  useEffect(() => {
    if (products.length > 0 && !impressionSentRef.current) {
      impressionSentRef.current = true;
      const currentOrigin = typeof window !== "undefined" ? window.location.origin : "";
      const impressionProducts = getStandardImpressionProducts(products, currentOrigin);
      pushProductImpression(impressionProducts);
    }
  }, [products]);

  const clearAllFilters = () => {
    setOptimisticParams(new URLSearchParams());
    startTransition(() => {
      router.push(pathname, { scroll: false });
    });
    scrollToTop();
  };

  const toggleFilterExpand = (groupKey) => {
    setExpandedFilters((prev) => ({ ...prev, [groupKey]: !prev[groupKey] }));
  };

  const handleSort = (value) => {
    const p = new URLSearchParams(optimisticParams.toString());
    if (value === "manual") p.delete("sort");
    else p.set("sort", value);
    p.delete("cursor");
    setOptimisticParams(p);
    startTransition(() => {
      router.push(`${pathname}?${p.toString()}`, { scroll: false });
    });
    scrollToTop();
    // Fire promoClick datalayer for sort-by
    const sortLabel = SORT_OPTIONS.find((o) => o.value === value)?.label || value;
    pushPromoClick({
      creative_name: "Plp Sort-by",
      location_id: pathname,
      promo_id: value,
      promo_name: sortLabel,
    });
  };

  const activeSort = searchParams.get("sort") || "manual";

  // Extract selected color from filters to pass to ProductCard
  const selectedColor = useMemo(() => {
    // 1. Check direct Shopify filter key
    const filterColor = searchParams.get("filter.v.option.metal_color");
    if (filterColor) return filterColor;

    // 2. Check for any key containing 'color'
    let foundColor = "";
    searchParams.forEach((value, key) => {
      if (key.toLowerCase().includes("color")) {
        foundColor = value;
      }
    });
    return foundColor;
  }, [searchParams]);

  const gridItems = useMemo(() => {
    const items = [];
    let renderedCount = 0;
    let bannerCount = 0;
    let wideBeside = 0;           // products placed beside wide (2x2) banners so far
    let cellCount = 0;           // grid cells occupied so far (a col-span-full block = 2)
    let rewardBannerAdded = false;
    let rewardBannerAt = -1;      // renderedCount when the claim banner was inserted
    let recentlyViewedAdded = false;
    let recentlyViewedAt = -1;    // renderedCount when the recently-viewed row was inserted
    let categoryGroupsPlaced = 0; // number of category groups placed
    products.forEach((prod, idx) => {
      if (!prod) return;
      // First banner after 6 products, the second 10 later (6, 16). Each creative shows
      // once and then stops — the row is not repeated further down the grid.
      const showScopedBanner = scopedInpageBanners.length > 0
        && bannerCount < inpageBanners.length
        // Products sitting beside an earlier wide tile (2 rows x 1 spare column on the
        // 3-up grid) don't count toward the dashboard's "after N" gap.
        && renderedCount >= (inpageBanners[bannerCount].after ?? 6) + wideBeside;
      if (showScopedBanner || (!scopedInpageBanners.length && bannerCount < inpageBanners.length && renderedCount >= 6 && (renderedCount - 6) % 10 === 0)) {
        const banner = inpageBanners[bannerCount];
        // Mobile takes its own creative, the way the top banner already does.
        // The dashboard stores both (`mobileSrc` beside `src`) because they are
        // cut for different tiles — 270×495 against the desktop 413×615 — and
        // rendering the desktop one on a phone threw away 30% of its width.
        const bannerSrc = (isMobile && banner.mobileSrc) || banner.src;
        const bannerPosition = bannerCount + 1;
        items.push(
          <div key={`inpage-${idx}`} className={`overflow-hidden rounded-[4px] ${banner.size === "wide" ? "lg:col-span-2 lg:row-span-2" : banner.size === "double" ? (isMobile ? "col-span-2 row-span-2" : "col-span-2") : ""}`}>
            <Link
              prefetch={false}
              className="cursor-pointer block w-full h-full"
              href={banner.href || banner.linkUrl || "#"}
              onClick={() =>
                pushPromoClick({
                  creative_name: `Plp Inpage Banner - ${banner.alt || "Promo"}`,
                  promo_id: banner.id || banner.href || "",
                  promo_name: banner.alt || "",
                  promo_position: `Position ${bannerPosition}`,
                  location_id: pathname,
                })
              }
            >
              {/* Contained, not covered. This cell's height is set by the
                  product cards beside it, and the Try At Home / video call row
                  made those ~50px taller than either creative was cut for — so
                  filling the cell scales the banner up and crops its width,
                  which is precisely where the "20% OFF" and "50% OFF" boxes
                  sit (within a few pixels of the creative's own edges). Any
                  crop at all clips them, so there is none: the banner keeps its
                  own proportions and is pinned to the top of the cell, where
                  its top edge lines up with the card image next to it. */}
              <Image
                loader={shopifyLoader}
                src={bannerSrc}
                alt={banner.alt}
                width={800}
                height={400}
                sizes="(max-width: 1023px) 50vw, 33vw"
                className={`w-full h-full rounded-[4px] ${banner.size === "wide" || banner.size === "double" ? "object-cover" : "object-contain object-top"}`}
              />
            </Link>
          </div>
        );
        cellCount += banner.size === "double" ? (isMobile ? 4 : 2) : 1;
        if (banner.size === "wide" && !isMobile) wideBeside += 2;
        bannerCount++;
      }

      // Profile-completion reward banner — mobile only, full-width, once, after ~6 products.
      // Only insert on a full mobile row (even cell count) so the row above always
      // has 2 products, never a lone one (image banners can make the count odd).
      if (isMobile && !rewardBannerAdded && renderedCount >= 6 && cellCount % 2 === 0 && !isProfileComplete) {
        rewardBannerAdded = true;
        rewardBannerAt = renderedCount;
        items.push(
          <div key={`reward-banner-${idx}`} className="col-span-full">
            <Link
              prefetch={false}
              href="/admin/rewards"
              onClick={(e) => {
                if (!user?.id) {
                  e.preventDefault();
                  dispatch(openAuthModal());
                }
                pushPromoClick({
                  creative_name: "Plp Mobile - Reward Banner",
                  location_id: pathname,
                  promo_id: "rewards",
                  promo_name: "Free 500 coins on completing your profile",
                });
              }}
              className="flex items-center justify-between gap-3 w-full bg-[#5A413F] rounded-[10px] px-4 py-3.5 lg:px-5 lg:py-4 cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <Image loader={shopifyLoader}
                  src="https://cdn.shopify.com/s/files/1/0739/8516/3482/files/image_3494.png?v=1784099419"
                  alt="Reward coin"
                  width={28}
                  height={28}
                  className="shrink-0 w-6 h-6 lg:w-7 lg:h-7 object-contain"
                />
                <span className="text-white font-figtree text-xs lg:text-base font-normal">
                  Free 500 coins on completing your profile
                </span>
              </div>
              <span className="flex items-center gap-1 text-white font-figtree text-xs lg:text-base underline underline-offset-2 whitespace-nowrap">
                Claim Now
                <ChevronRight size={16} />
              </span>
            </Link>
          </div>
        );
        cellCount += 2;
      }

      // Recently Viewed — mobile only, full-width, once, ~6 products AFTER the claim
      // banner, on a full mobile row. Only shown if the shopper has recent products.
      const recentlyViewedThreshold = isProfileComplete ? 6 : (rewardBannerAdded ? rewardBannerAt + 6 : Infinity);

      if (
        isMobile &&
        !recentlyViewedAdded &&
        recentlyViewedProducts.length > 0 &&
        renderedCount >= recentlyViewedThreshold &&
        cellCount % 2 === 0
      ) {
        recentlyViewedAdded = true;
        recentlyViewedAt = renderedCount;
        items.push(
          <div key={`recently-viewed-${idx}`} className="col-span-full">
            <RecentlyViewedRow products={recentlyViewedProducts} />
          </div>
        );
        cellCount += 2;
      }

      // Shop-by-… category carousels — mobile only, full-width, ONE PER menu
      // group (Shop By Style, Shop By Shape, Gifts, Shop For, …), distributed
      // every 8 products AFTER the recently-viewed row (or after the reward
      // banner / a baseline when there's nothing recent). Only categories whose
      // menu actually has such groups show any.
      const categoryBaselineAt = recentlyViewedAdded
        ? recentlyViewedAt
        : rewardBannerAdded
          ? rewardBannerAt
          : 6;
      if (
        isMobile &&
        categoryGroups.length > categoryGroupsPlaced &&
        (recentlyViewedAdded || recentlyViewedProducts.length === 0) &&
        renderedCount >= categoryBaselineAt + 8 * (categoryGroupsPlaced + 1) &&
        cellCount % 2 === 0
      ) {
        const grp = categoryGroups[categoryGroupsPlaced];
        categoryGroupsPlaced += 1;
        items.push(
          <div key={`category-carousel-${grp.key}-${idx}`} className="col-span-full">
            <CategoryCarousel heading={grp.heading} tiles={grp.tiles} />
          </div>
        );
        cellCount += 2;
      }

      items.push(
        <div key={prod.id || `idx-${idx}`}>
          <ProductCard
            product={selectedColor ? { ...prod, selectedColor } : prod}
            collectionHandle={handle}
            index={idx + 1}
            disableLivePricing={false}
          />
        </div>
      );
      cellCount += 1;
      renderedCount++;
    });
    if (isFetchingNextPage) {
      items.push(<ProductCardSkeleton key="next-1" />, <ProductCardSkeleton key="next-2" />, <ProductCardSkeleton key="next-3" />);
    }
    return items;
  }, [
    products,
    isMobile,
    isProfileComplete,
    user?.id,
    categoryGroups,
    recentlyViewedProducts,
    pagination.hasNextPage,
    isFetchingNextPage,
    handle,
    selectedColor,
    dispatch,
    plpBanners.inpageBanners
  ]);

  const displayTitle = isMobile
    ? (handle === "all" ? "All Products" : handle.split("-").map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(" "))
    : (collection.title || (handle === "all" ? "All Products" : handle.replace(/-/g, " ")));

  const countDisplay = useMemo(() => {
    const loaded = products.length;
    let total = loaded;

    if (totalCount > 0) {
      total = totalCount;
    } else {
      let maxSelectedCount = 0;
      Array.from(searchParams.entries()).forEach(([key, value]) => {
        const values = value.split(',');
        Object.values(availableFilters).forEach(options => {
          if (!Array.isArray(options)) return;
          options.forEach(opt => {
            if (values.includes(String(opt.value)) && opt.count > maxSelectedCount) {
              maxSelectedCount = opt.count;
            }
          });
        });
      });
      if (maxSelectedCount > 0) {
        total = maxSelectedCount;
      } else if (pagination.hasNextPage) {
        total = `${loaded}+`;
      }
    }
    return `${loaded}/${total} Products`;
  }, [products.length, totalCount, pagination.hasNextPage, searchParams, availableFilters]);

  // Desktop count shown as a simple total, matching the design ("232 items")
  const itemCountDisplay = useMemo(() => {
    if (totalCount > 0) return `${totalCount} ${totalCount === 1 ? "item" : "items"}`;

    let maxSelectedCount = 0;
    Array.from(searchParams.entries()).forEach(([key, value]) => {
      const values = value.split(',');
      Object.values(availableFilters).forEach(options => {
        if (!Array.isArray(options)) return;
        options.forEach(opt => {
          if (values.includes(String(opt.value)) && opt.count > maxSelectedCount) {
            maxSelectedCount = opt.count;
          }
        });
      });
    });

    if (maxSelectedCount > 0) return `${maxSelectedCount} ${maxSelectedCount === 1 ? "item" : "items"}`;
    if (pagination.hasNextPage) return `${products.length}+ items`;
    return `${products.length} ${products.length === 1 ? "item" : "items"}`;
  }, [totalCount, products.length, pagination.hasNextPage, searchParams, availableFilters]);

  // Rakhi gets a fully custom landing page (no filters/grid) — see the design draft.
  if (handle === "rakhi") {
    return <RakhiLandingPage products={products} loading={productsLoading} />;
  }

  return (
    <div className="min-h-screen bg-white">
      {/* Hero Section — top banner is dashboard-managed (see plpBanners above) */}
      {topBannerOverride?.layout === "fullwidth" ? (
        <div className="w-full bg-white">
          {/* Mobile Breadcrumbs */}
          <div className="block lg:hidden">
            <div className="container-main mx-auto pt-2 px-4 py-3">
              <Breadcrumb>
                <BreadcrumbList className="text-[0.625rem] font-bold uppercase tracking-[0.15em] text-gray-400">
                  <BreadcrumbItem><BreadcrumbLink href="/" className="hover:text-[#5a413f] transition-colors">Home</BreadcrumbLink></BreadcrumbItem>
                  <BreadcrumbSeparator className="scale-75" />
                  <BreadcrumbItem><BreadcrumbLink href="/collections/jewelry" className="hover:text-[#5a413f] transition-colors">Collections</BreadcrumbLink></BreadcrumbItem>
                  <BreadcrumbSeparator className="scale-75" />
                  <BreadcrumbItem className="truncate line-clamp-1 whitespace-nowrap"><BreadcrumbPage className="text-[#5a413f]">{displayTitle}</BreadcrumbPage></BreadcrumbItem>
                </BreadcrumbList>
              </Breadcrumb>
            </div>
          </div>

          <div className="relative w-full">
            {/* The campaign art is the visible heading here; this gives the
                page the same text h1 the strip layout has. */}
            <h1 className="sr-only">{collection.title || displayTitle}</h1>
            {/* One <picture>: the desktop file at lg and up, the mobile file
                below it. Only the matching source downloads (see
                PlpHeroPicture); the previous two priority <Image>s fetched both
                files on every device. */}
            <PlpHeroPicture
              desktop={{ src: topBannerOverride.desktopImage, width: 1920, height: 800 }}
              mobile={{ src: topBannerOverride.mobileImage, width: 768, height: 960 }}
              alt={topBannerOverride.alt || displayTitle}
              className="w-full h-auto object-cover object-center"
              draggable={false}
              preload
            />
          </div>
        </div>
      ) : isDashboardStore ? (
        <DashboardStoreHeader
          store={searchParams.get("also") ? { ...dashboardStore, alsoStores } : { ...dashboardStore, alsoStores: [] }}
          within={searchParams.get("in") || ""}
        />
      ) : storeHandles.includes(handle) ? (
        <StoreCollectionBanner collectionHandle={handle} storePages={storePages} />
      ) : (() => {
        const stripAlt = topBannerOverride?.alt || effectiveTopDefault.alt || displayTitle;
        const stripDesktop = topBannerOverride?.desktopImage || effectiveTopDefault.desktopImage;
        const stripMobile = topBannerOverride?.mobileImage || effectiveTopDefault.mobileImage;

        return isMobile ? (
          <div className="w-full">
            <div className="container-main mx-auto pt-2 px-4 py-3">
              <Breadcrumb>
                <BreadcrumbList className="text-[0.625rem] font-bold uppercase tracking-[0.15em] text-gray-400">
                  <BreadcrumbItem><BreadcrumbLink href="/" className="hover:text-[#5a413f] transition-colors">Home</BreadcrumbLink></BreadcrumbItem>
                  <BreadcrumbSeparator className="scale-75" />
                  <BreadcrumbItem><BreadcrumbLink href="/collections/jewelry" className="hover:text-[#5a413f] transition-colors">Collections</BreadcrumbLink></BreadcrumbItem>
                  <BreadcrumbSeparator className="scale-75" />
                  <BreadcrumbItem className="truncate line-clamp-1 whitespace-nowrap"><BreadcrumbPage className="text-[#5a413f]">{displayTitle}</BreadcrumbPage></BreadcrumbItem>
                </BreadcrumbList>
              </Breadcrumb>
            </div>
            <div className="w-full relative">
              <Image
                loader={shopifyLoader}
                src={stripMobile}
                alt={stripAlt}
                width={768}
                height={480}
                className="w-full h-auto object-contain"
                priority
              />
            </div>
          </div>
        ) : (
          <div className="bg-[#FFF5F1] overflow-hidden">
            <div className="container-main flex flex-col md:flex-row items-center">
              <div className="flex-1">
                <h1 className="text-4xl font-abhaya font-extrabold leading-[1.3] tracking-normal align-middle mb-[10px] capitalize">{displayTitle}</h1>
                <div className="flex flex-wrap gap-6 text-xs md:text-sm font-medium">
                  <div className="flex items-center gap-2"><Image loader={shopifyLoader} src="https://cdn.shopify.com/s/files/1/0739/8516/3482/files/Group_f573cba5-716e-47c9-baeb-8303cf3ba2e8.png" alt="Shipping" width={20} height={20} className="md:w-6" /><span>Free & secure shipping</span></div>
                  <div className="flex items-center gap-2"><Image loader={shopifyLoader} src="https://cdn.shopify.com/s/files/1/0739/8516/3482/files/streamline_star-badge_1.png" alt="Certified" width={20} height={20} className="md:w-6" /><span>100% value guarantee</span></div>
                  <div className="flex items-center gap-2"><Image loader={shopifyLoader} src="https://cdn.shopify.com/s/files/1/0739/8516/3482/files/hugeicons_delivery-return-01.png" alt="Return" width={20} height={20} className="md:w-6" /><span>15-day Money Back Guarantee</span></div>
                </div>
              </div>
              <div className="flex-1 w-full h-auto">
                <Image
                  loader={shopifyLoader}
                  src={stripDesktop}
                  alt={stripAlt}
                  width={640}
                  height={223}
                  className="w-full h-auto object-contain"
                />
              </div>
            </div>
          </div>
        );
      })()}

      {handle === "eterna" && <EternaBandsSection />}
      {handle === "jewellery-on-emi" && (
        <JewelleryEmiStrip 
          onShopClick={scrollToProductsTop} 
          descriptionHtml={collection?.descriptionHtml} 
          emiSettings={emiSettings}
        />
      )}

      <div ref={productsTopRef} id="products" className={`scroll-mt-20 ${isMobile ? "" : "flex xl:gap-12 lg:gap-6 py-6 container-main mx-auto"}`}>
        {/* ================= FILTERS SIDEBAR ================= */}
        <div className="hidden lg:block xl:w-78 lg:w-60 shrink-0">
          <div className="sticky top-19 self-start h-fit">
            <ScrollArea className="w-full h-[calc(100dvh-5rem)]">
              {filtersLoading && Object.keys(displayFilters).length === 0 ? <FilterSidebarSkeleton /> : (
                <div className={`space-y-3 pr-4 ${filtersLoading ? "opacity-50 pointer-events-none" : ""}`}>
                  <div className="flex justify-between items-center border-b border-[#CECACA] pb-3"><h3 className="font-figtree font-bold text-black text-xl leading-none tracking-normal">Filters</h3><button onClick={clearAllFilters} className="font-figtree text-xs font-semibold uppercase tracking-wide text-[#696969] hover:text-black transition-colors">Clear All</button></div>
                  {Object.entries(displayFilters).map(([groupKey, options]) => {
                    const isExpanded = expandedFilters[groupKey] ?? false;
                    if (groupKey === "Price") {
                      return (
                        <div key={groupKey} className="border-b mb-0 border-gray-200">
                          <button onClick={() => toggleFilterExpand(groupKey)} className="w-full flex items-center justify-between py-5 hover:opacity-70 transition-opacity"><h4 className="font-figtree font-semibold text-base leading-none tracking-normal capitalize">{groupKey}</h4><FilterChevron className={`transition-transform duration-300 ${isExpanded ? "rotate-0" : "rotate-180"}`} /></button>
                          {isExpanded && (
                            <div className="space-y-5 my-4 pb-5 px-2">
                              <Slider
                                min={absolutePrice.min || 0}
                                max={absolutePrice.max || 500000}
                                step={100}
                                value={[
                                  localPriceRange.min !== "" ? Number(localPriceRange.min) : (absolutePrice.min || 0),
                                  localPriceRange.max !== "" ? Number(localPriceRange.max) : (absolutePrice.max || 500000)
                                ]}
                                onValueChange={handlePriceDrag}
                                onValueCommit={handlePriceCommit}
                              />
                              <div className="text-sm font-semibold text-gray-900 text-center">
                                ₹{new Intl.NumberFormat("en-IN").format(localPriceRange.min !== "" ? Number(localPriceRange.min) : (absolutePrice.min || 0))} - ₹{new Intl.NumberFormat("en-IN").format(localPriceRange.max !== "" ? Number(localPriceRange.max) : (absolutePrice.max || 500000))}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    }
                    return (
                      <div key={groupKey} className="border-b mb-0 border-gray-200">
                        <button onClick={() => toggleFilterExpand(groupKey)} className="w-full flex items-center justify-between py-5 hover:opacity-70 transition-opacity"><h4 className="font-figtree font-semibold text-base leading-none tracking-normal capitalize">{groupKey}</h4><FilterChevron className={`transition-transform duration-300 ${isExpanded ? "rotate-0" : "rotate-180"}`} /></button>
                        {isExpanded && (
                          <div className="space-y-4 mt-2 mb-4 pb-5">
                            {Array.isArray(options) && options.map((opt) => {
                              const isChecked = optimisticParams.getAll(opt.urlKey || groupKey).includes(String(opt.value));
                              return (
                                <div key={opt.label} className="flex items-center gap-3 cursor-pointer group" onMouseEnter={() => prefetchFilter(opt.urlKey || groupKey, opt.value)} onPointerDown={() => prefetchFilter(opt.urlKey || groupKey, opt.value)} onClick={() => toggleFilter(opt.urlKey || groupKey, opt.value, groupKey, opt.label)}>
                                  <span className={`flex items-center justify-center h-5 w-5 shrink-0 rounded-[4px] border transition-colors ${isChecked ? "bg-primary border-primary" : "border-gray-300 bg-white group-hover:border-gray-400"}`}>
                                    {isChecked && <Check size={13} strokeWidth={3} className="text-white" />}
                                  </span>
                                  <span className={`font-figtree text-base leading-[1.4] ${isChecked ? "text-black font-medium" : "text-[#696969] font-normal"}`}>
                                    {opt.label} ({opt.count})
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </ScrollArea>
          </div>
        </div>

        {/* ================= PRODUCTS SECTION ================= */}
        <div className="flex-1">
          {handle === "jewellery-on-emi" && emiSettings?.productsIntro?.enabled !== false && (
            <div className="mb-4 px-4 lg:px-0">
              <h2 className="font-abhaya text-2xl lg:text-3xl font-extrabold text-[#2B1F1E]">
                {emiSettings?.productsIntro?.title ?? "Diamond jewelry from ₹50,000"}
              </h2>
              <p className="text-xs sm:text-sm text-[#6D625E] font-medium font-figtree mt-1">
                {emiSettings?.productsIntro?.subtitle ?? "EMI is available where eligible and applies to the diamond component of each piece."}
              </p>
            </div>
          )}
          <div className={`flex items-center justify-between sticky top-0 z-20 ${isMobile ? "gap-3 p-4 bg-white/95 backdrop-blur-sm border-b border-[#F0E7E2]" : "gap-4 py-4 bg-white"}`}>
            <div className={isMobile ? "flex items-center gap-2.5" : "flex gap-3 items-center"}>
              {isMobile ? (
                <>
                  <h2 className="font-abhaya text-[1.5rem] font-extrabold text-[#2B1F1E] capitalize leading-none tracking-[-0.01em]">{displayTitle}</h2>
                  <span className="inline-flex items-center rounded-full bg-[#F4E9E3] px-2.5 py-1 text-[0.625rem] font-bold uppercase tracking-[0.08em] text-[#5a413f] whitespace-nowrap">{countDisplay}</span>
                </>
              ) : (<span className="font-figtree text-sm text-[#696969]">{itemCountDisplay}</span>)}
              {showStorePickup && !isMobile && (
                <button
                  type="button"
                  onClick={openStorePickup}
                  className="ml-2 inline-flex shrink-0 whitespace-nowrap items-center gap-2 rounded-xl border border-[#D9CFCA] bg-white px-4 py-2 font-figtree text-sm font-semibold text-[#2B1F1E] hover:bg-[#FAF6F3] transition-colors cursor-pointer"
                >
                  <StoreIcon size={18} /> {isDashboardStore ? "Change Store" : "Store Pickup"}
                </button>
              )}
              {showStorePickup && showPickupToday && !isMobile && !isDashboardStore && (
                <PickupTodayToggle
                  storeName={pickupTodayName}
                  moreStores={Math.max(availabilityStores.length - 1, 0)}
                  checked={availabilityStores.length > 0}
                  onToggle={onPickupTodayToggle}
                  onChangeStore={openStorePickup}
                />
              )}
            </div>
            {showStorePickup && isMobile && (
              <button
                type="button"
                onClick={openStorePickup}
                className="shrink-0 inline-flex items-center gap-1.5 rounded-full border border-[#D9CFCA] bg-white px-3 py-1.5 font-figtree text-xs font-semibold text-[#2B1F1E] cursor-pointer"
              >
                <StoreIcon size={15} /> {isDashboardStore ? "Change Store" : "Store Pickup"}
              </button>
            )}
            {!isMobile && (
              <div className="flex items-center gap-2">
                <span className="font-figtree text-sm text-[#696969] whitespace-nowrap">Sort by:</span>
                <div className="relative flex items-center">
                  <select value={activeSort} onChange={(e) => handleSort(e.target.value)} className="font-figtree appearance-none bg-transparent border-none pr-6 pl-1 text-sm font-semibold text-black cursor-pointer focus:outline-none capitalize">
                    {SORT_OPTIONS.map((opt) => (<option key={opt.value} value={opt.value}>{opt.label}</option>))}
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-0 size-4 text-black" />
                </div>
              </div>
            )}
          </div>

          {showStorePickup && showPickupToday && isMobile && !isDashboardStore && (
            <div className="px-4 pt-3">
              <PickupTodayToggle
                compact
                storeName={pickupTodayName}
                  moreStores={Math.max(availabilityStores.length - 1, 0)}
                checked={availabilityStores.length > 0}
                onToggle={onPickupTodayToggle}
                onChangeStore={openStorePickup}
              />
            </div>
          )}

          {!isMobile && activeFilterCount > 0 && (
            <div className="flex flex-wrap items-center gap-2.5 mb-4">
              {Object.entries(displayFilters).map(([groupKey, options]) => (
                <Fragment key={groupKey}>
                  {groupKey === "Price" ? (
                    (searchParams.get("filter.v.price.gte") || searchParams.get("filter.v.price.lte")) && (
                      <Badge variant="secondary" className="bg-[#F4E9E3] text-black hover:bg-[#EADBD3] border border-[#5a413f] pl-3.5 pr-3 py-1.5 rounded-full flex items-center gap-2 cursor-pointer font-normal" onClick={resetPriceFilter}>
                        <span className="font-figtree text-sm font-normal leading-[1.2]">Price: {searchParams.get("filter.v.price.gte") ? `₹${searchParams.get("filter.v.price.gte")}` : "0"} - {searchParams.get("filter.v.price.lte") ? `₹${searchParams.get("filter.v.price.lte")}` : "Max"}</span>
                        <XIcon className="size-3.5 text-[#696969]" />
                      </Badge>
                    )
                  ) : (
                    Array.isArray(options) && options.filter(opt => searchParams.getAll(opt.urlKey || groupKey).includes(String(opt.value))).map((opt) => (
                      <Badge key={`${groupKey}-${opt.label}`} variant="secondary" className="bg-[#F4E9E3] text-black hover:bg-[#EADBD3] border border-[#5a413f] pl-3.5 pr-3 py-1.5 rounded-full flex items-center gap-2 cursor-pointer font-normal" onClick={() => toggleFilter(opt.urlKey || groupKey, opt.value, groupKey, opt.label)}>
                        <span className="font-figtree text-sm font-normal leading-[1.2]">{opt.label.split(" (")[0]}</span>
                        <XIcon className="size-3.5 text-[#696969]" />
                      </Badge>
                    ))
                  )}
                </Fragment>
              ))}
              <button onClick={clearAllFilters} className="font-figtree text-sm text-black underline underline-offset-2 hover:text-[#5a413f] ml-1 whitespace-nowrap">Remove All</button>
            </div>
          )}

          <div className={`grid mt-4 transition-opacity duration-300 plp-product-grid ${productsLoading ? "opacity-50 pointer-events-none" : ""} ${isMobile ? "grid-cols-2 gap-4 px-2" : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 lg:grid-flow-dense gap-6"}`}>
            {productsLoading && products.length === 0 ? Array.from({ length: 6 }).map((_, i) => <ProductCardSkeleton key={i} />) : gridItems}
          </div>
          {isStaticShell && (
            // The static shell always shows the unfiltered grid. On a link that
            // asks for another view (filters, sort, cursor) hide it until the
            // live page replaces the shell with the right products.
            <script
              dangerouslySetInnerHTML={{ __html: SHELL_GRID_GUARD }}
            />
          )}
          <div ref={loadMoreRef} className="w-full flex justify-center items-center py-10">
            {!pagination.hasNextPage && totalCount > 0 && <p className="text-gray-400 text-xs font-bold uppercase tracking-widest">You've reached the end</p>}
          </div>
        </div>
      </div>

      {/* SEO & FAQ Content */}
      {(() => {
        const faqSection = collection?.metafields?.["custom.seo_content_data"];
        const isFaqSectionValid = faqSection && !faqSection.includes("gid://shopify/Metaobject");

        let questions = [];
        let answers = [];
        try {
          const rawQ = collection?.metafields?.["custom.faqquestion"];
          const rawA = collection?.metafields?.["custom.faqanswers"];

          if (Array.isArray(rawQ)) {
            questions = rawQ;
          } else if (rawQ?.startsWith("[")) {
            questions = JSON.parse(rawQ);
          } else {
            questions = (rawQ || "").split("•").filter(Boolean);
          }

          if (Array.isArray(rawA)) {
            answers = rawA;
          } else if (rawA?.startsWith("[")) {
            answers = JSON.parse(rawA);
          } else {
            answers = (rawA || "").split("•").filter(Boolean);
          }
        } catch (e) {
          console.error("Error parsing FAQ:", e);
        }

        const hasFaq = questions.length > 0 || isFaqSectionValid;
        const hasBestsellers = (collection?.bestsellerProducts && collection.bestsellerProducts.length > 0) || collection?.metafields?.["custom.bestsellers_html"];
        const seoContent = collection?.metafields?.["custom.seocontent"];
        const hasSeo = seoContent && !seoContent.toString().startsWith("gid://shopify/Page/") && !seoContent.toString().startsWith("gid://shopify/OnlineStorePage/");

        // if (!hasFaq && !hasBestsellers && !hasSeo) return null;

        return (
          <div className="seo-content container-main py-10 md:py-16 border-t border-gray-100 max-w-full min-w-0">
            <div className="w-full max-w-full min-w-0 px-2 lg:px-6">
              <div className="flex flex-col lg:flex-row gap-12 lg:gap-20">
                {/* Bestseller Products (SEO Links) */}
                {hasBestsellers && (
                  <div className={`${hasFaq ? "lg:w-1/2" : "w-full"} order-1`}>
                    <div className="plp-seo-links-section">
                      <h2 className="text-lg lg:text-xl font-semibold mb-5 text-left text-gray-900 uppercase tracking-wider">
                        Bestsellers
                      </h2>
                      {collection?.metafields?.["custom.bestsellers_html"] ? (
                        <div className="prose prose-sm max-w-none border border-gray-200 rounded-xl p-6 bg-white overflow-x-auto shadow-sm" dangerouslySetInnerHTML={{ __html: collection.metafields["custom.bestsellers_html"] }} />
                      ) : (
                        <div className="border border-gray-200 rounded-xl overflow-hidden shadow-sm bg-white">
                          {!hasFaq && (
                            <div className="grid lg:grid-cols-2 bg-gray-50 border-b border-gray-200 divide-x divide-gray-200 hidden lg:grid">
                              <div className="grid grid-cols-[auto_1fr_auto] px-6 py-4 gap-4">
                                <div className="w-12 h-6" />
                                <h3 className="text-[0.625rem] font-bold uppercase tracking-widest text-zinc-400">PRODUCT NAME</h3>
                                <h3 className="text-[0.625rem] font-bold uppercase tracking-widest text-zinc-400 text-right">PRICE</h3>
                              </div>
                              <div className="grid grid-cols-[auto_1fr_auto] px-6 py-4 gap-4">
                                <div className="w-12 h-6" />
                                <h3 className="text-[0.625rem] font-bold uppercase tracking-widest text-zinc-400">PRODUCT NAME</h3>
                                <h3 className="text-[0.625rem] font-bold uppercase tracking-widest text-zinc-400 text-right">PRICE</h3>
                              </div>
                            </div>
                          )}
                          {hasFaq && (
                            <div className="grid grid-cols-[auto_1fr_auto] bg-gray-50 border-b border-gray-200 px-6 py-4 gap-4 justify-content: center;">
                              <div className="w-12 h-6" />
                              <h3 className="text-sm font-black uppercase tracking-[0.2em] text-black-400">PRODUCT NAME</h3>
                              <h3 className="text-sm font-black uppercase tracking-[0.2em] text-black-400 text-right">PRICE</h3>
                            </div>
                          )}
                          <div className={`divide-y divide-gray-100 ${!hasFaq ? "lg:grid lg:grid-cols-2 lg:divide-y-0" : ""}`}>
                            {(collection.bestsellerProducts || []).slice(0, 10).map((item, idx) => (
                              <div key={idx} className={`grid grid-cols-[auto_1fr_auto] px-6 py-4 hover:bg-gray-50/50 transition-colors items-center gap-4 ${!hasFaq ? "lg:border-t lg:border-gray-100 first:border-t-0 [&:nth-child(2)]:lg:border-t-0 lg:border-l lg:first:border-l-0 lg:[&:nth-child(odd)]:border-l-0" : ""}`}>
                                <div className="w-12 h-12 bg-gray-50 rounded-lg overflow-hidden relative shrink-0 border border-gray-100">
                                  {item.image ? (
                                    <Image src={item.image} alt={item.title} fill className="object-cover" unoptimized />
                                  ) : (
                                    <div className="w-full h-full flex items-center justify-center text-zinc-200">
                                      <ShoppingBag size={20} />
                                    </div>
                                  )}
                                </div>
                                <Link prefetch={false} href={`/products/${item.handle}`} className="text-sm  text-gray-900 hover:text-primary transition-colors truncate pr-4">
                                  {item.title}
                                </Link>
                                <span className="text-sm  text-black-800 text-right">
                                  ₹{new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(item.price)}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                      <p className="text-[0.625rem] font-bold text-gray-400 uppercase tracking-widest mt-4">
                        Last Updated: {new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'long', year: 'numeric' })}
                      </p>
                    </div>
                  </div>
                )}

                {/* FAQ Section */}
                {hasFaq && (
                  <div className={`${hasBestsellers ? "lg:w-1/2" : "w-full"} order-2 mb-16`}>
                    <h2 className="
                    text-lg lg:text-xl font-semibold mb-5 text-left text-gray-900 uppercase tracking-wider
                    ">
                      FAQ
                    </h2>
                    <div className="w-full">
                      {questions.length > 0 ? (
                        <Accordion type="single" collapsible className="w-full">
                          {questions.map((q, idx) => (
                            <AccordionItem key={idx} value={`item-${idx}`} className="border-b border-gray-200">
                              <AccordionTrigger className="text-base lg:text-lg font-medium text-gray-900 hover:no-underline py-4">
                                {q.trim()}
                              </AccordionTrigger>
                              {answers[idx] && (
                                // forceMount: closed answers stay in the server HTML for crawlers.
                                <AccordionContent forceMount className="text-gray-600 leading-relaxed pb-6">
                                  {answers[idx].trim()}
                                </AccordionContent>
                              )}
                            </AccordionItem>
                          ))}
                        </Accordion>
                      ) : isFaqSectionValid ? (
                        <div className="bg-gray-50 p-6 rounded-xl border border-gray-200">
                          <div className="text-gray-600 text-sm leading-relaxed">
                            {faqSection}
                          </div>
                        </div>
                      ) : null}
                    </div>
                  </div>
                )}
              </div>

              {/* SEO Section */}
              {collection?.descriptionHtml && (
                <div className={`mt-8 border-t pt-10 max-w-full min-w-0 overflow-hidden ${handle === "jewellery-on-emi" ? "jewellery-emi-content border-[#EADFD8]" : "border-gray-100"}`}>
                  <div
                    className={`
        w-full
        max-w-full
        min-w-0
        overflow-hidden

        [&_h1]:text-2xl
        [&_h1]:font-bold
        [&_h1]:text-gray-900
        [&_h1]:mt-12
        [&_h1]:mb-4
        [&_h1]:uppercase
        [&_h1]:tracking-wide
        [&_h1]:border-b
        [&_h1]:border-gray-100
        [&_h1]:pb-3

        [&_h2]:text-xl
        [&_h2]:font-semibold
        [&_h2]:text-gray-900
        [&_h2]:mt-10
        [&_h2]:mb-3
        [&_h2]:uppercase
        [&_h2]:tracking-wide

        [&_h3]:text-base
        [&_h3]:font-semibold
        [&_h3]:text-gray-800
        [&_h3]:mt-6
        [&_h3]:mb-2
        [&_h3]:tracking-wide

        [&_h4]:text-sm
        [&_h4]:font-semibold
        [&_h4]:text-gray-800
        [&_h4]:mt-5
        [&_h4]:mb-2
        [&_h4]:uppercase
        [&_h4]:tracking-wider

        [&_h5]:text-xs
        [&_h5]:font-bold
        [&_h5]:text-gray-700
        [&_h5]:mt-4
        [&_h5]:mb-1
        [&_h5]:uppercase
        [&_h5]:tracking-widest

        [&_h6]:text-xs
        [&_h6]:font-bold
        [&_h6]:text-gray-400
        [&_h6]:mt-4
        [&_h6]:mb-1
        [&_h6]:uppercase
        [&_h6]:tracking-widest

        [&_h1:first-child]:mt-0
        [&_h2:first-child]:mt-0
        [&_h3:first-child]:mt-0

        [&_p]:text-sm
        [&_p]:text-gray-500
        [&_p]:leading-relaxed
        [&_p]:mb-3

        [&_ul]:my-3
        [&_ul]:space-y-1.5
        [&_ul]:pl-5
        [&_ul]:list-disc

        [&_ol]:my-3
        [&_ol]:pl-5
        [&_ol]:space-y-1.5
        [&_ol]:list-decimal

        [&_li]:text-sm
        [&_li]:text-gray-500
        [&_li]:pl-1

        [&_ul>li]:marker:text-[#5a413f]
        [&_ol>li]:marker:text-[#5a413f]

        [&_strong]:text-gray-800
        [&_strong]:font-semibold
        [&_em]:text-gray-600
        [&_em]:italic

        [&_a]:text-[#5a413f]
        [&_a]:underline
        [&_a]:underline-offset-2
        [&_a:hover]:text-black
        [&_a]:transition-colors
        [&_a]:duration-150

        [&_blockquote]:border-l-2
        [&_blockquote]:border-[#5a413f]
        [&_blockquote]:pl-4
        [&_blockquote]:my-6
        [&_blockquote]:italic
        [&_blockquote]:text-gray-500
        [&_blockquote]:text-sm

        [&_hr]:my-8
        [&_.tw]:block
        [&_.tw]:w-full
        [&_.tw]:max-w-full
        [&_.tw]:overflow-x-auto
        [&_.tw]:my-6
        [&_.tw]:rounded-lg
        [&_.tw]:border
        [&_.tw]:border-gray-200
        [&_.tw]:bg-white
        [&_.tw]:shadow-sm

        [&_.table-scroll-wrapper]:block
        [&_.table-scroll-wrapper]:w-full
        [&_.table-scroll-wrapper]:max-w-full
        [&_.table-scroll-wrapper]:overflow-x-auto
        [&_.table-scroll-wrapper]:my-6
        [&_.table-scroll-wrapper]:rounded-lg
        [&_.table-scroll-wrapper]:border
        [&_.table-scroll-wrapper]:border-gray-200
        [&_.table-scroll-wrapper]:bg-white
        [&_.table-scroll-wrapper]:shadow-sm

        [&_table]:block
        [&_table]:w-full
        [&_table]:max-w-full
        [&_table]:overflow-x-auto
        [&_table]:my-6
        [&_table]:text-sm
        [&_table]:border-collapse
        [&_table]:rounded-lg
        [&_table]:shadow-sm
        [&_table]:border
        [&_table]:border-gray-200

        [&_.tw_table]:!table
        [&_.tw_table]:!w-full
        [&_.tw_table]:!min-w-[500px]
        [&_.tw_table]:!my-0
        [&_.tw_table]:!border-0
        [&_.tw_table]:!shadow-none

        [&_.table-scroll-wrapper_table]:!table
        [&_.table-scroll-wrapper_table]:!w-full
        [&_.table-scroll-wrapper_table]:!min-w-[500px]
        [&_.table-scroll-wrapper_table]:!my-0
        [&_.table-scroll-wrapper_table]:!border-0
        [&_.table-scroll-wrapper_table]:!shadow-none

        [&_th]:whitespace-nowrap
        [&_td]:whitespace-nowrap

        [&_thead]:bg-[#FFF5F1]
        [&_thead_th]:text-xs
        [&_thead_th]:font-bold
        [&_thead_th]:uppercase
        [&_thead_th]:tracking-wider
        [&_thead_th]:text-[#5a413f]
        [&_thead_th]:px-4
        [&_thead_th]:py-3
        [&_thead_th]:text-left
        [&_thead_th]:border-b
        [&_thead_th]:border-gray-200

        [&_tbody_tr]:border-b
        [&_tbody_tr]:border-gray-100
        [&_tbody_tr]:transition-colors
        [&_tbody_tr:hover]:bg-gray-50
        [&_tbody_tr:last-child]:border-0

        [&_tbody_td]:px-4
        [&_tbody_td]:py-3
        [&_tbody_td]:text-gray-600
        [&_tbody_td]:text-sm
        [&_tbody_td]:align-top

        [&_tfoot_td]:px-4
        [&_tfoot_td]:py-3
        [&_tfoot_td]:text-xs
        [&_tfoot_td]:text-gray-400
        [&_tfoot_td]:bg-gray-50
        [&_tfoot_td]:border-t
        [&_tfoot_td]:border-gray-200

        [&_img]:rounded-lg
        [&_img]:my-6
        [&_img]:w-full
        [&_img]:object-cover
        [&_img]:max-h-[480px]
        [&_img]:shadow-sm
        [&_img]:border
        [&_img]:border-gray-100

        [&_figure]:my-6
        [&_figure]:text-center
        [&_figcaption]:text-xs
        [&_figcaption]:text-gray-400
        [&_figcaption]:mt-2
        [&_figcaption]:italic

        [&_video]:w-full
        [&_video]:rounded-lg
        [&_video]:my-6
        [&_video]:shadow-sm
        [&_video]:max-h-[480px]
        [&_video]:object-cover
        [&_video]:border
        [&_video]:border-gray-100

        [&_iframe]:w-full
        [&_iframe]:rounded-lg
        [&_iframe]:my-6
        [&_iframe]:aspect-video
        [&_iframe]:border-0
        [&_iframe]:shadow-sm

        [&_code]:text-xs
        [&_code]:bg-gray-100
        [&_code]:text-gray-700
        [&_code]:px-1.5
        [&_code]:py-0.5
        [&_code]:rounded

        [&_pre]:bg-gray-100
        [&_pre]:rounded-lg
        [&_pre]:p-4
        [&_pre]:my-4
        [&_pre]:overflow-x-auto
        [&_pre]:text-xs
        [&_pre]:text-gray-700
      `}
                    dangerouslySetInnerHTML={{ __html: formattedDescriptionHtml }}
                  />
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {showStorePickup && (
        <StorePickupDrawer
          open={isStorePickupOpen}
          onClose={() => setIsStorePickupOpen(false)}
          collectionHandle={isDashboardStore ? searchParams.get("in") || "" : handle}
          currentStoreHandle={isDashboardStore ? handle : ""}
          currentAlsoHandles={isDashboardStore ? (searchParams.get("also") || "").split(",").filter(Boolean) : availabilityStores}
        />
      )}
      {showStorePickup && !isDashboardStore && (
        <StorePincodePopup
          open={isPincodePopupOpen}
          onClose={() => setIsPincodePopupOpen(false)}
          collectionHandle={handle}
          onResolved={onPincodeResolved}
        />
      )}

      {/* Sticky Mobile Filter Bar & Sheets */}
      {isMobile && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 w-60 z-[500] flex items-stretch rounded-full bg-[#5a413f] text-white shadow-[0_10px_30px_-8px_rgba(90,65,63,0.55)] ring-1 ring-white/10 overflow-hidden backdrop-blur-sm">
          <button onClick={() => setIsSortSheetOpen(true)} className="flex-1 flex items-center justify-center gap-2 py-3.5 text-[0.8125rem] font-figtree font-semibold tracking-[0.08em] active:bg-white/10 transition-colors">
            <ArrowUpDown size={15} strokeWidth={2} className="opacity-90" /> Sort
          </button>
          <span className="w-px my-3 bg-white/20" />
          <button onClick={() => setIsFilterSheetOpen(true)} className="flex-1 flex items-center justify-center gap-2 py-3.5 text-[0.8125rem] font-figtree font-semibold tracking-[0.08em] active:bg-white/10 transition-colors">
            <SlidersHorizontal size={15} strokeWidth={2} className="opacity-90" /> Filter
            {activeFilterCount > 0 && <span className="bg-[#FFE4D9] text-[#5a413f] text-[0.6875rem] min-w-[1.15rem] h-[1.15rem] rounded-full flex items-center justify-center px-1 font-bold leading-none">{activeFilterCount}</span>}
          </button>
        </div>
      )}

      {/* Sort Sheet */}
      <Sheet isOpen={isSortSheetOpen} onClose={() => setIsSortSheetOpen(false)} snapPoints={[0, 1]} initialSnap={1}>
        <Sheet.Container className="!rounded-t-[28px] !h-auto max-h-[68vh] bottom-0 !shadow-[0_-12px_40px_-12px_rgba(90,65,63,0.35)]">
          <Sheet.Content className="bg-white !rounded-t-[28px]">
            <div className="flex flex-col">
              <div className="pt-3 pb-1 flex justify-center"><span className="h-1 w-10 rounded-full bg-gray-200" /></div>
              <div className="flex items-center justify-between px-5 pt-2 pb-4 border-b border-[#F0E7E2]">
                <h3 className="font-abhaya text-xl font-bold text-[#5a413f] leading-none">Sort By</h3>
                <button onClick={() => setIsSortSheetOpen(false)} className="p-1.5 -mr-1.5 rounded-full active:bg-gray-100 transition-colors"><X size={19} className="text-gray-500" /></button>
              </div>
              <div className="px-3 py-2.5 space-y-0.5 overflow-y-auto pb-[calc(env(safe-area-inset-bottom)+1rem)]">
                {SORT_OPTIONS.map((opt) => {
                  const isActive = activeSort === opt.value;
                  return (
                    <button key={opt.value} onClick={() => { handleSort(opt.value); setIsSortSheetOpen(false); }} className={`w-full text-left py-3.5 px-4 rounded-xl transition-colors flex justify-between items-center font-figtree text-[0.9375rem] ${isActive ? "bg-[#FFF5F1] text-[#5a413f] font-semibold" : "text-gray-700 active:bg-gray-50 font-normal"}`}>
                      <span>{opt.label}</span>
                      {isActive && <Check size={17} strokeWidth={2.5} className="text-[#5a413f] shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>
          </Sheet.Content>
        </Sheet.Container>
        <Sheet.Backdrop onTap={() => setIsSortSheetOpen(false)} />
      </Sheet>

      {/* Filter Sheet */}
      <Sheet isOpen={isFilterSheetOpen} onClose={() => setIsFilterSheetOpen(false)} snapPoints={[0, 1]} initialSnap={1}>
        <Sheet.Container className="!rounded-t-none">
          <Sheet.Content className="bg-white">
            <div className="flex flex-col h-full">
              <div className="flex items-center justify-between px-5 py-4 border-b border-[#F0E7E2]">
                <h3 className="font-abhaya text-xl font-bold text-[#5a413f] leading-none">Filters</h3>
                <div className="flex items-center gap-3">
                  {activeFilterCount > 0 && <button onClick={clearAllFilters} className="font-figtree text-xs font-semibold text-[#5a413f] underline underline-offset-2 active:opacity-70">Clear All</button>}
                  <button onClick={() => setIsFilterSheetOpen(false)} className="p-1.5 -mr-1.5 rounded-full active:bg-gray-100 transition-colors"><X size={19} className="text-gray-500" /></button>
                </div>
              </div>
              <div className="flex-1 flex overflow-hidden">
                <div className="w-[42%] bg-[#FBF3EF] border-r border-[#F0E7E2] overflow-y-auto">
                  {Object.entries(displayFilters).map(([groupKey]) => {
                    let count = 0;
                    if (groupKey === "Price") { if (localPriceRange.min || localPriceRange.max) count = 1; }
                    else { count = displayFilters[groupKey].filter(opt => isOptionSelected(groupKey, opt)).length; }
                    const isActive = activeMobileGroup === groupKey;
                    return (
                      <button key={groupKey} onClick={() => setActiveMobileGroup(groupKey)} className={`w-full text-left pl-5 pr-9 py-4 font-figtree text-[0.8125rem] tracking-normal relative leading-snug transition-colors ${isActive ? "bg-white text-[#5a413f] font-semibold" : "text-gray-500 font-medium active:bg-white/60"}`}>
                        {isActive && <span className="absolute left-0 top-1/2 -translate-y-1/2 h-6 w-[3px] rounded-r-full bg-[#5a413f]" />}
                        {groupKey}
                        {count > 0 && <span className="absolute right-2.5 top-1/2 -translate-y-1/2 bg-[#5a413f] text-white text-[0.625rem] min-w-[1.15rem] h-[1.15rem] px-1 rounded-full flex items-center justify-center font-bold leading-none">{count}</span>}
                      </button>
                    );
                  })}
                </div>
                <div className="w-[58%] bg-white overflow-y-auto px-4 py-3">
                  {activeMobileGroup && displayFilters[activeMobileGroup] && (
                    <div className="space-y-1 pb-24">
                      {activeMobileGroup === "Price" ? (
                        <div className="space-y-6 py-5 px-1.5">
                          <Slider
                            min={absolutePrice.min || 0}
                            max={absolutePrice.max || 500000}
                            step={100}
                            value={[
                              localPriceRange.min !== "" ? Number(localPriceRange.min) : (absolutePrice.min || 0),
                              localPriceRange.max !== "" ? Number(localPriceRange.max) : (absolutePrice.max || 500000)
                            ]}
                            onValueChange={handlePriceDrag}
                            onValueCommit={handlePriceCommit}
                          />
                          <div className="rounded-xl bg-[#FBF3EF] py-3 px-4 text-center">
                            <span className="font-figtree text-[0.9375rem] font-semibold text-[#5a413f]">
                              ₹{new Intl.NumberFormat("en-IN").format(localPriceRange.min !== "" ? Number(localPriceRange.min) : (absolutePrice.min || 0))} – ₹{new Intl.NumberFormat("en-IN").format(localPriceRange.max !== "" ? Number(localPriceRange.max) : (absolutePrice.max || 500000))}
                            </span>
                          </div>
                        </div>
                      ) : (
                        displayFilters[activeMobileGroup].map((option) => {
                          const isSelected = optimisticParams.getAll(option.urlKey || activeMobileGroup).includes(String(option.value));
                          return (
                            <div key={option.label} className={`flex items-center justify-between gap-2 py-2.5 px-1 rounded-lg cursor-pointer group transition-colors ${isSelected ? "" : "active:bg-gray-50"}`} onMouseEnter={() => prefetchFilter(option.urlKey || activeMobileGroup, option.value)} onPointerDown={() => prefetchFilter(option.urlKey || activeMobileGroup, option.value)} onClick={() => toggleFilter(option.urlKey || activeMobileGroup, option.value, activeMobileGroup, option.label)}>
                              <div className="flex items-center gap-3 min-w-0">
                                {isSelected ? <div className="w-[19px] h-[19px] shrink-0 bg-[#5a413f] rounded-[5px] flex items-center justify-center"><svg width="10" height="8" viewBox="0 0 10 8" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M1 4L4 7L9 1" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg></div> : <div className="w-[19px] h-[19px] shrink-0 border border-gray-300 rounded-[5px] group-hover:border-[#5a413f] transition-colors" />}
                                <span className={`font-figtree text-sm leading-snug truncate ${isSelected ? "text-[#5a413f] font-semibold" : "text-gray-600"}`}>{option.label}</span>
                              </div>
                              <span className={`font-figtree text-xs shrink-0 ${isSelected ? "text-[#5a413f]/60" : "text-gray-400"}`}>({option.count})</span>
                            </div>
                          );
                        })
                      )}
                    </div>
                  )}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3 border-t border-[#F0E7E2] bg-white px-4 py-3.5 pb-[calc(env(safe-area-inset-bottom)+0.875rem)]">
                <button onClick={clearAllFilters} className="py-3.5 rounded-full text-xs font-figtree font-bold bg-[#FBF3EF] text-[#5a413f] uppercase tracking-[0.12em] active:bg-[#F4E9E3] transition-colors">Clear All</button>
                <button onClick={() => setIsFilterSheetOpen(false)} className="py-3.5 rounded-full text-xs font-figtree font-bold bg-[#5a413f] text-white uppercase tracking-[0.12em] shadow-[0_6px_18px_-6px_rgba(90,65,63,0.6)] active:bg-[#4a3432] transition-colors">Apply Filters</button>
              </div>
            </div>
          </Sheet.Content>
        </Sheet.Container>
        <Sheet.Backdrop onTap={() => setIsFilterSheetOpen(false)} />
      </Sheet>
    </div>
  );
}

// Runs inline in the static HTML only, right after the shell's product grid.
const SHELL_GRID_GUARD = `(function(s){try{var g=s.previousElementSibling,r=new RegExp(${JSON.stringify(TRACKING_PARAM.source)});new URLSearchParams(location.search).forEach(function(v,k){if(!r.test(k))g.style.visibility="hidden"})}catch(e){}})(document.currentScript)`;

const EMPTY_SEARCH_PARAMS = new URLSearchParams();

function CollectionPageLive(props) {
  const searchParams = useSearchParams();
  return <CollectionPageView {...props} searchParams={searchParams} />;
}

// Collection routes are prerendered (ISR). useSearchParams() cannot run during
// a prerender, so Next.js bails the nearest Suspense boundary out to client
// rendering; before this wrapper that boundary was loading.js and the cached
// HTML held only a skeleton, so crawlers saw no title, products, copy or FAQ.
//
// The fallback below is that HTML now: the full page rendered for the bare URL
// (no search params), which is exactly what the server payload describes. In
// the browser nothing changes: React never hydrates a bailed-out fallback, it
// client-renders CollectionPageLive in its place, as it did over the skeleton.
export default function CollectionPage(props) {
  // Read the route params once, before the boundary. Otherwise the fallback
  // waits on them by itself and streams as a late segment: in dev the live page
  // finishes first and removes the fallback's placeholder, and React's late
  // fill-in script throws "Cannot read properties of null (reading 'parentNode')".
  use(props.params);
  return (
    <Suspense fallback={<CollectionPageView {...props} searchParams={EMPTY_SEARCH_PARAMS} isStaticShell />}>
      <CollectionPageLive {...props} />
    </Suspense>
  );
}
