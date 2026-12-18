// Online re-targeting coupon picked from a product's selling price (per unit)
// and its gold-to-diamond ratio (variant metafield custom.g2d). Sent to
// WebEngage as `additional_coupon_g2d` on addToCart and the checkout events.
//
// Bands are upper-bound inclusive:
//   price: 0–25,000 | 25,001–50,000 | 50,001–75,000 | 75,001–1,00,000 | above
//   g2d:   0 (plain gold) | >0–0.20 (low) | >0.20–0.50 (medium) | >0.50 (high)

export const G2D_FALLBACK_COUPON = "LJ200";

const PRICE_CEILINGS = [25000, 50000, 75000, 100000];
const G2D_CEILINGS = [0, 0.2, 0.5];

// Rows: price band. Columns: plain gold, low, medium, high G2D.
const COUPON_MATRIX = [
  ["LJPG200", "LGD250", "MGD300", "HGD500"],
  ["LJPG400", "LGD500", "MGD600", "HGD750"],
  ["LJPG600", "LGD750", "MGD900", "HGD1200"],
  ["LJPG800", "LGD1000", "MGD1200", "HGD1500"],
  ["LJPG1000", "LGD1500", "MGD1600", "HGD2000"],
];

const bandIndex = (value, ceilings) => {
  const i = ceilings.findIndex((ceiling) => value <= ceiling);
  return i === -1 ? ceilings.length : i;
};

// Metafield value (string or number) -> number, or null when absent/invalid.
export const parseG2d = (value) => {
  if (value === null || value === undefined || String(value).trim() === "") return null;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : null;
};

export const getG2dCoupon = (price, g2d) => {
  const ratio = parseG2d(g2d);
  const amount = Number(price);
  if (ratio === null || !Number.isFinite(amount) || amount < 0) return G2D_FALLBACK_COUPON;
  return COUPON_MATRIX[bandIndex(amount, PRICE_CEILINGS)][bandIndex(ratio, G2D_CEILINGS)];
};

// Fields to spread into a dataLayer product/item object.
export const g2dFields = (price, g2d) => ({
  g2d: parseG2d(g2d),
  additional_coupon_g2d: getG2dCoupon(price, g2d),
});

// "Flat Rs 750 off + 20% off making charges": the flat amount is the number
// the coupon code ends with (MGD1200 -> 1200); the making-charges part is the
// same discount the PDP savings banner shows, left out when it is 0.
export const getRtgOfferText = (coupon, makingDiscountPercent) => {
  const flat = String(coupon || "").match(/(\d+)$/)?.[1];
  const pct = Math.round(Number(makingDiscountPercent) * 100) / 100;
  const parts = [];
  if (flat) parts.push(`Flat Rs ${flat} off`);
  if (Number.isFinite(pct) && pct > 0) parts.push(`${pct}% off making charges`);
  return parts.join(" + ");
};

// Event-level fields for multi-item events (begin_checkout, add_shipping_info,
// add_payment_info): everything comes from the highest-priced cart line, so a
// cart gets one coupon and one offer line WebEngage can act on. Cart lines
// carry `g2d` (Shopify cart query) and `makingDiscountPercent` (backend repricing).
export const topG2dFields = (items = []) => {
  const top = items.reduce(
    (best, item) => (Number(item?.price || 0) > Number(best?.price || 0) ? item : best),
    items[0]
  );
  const fields = top ? g2dFields(top.price, top.g2d) : g2dFields(0, null);
  return {
    ...fields,
    rtg_offer_text: getRtgOfferText(fields.additional_coupon_g2d, top?.makingDiscountPercent),
  };
};
