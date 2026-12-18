"use client";

// Lucira Coins (Nector loyalty points) card. Moved from the payment page
// summary (CheckoutSummary) to the cart's Offer Zone, same rules:
//   - only for a signed-in shopper, and only redeemable on diamond jewellery;
//   - applying coins removes a coupon / product discount that doesn't allow
//     them ("Lucira Coins applicable" in the dashboard), after a warning;
//   - the applied coins live in the cart (nectorPoints) and go with the order.

import { useEffect, useMemo, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Loader2, Check } from "lucide-react";
import { toast } from "react-toastify";
import { useCart } from "@/hooks/useCart";
import { apiFetch } from "@/lib/api";
import { applyPoints, removePoints } from "@/redux/features/cart/cartSlice";
import CoinsNudgeDrawer from "@/components/checkout/payment/CoinsNudgeDrawer";

const INSURANCE_VARIANT_ID = "gid://shopify/ProductVariant/47709366026458";

const nectorCustomerId = (gid) => {
  const match = String(gid || "").match(/\d+$/);
  return `shopify-${match ? match[0] : gid}`;
};

/** Diamond jewellery that coins can be redeemed on (no plain gold, gifts, insurance, build-your-own). */
function isCoinsEligibleItem(item) {
  const type = (item.type || item.category || item.productType || item.product_type || "").toLowerCase();
  const title = (item.title || "").toLowerCase();
  const tags = (item.tags || []).map((t) => String(t).toLowerCase());
  const hasDiamondCharges = !!item.diamondCharges || item.customAttributes?.some((attr) => attr.key === "_Diamond Charges" && attr.value);

  const isDiamond =
    type.includes("diamond") || title.includes("diamond") ||
    type.includes("solitaire") || title.includes("solitaire") ||
    type.includes("gemstone") || title.includes("gemstone") ||
    tags.some((t) => t.includes("diamond") || t.includes("solitaire")) ||
    hasDiamondCharges;

  const isPlainGold = tags.some((t) => t.includes("plain gold") || t === "plaingold");
  const isBYJ = Boolean(
    item.properties?.["_byj_group_id"] ||
    item.properties?.["_byj_preview"] ||
    item.properties?.["_byj_parent"] ||
    item.properties?.[" _byj_parent"] ||
    tags.includes("byj") ||
    String(item.handle || "").toLowerCase().includes("byj") ||
    String(item.title || "").toLowerCase().includes("byj")
  );

  return isDiamond && !isPlainGold && !item.isFreeGift && item.variantId !== INSURANCE_VARIANT_ID && !isBYJ;
}

/**
 * `dynamicCoupons`: the live dashboard coupon list the cart already loads, used
 * to re-read each coupon's / discount's "coins applicable" flag.
 */
