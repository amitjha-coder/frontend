"use client";
import React from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Loader2, Home, Store as StoreIcon, X, MapPin, Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import Image from "next/image";
import shopifyLoader from "@/utils/shopifyLoader";
import Link from "next/link";
import { pushPromoClick } from "@/lib/gtm";
import { useUserPincode } from "@/hooks/useUserPincode";
import { productPageUrl } from "@/lib/siteOrigin";

// ─── Cart Icon SVG ─────────────────────────────────────────────────────────────
function CartSvg() {
  return (
    <svg width={28} height={18} viewBox="0 0 23 22" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ width: "28px", height: "18px" }}>
      <path d="M1 1H3L4.07085 6M4.07085 6L5.66 13.42C5.75758 13.8749 6.01067 14.2815 6.37571 14.5699C6.74075 14.8582 7.19491 15.0103 7.66 15H17.44C17.8952 14.9993 18.3365 14.8433 18.691 14.5578C19.0456 14.2724 19.2921 13.8745 19.39 13.43L21.04 6H4.07085ZM7.95 19.95C7.95 20.5023 7.50228 20.95 6.95 20.95C6.39772 20.95 5.95 20.5023 5.95 19.95C5.95 19.3977 6.39772 18.95 6.95 18.95C7.50228 18.95 7.95 19.3977 7.95 19.95ZM18.95 19.95C18.95 20.5023 18.5023 20.95 17.95 20.95C17.3977 20.95 16.95 20.5023 16.95 19.95C16.95 19.3977 17.3977 18.95 17.95 18.95C18.5023 18.95 18.95 19.3977 18.95 19.95Z" stroke="white" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

