"use client";

// "Earn X Lucira Coins worth ₹X with this order" — mobile cart only, shown
// under the Lucira Insurance card. Same earn rule as the product page
// (ProductPageClient): 4% of the price, floored, 1 coin = ₹1.

const COIN_EARN_RATE = 0.04;
const COIN_IMAGE = "https://cdn.shopify.com/s/files/1/0739/8516/3482/files/lucira-coin.png?v=1786602463";

/** @param {number} amount - payable jewellery value the coins are earned on. */
export default function EarnCoinsBanner({ amount = 0, className = "" }) {
  const coins = Math.floor(Math.max(0, Number(amount) || 0) * COIN_EARN_RATE);
  if (coins <= 0) return null;

  const formatted = coins.toLocaleString("en-IN");

  return (
    <div className={`relative overflow-hidden rounded-[8px] bg-[#FFF3EE] pl-[86px] pr-3 pt-4 pb-3 ${className}`}>
      {/* Hanging ribbon tag holding the coin */}
      <div
        aria-hidden="true"
        className="absolute left-4 top-0 flex w-[56px] h-[68px] items-start justify-center pt-[14px] bg-[#FBE3D6]"
        style={{
          borderLeft: "1.5px dashed #F2C3AE",
          borderRight: "1.5px dashed #F2C3AE",
          clipPath: "polygon(0 0, 100% 0, 100% 78%, 50% 100%, 0 78%)",
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={COIN_IMAGE} width="32" height="32" alt="" className="w-8 h-8 shrink-0" />
      </div>

      <p className="font-figtree font-medium text-[0.875rem] leading-[1.45] text-black">
        Earn {formatted} Lucira Coins worth ₹{formatted} with this order
      </p>
      <p className="mt-3 text-right font-figtree font-normal text-[0.8125rem] leading-none text-black">
        1 Lucira Coins = ₹1
      </p>
    </div>
  );
}