export default function LuciraCoinsCard({ dynamicCoupons = null, className = "" }) {
  const dispatch = useDispatch();
  const user = useSelector((state) => state.user.user);
  const { items, totalAmount, appliedCoupon: rawAppliedCoupon, removeCoupon, nectorPoints, activeDiscounts, unclaimDiscount } = useCart();

  const [pointsData, setPointsData] = useState(null);
  const [loadingPoints, setLoadingPoints] = useState(false);
  const [showNudge, setShowNudge] = useState(false);

  const hasDiamondJewellery = useMemo(() => (items || []).some(isCoinsEligibleItem), [items]);

  const rawClaimedProductDiscount = (activeDiscounts || []).find((d) => d.claimed);
  const claimedProductDiscount = rawClaimedProductDiscount
    ? {
        ...rawClaimedProductDiscount,
        coinsApplicable: !!dynamicCoupons?.find((c) => c.id === rawClaimedProductDiscount.id)?.coinsApplicable,
      }
    : null;

  // A persisted coupon can predate a dashboard toggle change: re-read
  // coinsApplicable from the live list before deciding anything.
  const appliedCoupon = rawAppliedCoupon && typeof rawAppliedCoupon === "object"
    ? {
        ...rawAppliedCoupon,
        coinsApplicable: !!(dynamicCoupons?.find((c) => String(c.code || "").toUpperCase() === String(rawAppliedCoupon.code || "").toUpperCase())?.coinsApplicable ?? rawAppliedCoupon.coinsApplicable),
      }
    : rawAppliedCoupon;

  // Balance + claimable promotion for this cart amount.
  useEffect(() => {
    if (!user?.id) return undefined;
    let active = true;
    (async () => {
      try {
        setLoadingPoints(true);
        const data = await apiFetch("/api/nector/checkout", {
          method: "POST",
          body: JSON.stringify({
            customer_id: nectorCustomerId(user.id),
            country: "ind",
            action: "list",
            amount: Math.max(totalAmount || 0, 1),
          }),
        });
        if (!active) return;
        const points = data?.data || data;
        const statusCode = data?.meta?.code || data?.status || 200;
        // Nector sometimes returns success directly or nested in data
        if (statusCode === 200 || points?.points_balance !== undefined || points?.available_points !== undefined) {
          setPointsData(points);
        } else if (statusCode !== 422 && Object.keys(data || {}).length > 0) {
          // 422 = no discount available; anything else is worth a log
          console.error("Nector API Error Details:", data);
        }
      } catch (error) {
        console.error("Error fetching points:", error);
      } finally {
        if (active) setLoadingPoints(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [user?.id, items, totalAmount]);

  // Coins only apply to diamond jewellery: drop them if none is left.
  useEffect(() => {
    if (nectorPoints && items?.length && !hasDiamondJewellery) {
      dispatch(removePoints());
      toast.info("Loyalty points removed as diamond jewellery is no longer in cart.", { toastId: "points-removed-safety" });
    }
  }, [items, nectorPoints, hasDiamondJewellery, dispatch]);

  const executeApplyPoints = () => {
    if (appliedCoupon && !appliedCoupon?.coinsApplicable) {
      removeCoupon();
      toast.error("Coupon has been removed as loyalty points are applied.", { icon: <Check className="w-4 h-4" /> });
    }
    if (claimedProductDiscount && !claimedProductDiscount?.coinsApplicable) {
      unclaimDiscount(claimedProductDiscount.id);
      toast.error(`${claimedProductDiscount.title} has been removed as loyalty points are applied.`, { icon: <Check className="w-4 h-4" /> });
    }
    const promotion = pointsData.promotions[0];
    dispatch(applyPoints({
      id: promotion.id || `nector_${Date.now()}`,
      coin_value: promotion.coin_value,
      fiat_value: promotion.fiat_value,
      points_label: pointsData.points_label || "Lucira Coins",
    }));
    toast.success(`Applied ${promotion.fiat_value} discount from points!`);
  };

  const handleApplyPoints = () => {
    if (!hasDiamondJewellery) {
      toast.warning("Loyalty points can only be applied to Diamond Jewellery.");
      return;
    }
    if (!pointsData?.promotions?.[0]) {
      toast.info("No available promotions to apply");
      return;
    }
    const couponBlocksCoins = !!appliedCoupon && !appliedCoupon?.coinsApplicable;
    const discountBlocksCoins = !!claimedProductDiscount && !claimedProductDiscount?.coinsApplicable;
    if (couponBlocksCoins || discountBlocksCoins) {
      setShowNudge(true); // "Applying Lucira Coins will remove your coupon discount"
      return;
    }
    executeApplyPoints();
  };

  const handleRemovePoints = () => {
    dispatch(removePoints());
    toast.error("Points discount removed", { icon: <Check className="w-4 h-4" /> });
  };

  // A zero balance still shows the card (with a disabled button): Nector
  // answers with meta.code 422 and no points_balance when there's nothing to
  // redeem, so hiding on a zero balance read as broken.
  if (!user) return null;

  const hasPointsBalance = pointsData && parseInt(pointsData.points_balance || 0) > 0;

  return (
    <>
      <div className={`p-4 rounded-[8px] ${className}`} style={{ background: "linear-gradient(89.31deg, #FEF5F1 0%, #F1E4D1 100%)" }}>
        <div className="flex justify-between items-center mb-5">
          <div>
            <h3 className="font-figtree font-medium text-[14px] leading-[1.3] tracking-normal align-middle mb-[7px] text-black">
              {pointsData?.points_label || "Lucira Coins Balance"}
            </h3>
            <p className="font-figtree font-light text-[12px] leading-[1.3] tracking-normal align-middle text-black">1 Coin = 1 Rupee</p>
            {pointsData?.promotions?.[0] && hasDiamondJewellery && (
              <p className="font-figtree font-medium text-[12px] leading-[1.3] tracking-normal align-middle text-[#00A63E]" style={{ marginTop: "6px" }}>
                Claimable on this order: {pointsData.promotions[0].coin_value} Coins
              </p>
            )}
          </div>
          <div className="bg-white px-3 py-1.5 rounded-[6px] flex items-center gap-2 border border-white shrink-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="https://cdn.shopify.com/s/files/1/0739/8516/3482/files/lucira-coin.png?v=1786602463" width="20" height="20" alt="Lucira Coin" className="w-5 h-5 shrink-0" />
            <span className="font-figtree font-medium text-[16px] text-[#5A413F]">{pointsData?.points_balance || 0}</span>
          </div>
        </div>
        {loadingPoints ? (
          <div className="flex justify-center py-3">
            <Loader2 className="animate-spin text-[#5A413F]" size={20} />
          </div>
        ) : nectorPoints ? (
          <button
            type="button"
            onClick={handleRemovePoints}
            className="w-full h-[46px] lg:h-[40px] flex items-center justify-center bg-white border border-[#EBE1D7] hover:bg-zinc-50 text-[#5A413F] rounded-[6px] font-figtree font-medium text-[15px] lg:text-[1rem] transition-colors disabled:opacity-50 cursor-pointer"
          >
            Remove Coins
          </button>
        ) : (
          <button
            type="button"
            onClick={handleApplyPoints}
            disabled={!hasDiamondJewellery || !pointsData?.promotions?.[0]}
            className="w-full h-[46px] lg:h-[40px] flex items-center justify-center border border-transparent bg-[#5A413F] text-white rounded-[6px] font-figtree font-medium text-[15px] lg:text-[1rem] hover:bg-[#4A312F] transition-colors disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
          >
            {!hasDiamondJewellery ? "Valid on Diamond Jewelry" : !hasPointsBalance ? "No Coins to Redeem" : "Apply Coins"}
          </button>
        )}
      </div>

      <CoinsNudgeDrawer open={showNudge} onOpenChange={setShowNudge} onProceed={executeApplyPoints} />
    </>
  );
}