// ─── Main AtcBar ─────────────────────────────────────────────────────────────
export default function AtcBar({
  isTopVisible,
  isBottomVisible,
  product,
  activeVariant,
  onAddToCart,
  addingToCart,
  onToggleWishlist,
  isWishlisted,
  pincode: pincodeProp,
}) {
  const [hasTopAnimated, setHasTopAnimated] = React.useState(false);
  const [hasBottomAnimated, setHasBottomAnimated] = React.useState(false);
  const [isMounted, setIsMounted] = React.useState(false);

  const { pincode: hookPincode } = useUserPincode();
  const currentPincode = String(pincodeProp || hookPincode || "").replace(/\D/g, "").slice(0, 6);
  const hasPincode = currentPincode.length === 6;

  // Fixed origin: a window-based one differs between server and client
  // markup and breaks hydration (see lib/siteOrigin).
  const productUrl = React.useMemo(() => productPageUrl(product?.handle), [product?.handle]);

  const storesNearbyWhatsAppUrl = React.useMemo(() => {
    const text = hasPincode
      ? `I'd like to visit a store near ${currentPincode} to explore ${product?.title || ""}`
      : `I would like to visit the store near me to know more about product: ${product?.title || ""}${productUrl ? ` ${productUrl}` : ""}`;
    return `https://api.whatsapp.com/send/?phone=+917304029488&text=${encodeURIComponent(text)}&type=phone_number&app_absent=0`;
  }, [hasPincode, currentPincode, product?.title, productUrl]);

  const handleStoresNearbyClick = (device) => {
    pushPromoClick({
      promo_id: activeVariant?.sku || String(activeVariant?.id || product?.shopifyId || product?.id || device),
      promo_name: product?.title || "Stores Nearby",
      creative_name: "store nearby sticky cta pdp whatsapp",
      location_id: "pdp",
      product_id: String(product?.shopifyId || product?.id || ""),
      product_name: product?.title || "",
      sku: activeVariant?.sku || "",
      variant_id: String(activeVariant?.id || ""),
      product_url: productUrl,
      price: Number(activeVariant?.price || 0),
      offer_price: Number(activeVariant?.compareAtPrice || activeVariant?.price || 0),
    });
  };

  React.useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setIsMounted(true);
  }, []);

  React.useEffect(() => {
    if (isTopVisible && !hasTopAnimated) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setHasTopAnimated(true);
    }
  }, [isTopVisible, hasTopAnimated]);

  React.useEffect(() => {
    if (isBottomVisible && !hasBottomAnimated) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setHasBottomAnimated(true);
    }
  }, [isBottomVisible, hasBottomAnimated]);

  const formatPrice = (num) => {
    if (num === null || num === undefined) return "0";
    return new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(num);
  };

  const currentPrice = activeVariant?.price || product?.price || 0;
  const comparePrice = activeVariant?.compare_price || product?.compare_price || 0;
  const discount = comparePrice > currentPrice ? Math.round(((comparePrice - currentPrice) / comparePrice) * 100) : 0;

  const getValidSrc = (src, fallback = "/images/product/1.jpg") => {
    if (typeof src === 'string' && src.trim() !== '') return src;
    if (src && typeof src === 'object' && src.url) return src.url;
    return fallback;
  };

  const isBYJ = product?.tags?.includes("BYJ");

  const animatedCartBtn = (animateCondition) => (
    <span className="flex items-center justify-center">
      {isMounted && (
        <motion.span
          initial={{ width: 0, marginRight: 0, x: -350 }}
          animate={animateCondition ? {
            width: [0, 0, 28],
            marginRight: [0, 0, 8],
            x: [-350, 0]
          } : {
            width: 0,
            marginRight: 0,
            x: -350
          }}
          transition={{
            ease: [0.16, 1, 0.3, 1],
            x: { duration: 2.2, delay: 2 },
            width: { duration: 2.2, times: [0, 0.6, 1], delay: 2 },
            marginRight: { duration: 2.2, times: [0, 0.6, 1], delay: 2 }
          }}
          className="flex items-center justify-center shrink-0 overflow-hidden"
        >
          <CartSvg />
        </motion.span>
      )}
      <span>ADD TO CART</span>
    </span>
  );

  return (
    <>
      {/* ── Sticky Top Bar (atcBar) ── */}
      <div
        className={cn(
          "atcBar fixed top-0 left-0 w-full bg-white z-[100] rounded-b-[4px] transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none transform shadow-[0_6px_24px_rgba(90,65,63,0.10)] px-4 lg:px-17 py-3",
          isTopVisible ? "translate-y-0 opacity-100" : "-translate-y-full opacity-0"
        )}
      >
        <div className="max-w-480 mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 flex-1 min-w-0">
            <div className="relative w-14 h-14 rounded-[4px] overflow-hidden bg-[#FAF7F5] shrink-0">
              <Image
                src={getValidSrc(activeVariant?.image || product?.featuredImage || product?.images?.[0])}
                alt={product?.title || "Product"}
                fill
                unoptimized={String(getValidSrc(activeVariant?.image || product?.featuredImage || product?.images?.[0])).includes("cdn.shopify.com") || String(getValidSrc(activeVariant?.image || product?.featuredImage || product?.images?.[0])).includes("myshopify.com")}
                className="object-contain p-1 mix-blend-multiply"
              />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-medium text-gray-800 truncate leading-tight">
                {product?.title}
              </h3>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="text-[1.375rem] font-semibold text-black leading-tight">
                  ₹{formatPrice(currentPrice)}
                </span>
                {comparePrice > currentPrice && (
                  <span className="text-[1.25rem] leading-tight font-medium text-[#909090] line-through decoration-1">
                    ₹{formatPrice(comparePrice)}
                  </span>
                )}
                {discount > 0 && (
                  <span className="text-sm font-semibold text-[#189351]">
                    {discount}% OFF
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {isBYJ ? (
              <Button
                asChild
                className="h-12 px-12 text-base font-semibold bg-primary hover:bg-accent text-white rounded-[4px] transition-colors min-w-60 flex items-center justify-center"
              >
                <Link href="/build-your-jewelry">Build Your Jewelry</Link>
              </Button>
            ) : (
              <>
                {/* Stores Nearby CTA — desktop sticky top bar */}
                <a
                  href={storesNearbyWhatsAppUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => handleStoresNearbyClick("desktop")}
                  className="hidden lg:flex h-12 px-7 items-center justify-center gap-2 border border-primary text-primary font-semibold text-base rounded-[4px] whitespace-nowrap hover:bg-primary/5 transition-colors"
                >
                  <StoreIcon size={18} aria-hidden="true" />
                  <span>Stores Nearby</span>
                </a>

                <Button
                  onClick={() => onAddToCart("header sticky cta")}
                  disabled={addingToCart}
                  className="h-12 px-12 text-base font-semibold bg-primary hover:bg-accent text-white rounded-[4px] transition-colors min-w-60 relative overflow-hidden gold-shimmer"
                >
                  {addingToCart ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <span className="flex items-center justify-center gap-2">
                      <motion.span
                        initial={{ opacity: 0, x: -120 }}
                        animate={isTopVisible ? { opacity: 1, x: 0 } : { opacity: 0, x: -120 }}
                        transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
                        className="flex items-center justify-center shrink-0"
                      >
                        <CartSvg />
                      </motion.span>
                      <span>Add to Cart</span>
                    </span>
                  )}
                </Button>

                <div className="hidden xl:flex items-center gap-2">
                  <Button asChild className="h-12 w-12 border border-primary text-primary rounded-[4px] flex items-center justify-center bg-white hover:bg-primary/5 transition-colors">
                    <a
                      href={`https://api.whatsapp.com/send/?phone=+917304029488&text=${encodeURIComponent(
                        `Hi, I'd like to book a free home trial for ${product?.title || ""}${productUrl ? ` ${productUrl}` : ""}`
                      )}&type=phone_number&app_absent=0`}
                      target="_blank"
                      rel="noopener noreferrer"
                      title="Try at Home"
                      aria-label="Try at Home"
                      onClick={() => {
                        pushPromoClick({
                          promo_id: activeVariant?.sku || String(activeVariant?.id || product?.id || ""),
                          promo_name: product?.title || "",
                          creative_name: "Try at Home Section",
                          location_id: "pdp",
                          product_id: String(product?.shopifyId || product?.id || ""),
                          product_name: product?.title || "",
                          sku: activeVariant?.sku || "",
                          variant_id: String(activeVariant?.id || ""),
                          product_url: productUrl,
                          price: Number(activeVariant?.price || 0),
                          offer_price: Number(activeVariant?.compareAtPrice || activeVariant?.price || 0),
                        });
                      }}
                    >
                      <Home className="size-[18px]" aria-hidden="true" />
                    </a>
                  </Button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* ── Sticky Bottom Bar (atc-2) ── */}
      {/* FloatingActionButton and BackToTop lift themselves while this is "open". */}
      <div
        data-bottom-bar={isBottomVisible ? "open" : "closed"}
        className={cn(
          "atc-2 fixed bottom-0 left-0 w-full z-[40] transition-all duration-300 transform pointer-events-none",
          isBottomVisible ? "translate-y-0 opacity-100" : "translate-y-full opacity-0"
        )}
      >
        <div className="max-w-480 mx-auto px-4 lg:px-17">
          {/* Desktop Layout */}
          <div className="hidden lg:grid lg:grid-cols-[1fr_340px] xl:grid-cols-[1fr_420px] 2xl:grid-cols-[1fr_530px] gap-10">
            <div className="hidden lg:block"></div>
            <div className="pointer-events-auto bg-white rounded-t-[4px] shadow-[0_-6px_24px_rgba(90,65,63,0.10)] p-3 flex items-center gap-3 w-full">
              {!isBYJ && (
                <a
                  href={storesNearbyWhatsAppUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => handleStoresNearbyClick("desktop")}
                  className="h-12 flex-1 border border-primary text-primary font-semibold text-[0.9375rem] tracking-wide rounded-[4px] flex items-center justify-center gap-2 whitespace-nowrap px-2 hover:bg-primary/5 transition-colors uppercase"
                >
                  <StoreIcon size={18} aria-hidden="true" />
                  <span>STORES NEARBY</span>
                </a>
              )}
              <button
                onClick={() => onAddToCart("bottom sticky cta")}
                disabled={addingToCart}
                className="h-12 flex-[1.5] bg-primary text-white font-semibold text-[0.9375rem] tracking-wide rounded-[4px] flex items-center justify-center gap-2 disabled:opacity-70 hover:bg-accent transition-colors relative overflow-hidden shimmer-btn"
              >
                {addingToCart ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : animatedCartBtn(hasBottomAnimated)}
              </button>
            </div>
          </div>

          {/* Mobile Layout */}
          <div className="lg:hidden pointer-events-auto bg-white border-t border-gray-100 shadow-[0_-4px_10px_rgba(0,0,0,0.05)] -mx-4 px-4 py-3 flex items-center gap-2 w-screen">
            {/* WhatsApp */}
            <a
              href={`https://api.whatsapp.com/send/?phone=+917304029488&text=${encodeURIComponent(
                `Hi, I'd like more details on the:${product?.title || ""}${productUrl ? ` ${productUrl}` : ""}`
              )}&type=phone_number&app_absent=0`}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => {
                pushPromoClick({
                  promo_id: activeVariant?.sku || String(activeVariant?.id || product?.shopifyId || product?.id || ""),
                  promo_name: product?.title || "",
                  creative_name: "Product page whatsapp",
                  location_id: "pdp",
                  product_id: String(product?.shopifyId || product?.id || ""),
                  product_name: product?.title || "",
                  sku: activeVariant?.sku || "",
                  variant_id: String(activeVariant?.id || ""),
                  product_url: productUrl,
                  price: Number(activeVariant?.price || 0),
                  offer_price: Number(activeVariant?.compareAtPrice || activeVariant?.price || 0),
                });
              }}
              className="h-14 aspect-square bg-white shadow-md border border-zinc-100 rounded-[4px] flex items-center justify-center shrink-0"
            >
              <div className="relative w-7 h-7">
                <Image loader={shopifyLoader} src="https://cdn.shopify.com/s/files/1/0739/8516/3482/files/whatsapp_2eb7b2b4-f6af-4848-893e-8de612c3e6cb.png?v=1782542639" alt="WhatsApp" fill className="object-contain" />
              </div>
            </a>

            {/* Stores CTA — replaces Scheme button in mobile sticky bottom bar */}
            {!isBYJ && (
              <a
                href={storesNearbyWhatsAppUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => handleStoresNearbyClick("mobile")}
                className="h-14 flex-1 border border-primary text-primary font-bold text-[13px] rounded-[4px] flex items-center justify-center gap-1.5 whitespace-nowrap px-2"
              >
                <StoreIcon size={15} />
                <span>STORES</span>
              </a>
            )}

            {/* Add to Cart */}
            <button
              onClick={() => onAddToCart("bottom sticky cta")}
              disabled={addingToCart}
              className="h-14 flex-[1.5] bg-primary text-white font-semibold text-sm rounded-[4px] flex items-center justify-center gap-2 disabled:opacity-70 hover:bg-[#8F5D5D] transition-colors relative overflow-hidden shimmer-btn"
            >
              {addingToCart ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : animatedCartBtn(hasBottomAnimated)}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
