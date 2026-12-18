"use client";

import { useEffect, useMemo, useState } from "react";
import { useSelector } from "react-redux";
import {
  ShoppingBag, Search, Download, Loader2, RefreshCcw, ChevronRight, ShieldCheck, Truck, X, Coins,
} from "lucide-react";
import Image from "next/image";
import shopifyLoader from "@/utils/shopifyLoader";
import Link from "next/link";
import { toast } from "react-toastify";
import { shopifyStorefrontFetch, CUSTOMER_ORDERS_QUERY } from "@/lib/shopify-client";
import { apiFetch, downloadOrderInvoice } from "@/lib/api";
import { getOrderImage } from "@/lib/utils";
import { getOrderMilestoneStatus, isOrderCancelled } from "@/lib/order-status";
import {
  PHASES, phaseForStatus, toneForStatus, TONE_CLASSES, nextStepText, isReturnWindowOpen,
} from "@/lib/order-display";

const INSURANCE_VARIANT_ID = "gid://shopify/ProductVariant/47709366026458";
const DGRP_PENDANT_IMAGE = "https://cdn.shopify.com/s/files/1/0739/8516/3482/files/silver-pendant.png?v=1794659009";

function resolveOrderItemImage(item) {
  if (item?.image) return getOrderImage(item.image);
  if (/silver diamond pendant/i.test(item?.title || "")) return DGRP_PENDANT_IMAGE;
  return null;
}

const TABS = [
  { key: "all", label: "All" },
  { key: "active", label: "Active" },
  { key: "delivered", label: "Delivered" },
  { key: "returns", label: "Returns" },
  { key: "cancelled", label: "Cancelled" },
];

const isCancelledStatus = (s) => s === "Cancelled" || s === "Canceled";

// DGRP orders carry a "dgrp" tag, note attribute or line-item property.
const hasDgrpKey = (list) =>
  (list || []).some((a) => String(a?.name || a?.key || "").toLowerCase().includes("dgrp"));

function isDgrpOrder(order) {
  if (order.isDgrp) return true;
  const tags = order.tags ? (Array.isArray(order.tags) ? order.tags : [order.tags]) : [];
  if (tags.some((t) => String(t).toLowerCase().includes("dgrp"))) return true;
  if (hasDgrpKey(order.noteAttributes || order.note_attributes)) return true;
  return (order.items || []).some((i) => hasDgrpKey(i.properties || i.customAttributes));
}

function tabFor(order, existingReturn) {
  if (existingReturn) return "returns";
  if (isCancelledStatus(order.status)) return "cancelled";
  if (order.status === "Delivered") return "delivered";
  return "active";
}

function formatAmount(amount, currency = "INR") {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency, maximumFractionDigits: 0 }).format(parseFloat(amount || 0));
}

/* ───────────────────────────── Order card ───────────────────────────── */

