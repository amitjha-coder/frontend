import { NextResponse } from "next/server";
import { shopifyAdminFetch } from "@/lib/shopify";
import { resolveCustomerGid } from "@/lib/customerResolver";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const METAFIELD_NAMESPACE = "custom";
const METAFIELD_KEY = "win_prize_spin_the_sheel";

// The metafield only stores the human-readable label written by
// /api/customer/spin-prize (mirrors that route's PRIZE_LABELS). Map it back to
// the actual coupon code, which also has to match a code in src/lib/coupons.js
// so the frontend can show the right price-range condition.
const LABEL_TO_COUPON_CODE = {
  "₹750 OFF": "GRAND750",
  "₹1,000 OFF": "GRAND1000",
  "₹1,500 OFF": "GRAND1500",
};

// The welcome reward is only meant to nudge a *fresh* signup toward their first
// purchase — after this many days on the account it stops showing, even if the
// coupon code itself is still technically valid in Shopify's discount rules.
const REWARD_VALID_DAYS = 7;

const CUSTOMER_METAFIELD_QUERY = `
  query CustomerRewardCoupon($id: ID!) {
    customer(id: $id) {
      createdAt
      metafield(namespace: "${METAFIELD_NAMESPACE}", key: "${METAFIELD_KEY}") {
        value
      }
    }
  }
`;

const noCache = { next: { revalidate: 0 } };

// Prizes added in the dashboard (Scratch Card Studio → Rewards) aren't in the
// table above; ask the backend, which also knows the configured window.
async function lookupConfiguredReward(label) {
  try {
    const base = (process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:8080").replace(/\/$/, "");
    const res = await fetch(`${base}/api/settings/signup-scratch-card/reward-code`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ label }),
      cache: "no-store",
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export async function POST(request) {
  try {
    const body = await request.json().catch(() => ({}));
    const { customerId, email, mobile } = body;

    const ownerId = await resolveCustomerGid({ customerId, email, mobile });
    if (!ownerId) {
      return NextResponse.json({ ok: true, hasCoupon: false });
    }

    const data = await shopifyAdminFetch(CUSTOMER_METAFIELD_QUERY, { id: ownerId }, noCache);
    const label = data?.customer?.metafield?.value || null;
    const configured = label ? await lookupConfiguredReward(label) : null;
    const code = label ? configured?.code || LABEL_TO_COUPON_CODE[label] || null : null;
    const validDays = Number(configured?.windowDays) || REWARD_VALID_DAYS;

    if (!code) {
      return NextResponse.json({ ok: true, hasCoupon: false });
    }

    const createdAt = data?.customer?.createdAt ? new Date(data.customer.createdAt) : null;
    const ageInDays = createdAt ? (Date.now() - createdAt.getTime()) / (1000 * 60 * 60 * 24) : 0;
    if (ageInDays > validDays) {
      return NextResponse.json({ ok: true, hasCoupon: false, expired: true });
    }

    return NextResponse.json({ ok: true, hasCoupon: true, code, label });
  } catch (err) {
    console.error("[reward-coupon] Failed to fetch reward coupon:", err);
    return NextResponse.json({ ok: false, error: "Failed to fetch reward coupon" }, { status: 500 });
  }
}