function OrderCard({ order, existingReturn, onDownloadInvoice, downloading }) {
  const numericId = order.id.split("/").pop();
  const isCancelled = isCancelledStatus(order.status);
  const isDelivered = order.status === "Delivered";
  const isDgrpPaymentPending =
    order.isDgrp &&
    !isCancelled &&
    !isDelivered &&
    String(order.financialStatus || "").toLowerCase() !== "paid" &&
    !["completed", "pre_closed", "dispatched", "delivered"].includes(
      String(order.dgrpPlan?.financials?.status || "").toLowerCase()
    );
  const phase = isDgrpPaymentPending ? null : phaseForStatus(order.status);
  const tone = toneForStatus(order.status, { hasReturn: Boolean(existingReturn) });
  const items = order.items?.length ? order.items : [{ title: order.product, image: order.image }];
  const resolvedItems = items.map((item) => ({ ...item, resolvedImage: resolveOrderItemImage(item) }));
  const itemsWithImages = resolvedItems.filter((item) => item.resolvedImage);
  const thumbs = (itemsWithImages.length ? itemsWithImages : resolvedItems).slice(0, 3);
  const extra = items.length - 1;
  const title = extra > 0 ? `${items[0].title} and ${extra} more` : items[0].title;
  const detailHref = `/admin/orders/${numericId}`;

  // One contextual primary action per order.
  let primary = null;
  if (existingReturn) {
    primary = (
      <Link prefetch={false} href={`/admin/returns/${existingReturn.numericId}`} className="order-cta-secondary">
        <RefreshCcw size={14} /> View return
      </Link>
    );
  } else if (isDelivered && isReturnWindowOpen(order)) {
    primary = (
      <Link prefetch={false} href={`/admin/orders/${numericId}/return`} className="order-cta-secondary">
        <RefreshCcw size={14} /> Request return
      </Link>
    );
  }
  if (!isCancelled && order.invoice?.available) {
    primary = (
      <>
        {primary}
        <button
          type="button"
          onClick={() => onDownloadInvoice(order)}
          disabled={downloading}
          className="order-cta-primary"
        >
          {downloading ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
          {downloading ? "Preparing…" : "Invoice"}
        </button>
      </>
    );
  }

  return (
    <article className="group bg-white rounded-2xl border border-zinc-100 hover:border-primary/20 shadow-[0_2px_12px_rgba(0,0,0,0.02)] hover:shadow-[0_10px_30px_rgba(90,65,63,0.08)] transition-all duration-300">
      <div className="p-4 sm:p-6 flex flex-col sm:flex-row gap-4 sm:gap-6 sm:items-center">
        {/* Thumbnails */}
        <Link prefetch={false} href={detailHref} className="flex shrink-0 self-start sm:self-center" aria-label={`View order #${order.orderNumber}`}>
          {thumbs.map((item, i) => (
            <div
              key={i}
              className={`relative size-20 sm:size-24 rounded-xl bg-[#FBF8F7] border border-zinc-100 overflow-hidden flex items-center justify-center ${i > 0 ? "-ml-10 sm:-ml-12 ring-2 ring-white" : ""}`}
              style={{ zIndex: thumbs.length - i }}
            >
              {item.resolvedImage ? (
                <Image loader={shopifyLoader} src={item.resolvedImage} alt={item.title || "Order item"} width={96} height={96} className="object-contain w-full h-full p-1.5 mix-blend-multiply" />
              ) : (
                <ShoppingBag size={22} className="text-zinc-300" />
              )}
            </div>
          ))}
        </Link>

        {/* Details */}
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Link prefetch={false} href={detailHref} className="text-sm font-semibold text-zinc-900 hover:text-primary transition-colors">
              Order #{order.orderNumber}
            </Link>
            <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${TONE_CLASSES[tone]}`}>
              {existingReturn ? "Return" : order.status}
            </span>
            {order.isInsured && (
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-500" title="This order is insured">
                <ShieldCheck size={13} className="text-emerald-600" /> Insured
              </span>
            )}
            {order.isDgrp && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border border-amber-200 bg-amber-50 text-[11px] font-semibold text-amber-800">
                <Coins size={12} className="text-amber-600" /> DGRP
              </span>
            )}
          </div>

          <Link prefetch={false} href={detailHref} className="block mt-1.5 text-[15px] sm:text-base font-semibold text-zinc-900 leading-snug truncate hover:text-primary transition-colors">
            {title}
          </Link>
          <p className="mt-0.5 text-[13px] text-zinc-500">
            Placed {order.date} · <span className="font-semibold text-primary">{order.amount}</span>
          </p>

          {/* Progress */}
          {isDgrpPaymentPending ? (
            <p className="mt-3 text-xs font-medium text-zinc-600">
              Tracking starts after final DGRP payment completion
            </p>
          ) : phase !== null && !existingReturn ? (
            <div className="mt-3 flex items-center gap-3">
              <div className="flex-1 max-w-xs grid grid-cols-5 gap-1" aria-label={`Progress: ${PHASES[phase]}`}>
                {PHASES.map((p, i) => (
                  <div key={p} className={`h-1 rounded-full ${i <= phase ? (isDelivered ? "bg-emerald-600" : "bg-primary") : "bg-zinc-200"}`} />
                ))}
              </div>
              <span className="text-xs font-medium text-zinc-600 truncate">{nextStepText(order)}</span>
            </div>
          ) : (
            <p className="mt-3 text-xs font-medium text-zinc-600">{nextStepText(order, { existingReturn })}</p>
          )}
        </div>

        {/* Actions */}
        <div className="flex flex-wrap sm:flex-col gap-2 sm:w-56 shrink-0">
          {primary}
          {order.isDgrp && (
            <Link prefetch={false} href={`/admin/digi-gold?plan=${order.orderNumber}`} className="order-cta-secondary !whitespace-normal sm:!whitespace-nowrap text-center leading-tight">
              <Coins size={14} className="shrink-0" /> <span>Double Gold Rate Protection</span>
            </Link>
          )}
          <Link prefetch={false} href={detailHref} className="order-cta-ghost">
            View order <ChevronRight size={14} className="shrink-0" />
          </Link>
        </div>
      </div>
    </article>
  );
}

function OrderCardSkeleton() {
  return (
    <div className="bg-white rounded-2xl border border-zinc-100 p-4 sm:p-6 flex gap-4 sm:gap-6 items-center animate-pulse">
      <div className="size-20 sm:size-24 rounded-xl bg-zinc-100 shrink-0" />
      <div className="flex-1 space-y-2.5">
        <div className="h-3.5 w-40 bg-zinc-100 rounded" />
        <div className="h-4 w-3/4 bg-zinc-100 rounded" />
        <div className="h-3 w-1/3 bg-zinc-100 rounded" />
        <div className="h-1 w-56 bg-zinc-100 rounded-full mt-3" />
      </div>
      <div className="hidden sm:block w-56 space-y-2">
        <div className="h-9 bg-zinc-100 rounded-xl" />
        <div className="h-9 bg-zinc-100 rounded-xl" />
      </div>
    </div>
  );
}

/* ───────────────────────────── Page ───────────────────────────── */

export default function MyOrdersPage() {
  const { accessToken } = useSelector((state) => state.user);
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeTab, setActiveTab] = useState("all");
  const [returnsByOrder, setReturnsByOrder] = useState({}); // orderId(gid) -> return summary
  const [downloadingId, setDownloadingId] = useState(null);

  useEffect(() => {
    async function fetchOrders() {
      if (!accessToken) {
        setLoading(false);
        return;
      }

      try {
        setLoading(true);

        // Hybrid Strategy: Try backend first, fallback to Storefront API
        let storefrontOrders = [];
        try {
          const data = await apiFetch("/api/customer/orders");
          if (data && data.orders) {
            storefrontOrders = data.orders.map((order) => {
              const isCancelled = isOrderCancelled(order);
              return {
                ...order,
                isDgrp: isDgrpOrder(order),
                orderNumber: (order.orderNumber || order.order_number || "").toString(),
                date: order.date || "",
                status: isCancelled ? "Cancelled" : (getOrderMilestoneStatus(order) || "Processing"),
                product: order.product || order.items?.[0]?.title || "Jewellery item",
                image: getOrderImage(order.image),
              };
            });
          } else {
            throw new Error("Empty backend orders");
          }
        } catch (backendErr) {
          console.warn("[MyOrdersPage] Backend orders fetch failed, falling back to Storefront API:", backendErr);

          if (!accessToken.startsWith("simulated_")) {
            const data = await shopifyStorefrontFetch(CUSTOMER_ORDERS_QUERY, {
              customerAccessToken: accessToken,
              first: 20,
            });

            storefrontOrders = data?.customer?.orders?.edges?.map(({ node }) => {
              const lineItems = node.lineItems?.edges?.map((e) => e.node) || [];
              const isInsurance = (li) => li.variant?.id === INSURANCE_VARIANT_ID || (li.title || "").toLowerCase().includes("insurance");
              const items = lineItems
                .filter((li) => !isInsurance(li))
                .sort((a, b) => parseFloat(b.variant?.price?.amount || 0) - parseFloat(a.variant?.price?.amount || 0))
                .map((li) => {
                  const props = li.customAttributes?.reduce((acc, a) => ({ ...acc, [a.key]: a.value }), {}) || {};
                  return { title: li.title, quantity: li.quantity, image: props["_byj_preview"] || li.variant?.image?.url || null };
                });
              const isCancelled = Boolean(node.canceledAt || node.cancelReason || node.financialStatus === "VOIDED");
              const fStatus = (node.fulfillmentStatus || "").toUpperCase();
              return {
                id: node.id,
                isDgrp: hasDgrpKey(node.customAttributes) || lineItems.some((li) => hasDgrpKey(li.customAttributes)),
                orderNumber: node.orderNumber.toString(),
                date: new Date(node.processedAt).toLocaleDateString("en-IN", { year: "numeric", month: "long", day: "numeric" }),
                status: isCancelled ? "Cancelled" : (getOrderMilestoneStatus(node) || (fStatus === "FULFILLED" ? "Delivered" : "Processing")),
                financialStatus: node.financialStatus || "PENDING",
                amount: formatAmount(node.totalPrice.amount, node.totalPrice.currencyCode),
                product: items[0]?.title || "Jewellery item",
                image: getOrderImage(items[0]?.image),
                items,
                isInsured: lineItems.some(isInsurance),
                invoice: { available: false },
              };
            }) || [];
          }
        }

        setOrders(storefrontOrders);
      } catch (err) {
        console.error("Orders Fetch Error:", err);
        toast.error("Couldn't load your orders. Try again shortly.");
      } finally {
        setLoading(false);
      }
    }
    fetchOrders();
  }, [accessToken]);

  // Load this customer's returns so orders with one show "View return"
  useEffect(() => {
    async function loadReturns() {
      if (!accessToken || accessToken.startsWith("simulated_")) return;
      try {
        const res = await apiFetch("/api/customer/returns");
        const map = {};
        (res?.returns || []).forEach((r) => {
          if (!map[r.orderId]) map[r.orderId] = r; // most recent per order (list is sorted desc)
        });
        setReturnsByOrder(map);
      } catch (err) {
        console.warn("[MyOrdersPage] returns fetch failed:", err);
      }
    }
    loadReturns();
  }, [accessToken]);

  const handleDownloadInvoice = async (order) => {
    if (downloadingId) return;
    const numericId = order.id.split("/").pop();
    setDownloadingId(order.id);
    try {
      const { blob, filename } = await downloadOrderInvoice(numericId, accessToken);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      toast.error(err?.message || "Couldn't download the invoice. Try again.");
    } finally {
      setDownloadingId(null);
    }
  };

  const tabCounts = useMemo(() => {
    const counts = { all: orders.length, active: 0, delivered: 0, returns: 0, cancelled: 0 };
    orders.forEach((o) => { counts[tabFor(o, returnsByOrder[o.id])] += 1; });
    return counts;
  }, [orders, returnsByOrder]);

  const visibleOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((o) => {
      if (activeTab !== "all" && tabFor(o, returnsByOrder[o.id]) !== activeTab) return false;
      if (!q) return true;
      const haystack = [o.orderNumber, o.product, ...(o.items || []).map((i) => i.title)].join(" ").toLowerCase();
      return haystack.includes(q.replace(/^#/, ""));
    });
  }, [orders, returnsByOrder, activeTab, searchQuery]);

  const activeCount = tabCounts.active;

  return (
    <div className="font-figtree space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-700">
      <style>{`
        .order-cta-primary, .order-cta-secondary, .order-cta-ghost {
          display: inline-flex; flex: 1 1 0%; align-items: center; justify-content: center; gap: 6px;
          padding: 0.6rem 0.9rem; border-radius: 0.75rem; font-size: 12px; font-weight: 600;
          transition: all .2s ease; white-space: nowrap;
        }
        @media (min-width: 640px) { .order-cta-primary, .order-cta-secondary, .order-cta-ghost { flex: none; width: 100%; } }
        .order-cta-primary { background: var(--primary); color: #fff; box-shadow: 0 6px 16px rgba(90,65,63,.15); }
        .order-cta-primary:hover { opacity: .92; }
        .order-cta-primary:disabled { opacity: .6; cursor: not-allowed; }
        .order-cta-secondary { border: 1px solid color-mix(in srgb, var(--primary) 25%, transparent); color: var(--primary); }
        .order-cta-secondary:hover { background: color-mix(in srgb, var(--primary) 5%, transparent); }
        .order-cta-ghost { border: 1px solid #e4e4e7; color: #3f3f46; }
        .order-cta-ghost:hover { border-color: color-mix(in srgb, var(--primary) 30%, transparent); color: var(--primary); }
      `}</style>

      {/* ── Header ── */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <h2 className="font-abhaya text-3xl md:text-[34px] font-bold text-primary leading-tight">Your orders</h2>
          <p className="text-sm text-zinc-500 mt-0.5">
            {loading
              ? "Fetching your order history"
              : orders.length === 0
                ? "Track deliveries, download invoices, and request returns here."
                : activeCount > 0
                  ? `${activeCount} ${activeCount === 1 ? "order is" : "orders are"} on the way to you`
                  : "All your orders have been delivered"}
          </p>
        </div>
        {!loading && orders.length > 0 && (
          <span className="text-xs font-medium text-zinc-400">{orders.length} {orders.length === 1 ? "order" : "orders"}</span>
        )}
      </div>

      {/* ── Tabs + search ── */}
      {!loading && orders.length > 0 && (
        <div className="flex flex-col lg:flex-row gap-3 lg:items-center lg:justify-between">
          <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-1 px-1 pb-0.5" role="tablist" aria-label="Filter orders">
            {TABS.filter((t) => t.key === "all" || tabCounts[t.key] > 0).map((t) => {
              const active = activeTab === t.key;
              return (
                <button
                  key={t.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(t.key)}
                  className={`shrink-0 inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-[13px] font-semibold border transition-all ${
                    active
                      ? "bg-primary text-white border-primary shadow-[0_6px_16px_rgba(90,65,63,0.18)]"
                      : "bg-white text-zinc-600 border-zinc-200 hover:border-primary/30 hover:text-primary"
                  }`}
                >
                  {t.label}
                  <span className={`text-[11px] ${active ? "text-white/75" : "text-zinc-400"}`}>{tabCounts[t.key]}</span>
                </button>
              );
            })}
          </div>
          <div className="relative w-full lg:w-72">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400" aria-hidden="true" />
            <input
              type="search"
              placeholder="Order number or product"
              aria-label="Search orders"
              className="w-full pl-10 pr-9 py-2.5 bg-white border border-zinc-200 rounded-full text-sm text-zinc-800 placeholder:text-zinc-400 focus:outline-none focus:border-primary/40 focus:ring-2 focus:ring-primary/10 transition-all"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            {searchQuery && (
              <button type="button" onClick={() => setSearchQuery("")} aria-label="Clear search" className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700">
                <X size={15} />
              </button>
            )}
          </div>
        </div>
      )}

      {/* ── Orders ── */}
      <div className="space-y-4">
        {loading && [0, 1, 2].map((i) => <OrderCardSkeleton key={i} />)}

        {!loading && visibleOrders.map((order) => (
          <OrderCard
            key={order.id}
            order={order}
            existingReturn={returnsByOrder[order.id]}
            onDownloadInvoice={handleDownloadInvoice}
            downloading={downloadingId === order.id}
          />
        ))}

        {!loading && orders.length > 0 && visibleOrders.length === 0 && (
          <div className="py-12 text-center bg-white rounded-2xl border border-dashed border-zinc-200">
            <p className="text-sm font-semibold text-zinc-800">No orders match this view</p>
            <p className="text-sm text-zinc-500 mt-1">Try another tab or search term.</p>
            <button
              type="button"
              onClick={() => { setActiveTab("all"); setSearchQuery(""); }}
              className="mt-4 text-xs font-semibold text-primary hover:underline"
            >
              Show all orders
            </button>
          </div>
        )}

        {/* ── Empty state ── */}
        {!loading && orders.length === 0 && (
          <div className="py-16 md:py-20 text-center bg-white rounded-2xl border border-dashed border-zinc-200">
            <div className="size-16 bg-secondary text-primary rounded-2xl flex items-center justify-center mx-auto">
              <ShoppingBag size={28} />
            </div>
            <h3 className="font-abhaya text-2xl md:text-3xl font-bold text-primary mt-5">Find your first piece</h3>
            <p className="text-sm text-zinc-500 max-w-sm mx-auto mt-2 leading-relaxed">
              Once you place an order, you can track it, download its invoice, and request returns right here.
            </p>
            <Link
              prefetch={false}
              href="/collections/jewelry"
              className="inline-flex mt-6 px-8 py-3.5 bg-primary text-white text-xs font-semibold uppercase tracking-[0.15em] rounded-xl shadow-[0_10px_24px_rgba(90,65,63,0.2)] hover:opacity-95 transition-opacity"
            >
              Explore jewellery
            </Link>
          </div>
        )}
      </div>

      {/* ── Help strip ── */}
      {!loading && orders.length > 0 && (
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-secondary/60 border border-primary/10 rounded-2xl px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="size-10 rounded-xl bg-white text-primary flex items-center justify-center shrink-0">
              <Truck size={18} />
            </div>
            <div>
              <p className="text-sm font-semibold text-zinc-900">Questions about an order?</p>
              <p className="text-xs text-zinc-600">Our team replies on WhatsApp, usually within minutes.</p>
            </div>
          </div>
          <div className="flex gap-2 w-full sm:w-auto">
            <a href="https://wa.me/+917304029488" target="_blank" rel="noopener noreferrer" className="flex-1 sm:flex-none text-center px-4 py-2 rounded-xl bg-primary text-white text-xs font-semibold hover:opacity-95">
              Chat with us
            </a>
            <Link prefetch={false} href="/collections/jewelry" className="flex-1 sm:flex-none text-center px-4 py-2 rounded-xl border border-primary/25 text-primary text-xs font-semibold hover:bg-white">
              Continue shopping
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
