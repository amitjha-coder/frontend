"use client";

import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import { useSelector } from "react-redux";
import { selectUser } from "@/redux/features/user/userSlice";
import {
  pushPromoClick,
  pushPurchase,
  pushPaymentFailure,
  pushDgrpEvent,
  formatGtmPrice,
} from "@/lib/gtm";
import {
  fetchUserDgrpPlans,
  createDgrpInstallmentOrder,
  verifyDgrpInstallmentPayment,
  calculateDgrpPreclose,
  createDgrpPrecloseOrder,
  verifyDgrpPreclosePayment,
} from "@/lib/api";
import {
  Coins,
  ShieldCheck,
  TrendingUp,
  TrendingDown,
  ChevronDown,
  ChevronUp,
  CreditCard,
  Calendar,
  CheckCircle2,
  Clock,
  Loader2,
  AlertCircle,
  XCircle,
  X,
  ArrowRight,
  Minus,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { toast } from "react-toastify";

function loadRazorpayScript() {
  return new Promise((resolve) => {
    if (typeof window === "undefined") return resolve(false);
    if (window.Razorpay) return resolve(true);

    const existing = document.querySelector(
      'script[src="https://checkout.razorpay.com/v1/checkout.js"]'
    );
    if (existing) {
      existing.addEventListener("load", () => resolve(true));
      existing.addEventListener("error", () => resolve(false));
      return;
    }

    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

function fmtDate(str) {
  if (!str) return "—";
  const d = new Date(str);
  if (isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

function fmtOrdinalDate(str) {
  if (!str) return "—";
  const d = new Date(str);
  if (isNaN(d.getTime())) return "—";
  const day = d.getDate();
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sept", "Oct", "Nov", "Dec"];
  const month = months[d.getMonth()];
  const year = d.getFullYear();
  const j = day % 10;
  const k = day % 100;
  let suffix = "th";
  if (j === 1 && k !== 11) suffix = "st";
  else if (j === 2 && k !== 12) suffix = "nd";
  else if (j === 3 && k !== 13) suffix = "rd";
  return `${day}${suffix} ${month} ${year}`;
}

function fmtNextPaymentDate(str) {
  if (!str) return "";
  const d = new Date(str);
  if (isNaN(d.getTime())) return "";
  const day = d.getDate();
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sept", "Oct", "Nov", "Dec"];
  const month = months[d.getMonth()];
  const year = d.getFullYear();
  return `${day} ${month} ${year}`;
}

function fmtPrice(val) {
  if (val === null || val === undefined) return "0";
  return Number(val).toLocaleString("en-IN");
}

/**
 * Sends "dgrp plan viewed" to WebEngage (through GTM's promoClick, like "dgrp preclose opened")
 * when the customer opens one of their DGRP plans: from "View Plan" (view_plan_button) or
 * from a plan link such as the one in reminders (plan_link). The plan fields use the backend's
 * DGRP event names (lucira-backend lib/dgrpEvents.js), so WebEngage sees one set of attributes.
 */
function pushDgrpPlanViewed(plan, openedFrom) {
  const fin = plan?.financials || {};
  const product = plan?.product || {};
  const monthly = (plan?.installments || []).filter((ins) => Number(ins.installment_number) > 0);
  const nextDue = monthly.find((ins) => ins.status === "pending") || null;
  const isoDate = (value) => {
    const d = value ? new Date(value) : null;
    return d && !Number.isNaN(d.getTime()) ? d.toISOString() : null;
  };

  pushPromoClick({
    creative_name: "dgrp plan viewed",
    location_id: "account_dgrp",
    promo_id: plan?.plan_code || String(plan?._id || ""),
    promo_name: "View Plan",
    promo_position: openedFrom,
    plan_code: plan?.plan_code || "",
    plan_id: String(plan?._id || ""),
    plan_status: fin.status || "",
    shopify_order_name: plan?.shopify_order_name || "",
    product_title: product.title || "",
    product_sku: product.sku || "",
    metal_purity: product.metal_purity || "",
    price: Number(fin.original_product_price || 0),
    locked_gold_rate: Number(fin.locked_gold_rate || 0),
    monthly_installment: Number(fin.monthly_installment || 0),
    tenure_months: Number(fin.installment_tenure_months || 0),
    total_paid: Number(fin.total_paid || 0),
    amount_pending: Number(fin.amount_pending || 0),
    installments_total: monthly.length,
    installments_paid: monthly.filter((ins) => ins.status === "paid").length,
    next_due_date: nextDue ? isoDate(nextDue.due_date) : null,
    next_due_amount: nextDue ? Number(nextDue.amount || 0) : null,
  });
}

/**
 * Arrow beside today's gold rate: up, down or flat against the plan's locked rate.
 * A fall is the customer's saving (green), unless the plan has defaulted, where only
 * the higher rate counts; a rise costs a defaulter more (red) and is covered by the
 * lock for everyone else (brand brown, as in the DGRP drawer).
 */
function RateTrend({ today, locked, defaulter }) {
  const todayRate = Number(today) || 0;
  const lockedRate = Number(locked) || 0;
  if (!todayRate || !lockedRate) return null;

  const diff = Math.round(todayRate - lockedRate);
  if (diff === 0) {
    return (
      <span
        title="Today's rate is the same as your locked rate"
        className="inline-flex items-center gap-1 text-[11px] font-semibold text-zinc-500"
      >
        <Minus size={14} className="shrink-0" aria-hidden="true" />
        Same
      </span>
    );
  }

  const rising = diff > 0;
  const Icon = rising ? TrendingUp : TrendingDown;
  const tone = rising
    ? defaulter
      ? "text-red-600"
      : "text-[#5A413F]"
    : defaulter
      ? "text-zinc-500"
      : "text-emerald-600";
  return (
    <span
      title={`Today's rate is ₹${fmtPrice(Math.abs(diff))}/gm ${rising ? "higher" : "lower"} than your locked rate`}
      className={`inline-flex items-center gap-1 text-[11px] font-semibold ${tone}`}
    >
      <Icon size={14} className="shrink-0" aria-hidden="true" />
      ₹{fmtPrice(Math.abs(diff))} {rising ? "higher" : "lower"}
    </span>
  );
}

function getProductSpecsLine(product) {
  if (!product) return "14K yellow gold · Lab-Grown diamond";
  if (product.specs_line) return product.specs_line;

  const parts = [];
  if (product.diamond_carat) parts.push(`${product.diamond_carat} ct`);
  if (product.diamond_clarity) parts.push(`${product.diamond_clarity} Clarity`);
  if (product.diamond_color) parts.push(`${product.diamond_color} Color`);

  const goldParts = [];
  if (product.metal_purity) goldParts.push(product.metal_purity);
  if (product.metal_color) goldParts.push(product.metal_color.toLowerCase());
  if (goldParts.length > 0) parts.push(goldParts.join(" "));

  if (product.metal_weight) parts.push(`${product.metal_weight} g`);
  if (product.diamond_shape) parts.push(product.diamond_shape);
  parts.push(product.diamond_type || "Lab-Grown diamond");

  return parts.length > 0 ? parts.join(" · ") : "14K yellow gold · Lab-Grown diamond";
}

function getInstallmentLabel(ins) {
  if (ins.label) {
    return ins.label.replace(/Installment/i, "Instalment");
  }
  if (ins.installment_number === 0) return "10% Advance";
  const num = ins.installment_number;
  const j = num % 10;
  const k = num % 100;
  let suffix = "th";
  if (j === 1 && k !== 11) suffix = "st";
  else if (j === 2 && k !== 12) suffix = "nd";
  else if (j === 3 && k !== 13) suffix = "rd";
  return `${num}${suffix} Instalment`;
}

const SUPPORT_WHATSAPP_NUMBER = "+917304464910";

function buildCancelWhatsAppUrl(plan) {
  const details = [
    plan?.plan_code ? `Plan Code: ${plan.plan_code}` : null,
    plan?.shopify_order_name ? `Order: ${plan.shopify_order_name}` : null,
    plan?.product?.title ? `Product: ${plan.product.title}` : null,
  ]
    .filter(Boolean)
    .join(", ");

  const message = details
    ? `Hi Lucira team, I would like to request cancellation of my DGRP (Double Gold Rate Protection) plan (${details}).`
    : "Hi Lucira team, I would like to request cancellation of my DGRP (Double Gold Rate Protection) plan.";

  return `https://api.whatsapp.com/send/?phone=${encodeURIComponent(SUPPORT_WHATSAPP_NUMBER)}&text=${encodeURIComponent(message)}&type=phone_number&app_absent=0`;
}

export default function DigiGoldPage() {
  const user = useSelector(selectUser);

  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [currentGoldRate, setCurrentGoldRate] = useState(null); // never a made-up rate
  const [expandedPlanId, setExpandedPlanId] = useState(null);

  // One "plan viewed" event per plan per visit: toggling View/Hide, or the plans reloading
  // after a payment (which reopens a ?plan= plan), does not send it again.
  const viewedPlanKeysRef = useRef(new Set());
  const trackPlanViewed = useCallback((plan, openedFrom) => {
    const key = String(plan?._id || plan?.id || plan?.plan_code || "");
    if (!key || viewedPlanKeysRef.current.has(key)) return;
    viewedPlanKeysRef.current.add(key);
    try {
      pushDgrpPlanViewed(plan, openedFrom);
    } catch (e) {
      console.warn("[DGRP] plan viewed promoClick push failed:", e);
    }
  }, []);

  // Pre-close Modal state
  const [precloseModalOpen, setPrecloseModalOpen] = useState(false);
  const [precloseData, setPrecloseData] = useState(null);
  const [precloseLoading, setPrecloseLoading] = useState(false);
  const [payingInstallmentNumber, setPayingInstallmentNumber] = useState(null);
  const [isRazorpayOpen, setIsRazorpayOpen] = useState(false);

  // Cancellation Policy Modal state
  const [cancelModalPlan, setCancelModalPlan] = useState(null);
  const [cancelModalOpenedAt, setCancelModalOpenedAt] = useState(0);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Prevent Radix body pointer-events lock when Razorpay opens
  useEffect(() => {
    if (!isRazorpayOpen) return;

    const originalPointerEvents = document.body.style.pointerEvents;
    document.body.style.pointerEvents = "auto";

    const fixInterval = setInterval(() => {
      if (document.body.style.pointerEvents === "none") {
        document.body.style.pointerEvents = "auto";
      }
      const rzpContainer = document.querySelector(".razorpay-container");
      if (rzpContainer) {
        rzpContainer.style.pointerEvents = "auto";
        rzpContainer.style.zIndex = "2147483647";
      }
    }, 100);

    return () => {
      clearInterval(fixInterval);
      document.body.style.pointerEvents = originalPointerEvents || "";
    };
  }, [isRazorpayOpen]);

  const [statusFilter, setStatusFilter] = useState("all");

  const loadPlans = useCallback(async () => {
    if (!user) {
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      const params = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
      const queryPlan = params?.get("plan") || "";

      const res = await fetchUserDgrpPlans({
        mobile: user.phone || user.mobile || "",
        email: user.email || "",
        user_id: user.id || "",
        plan: queryPlan,
      });

      if (res?.plans) {
        setPlans(res.plans);
        setNowMs(Date.now());
        if (res.current_gold_rate_24k) {
          setCurrentGoldRate(res.current_gold_rate_24k);
        }
        if (queryPlan && res.plans.length > 0) {
          const cleanQ = queryPlan.replace('#', '');
          const matched = res.plans.find(
            (p) =>
              p.plan_code === queryPlan ||
              p._id === queryPlan ||
              String(p.shopify_order_name || '').replace('#', '') === cleanQ ||
              String(p.shopify_order_number || '').replace('#', '') === cleanQ
          );
          if (matched) {
            setExpandedPlanId(matched._id);
            trackPlanViewed(matched, "plan_link");
          }
        }
      }
    } catch (err) {
      console.error("Failed to load DGRP plans:", err);
      // e.g. "Please sign in again to continue" when the login token is no longer valid
      toast.error(err?.message || "Failed to load your DGRP plans");
    } finally {
      setLoading(false);
    }
  }, [user, trackPlanViewed]);

  const filteredPlans = useMemo(() => {
    if (statusFilter === "all") return plans;
    if (statusFilter === "cancelled") {
      return plans.filter((p) => p.financials?.status === "cancelled" || p.cancellation?.is_cancelled);
    }
    if (statusFilter === "pre_closed") {
      return plans.filter((p) => p.financials?.status === "pre_closed" && !p.cancellation?.is_cancelled);
    }
    if (statusFilter === "active") {
      return plans.filter((p) => p.financials?.status === "active" && !p.cancellation?.is_cancelled);
    }
    return plans.filter((p) => p.financials?.status === statusFilter);
  }, [plans, statusFilter]);

  const counts = useMemo(() => {
    const total = plans.length;
    const cancelled = plans.filter((p) => p.financials?.status === "cancelled" || p.cancellation?.is_cancelled).length;
    const preclosed = plans.filter((p) => p.financials?.status === "pre_closed" && !p.cancellation?.is_cancelled).length;
    const active = plans.filter((p) => p.financials?.status === "active" && !p.cancellation?.is_cancelled).length;
    return { total, active, preclosed, cancelled };
  }, [plans]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadPlans();
  }, [loadPlans]);

  // Handle Monthly Installment Payment via Razorpay
  const handlePayInstallment = async (plan, installment) => {
    try {
      setPayingInstallmentNumber(installment.installment_number);
      const isScriptLoaded = await loadRazorpayScript();
      if (!isScriptLoaded || !window.Razorpay) {
        throw new Error("Payment gateway is loading, please try again in a moment.");
      }

      const orderData = await createDgrpInstallmentOrder({
        plan_id: plan._id,
        installment_number: installment.installment_number,
      });

      if (!orderData || !orderData.orderId) {
        throw new Error(orderData?.error || orderData?.message || "Failed to create installment order");
      }

      const options = {
        key: orderData.key,
        // Checkout closes after 15 min: a quote is not held open (backend also expires it at 30).
        timeout: 900,
        amount: orderData.amount,
        currency: "INR",
        name: "Lucira Jewelry",
        description: `Installment #${installment.installment_number} for ${plan.product?.title?.slice(0, 25)}`,
        order_id: orderData.orderId,
        prefill: {
          name: `${user?.firstName || ""} ${user?.lastName || ""}`.trim(),
          email: user?.email || "",
          contact: user?.phone || user?.mobile || "",
        },
        theme: { color: "#5A413F" },
        handler: async function (response) {
          setIsRazorpayOpen(false);
          try {
            const verifyRes = await verifyDgrpInstallmentPayment({
              plan_id: plan._id,
              installment_number: installment.installment_number,
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
            });

            if (verifyRes?.success) {
              try {
                const paidAmt = formatGtmPrice(installment.amount || (orderData.amount ? orderData.amount / 100 : 0));
                pushPurchase({
                  transaction_id: response.razorpay_payment_id || response.razorpay_order_id || "",
                  currency: "INR",
                  value: paidAmt,
                  payment_type: "DGRP Installment",
                  order_type: "dgrp_installment",
                  items: [
                    {
                      item_id: String(plan.product?.sku || plan._id || ""),
                      item_name: plan.product?.title || `DGRP Plan ${plan.plan_code || ""}`,
                      price: paidAmt,
                      quantity: 1,
                      item_category: "DGRP Installment",
                    },
                  ],
                });
                pushDgrpEvent("dgrp_installment_paid", {
                  plan_id: String(plan._id || ""),
                  plan_code: plan.plan_code || "",
                  installment_number: Number(installment.installment_number || 0),
                  amount: paidAmt,
                  razorpay_payment_id: response.razorpay_payment_id || "",
                });
              } catch (gtmErr) {
                console.warn("[DGRP] installment GTM push failed:", gtmErr);
              }
              toast.success("Installment paid successfully!");
              await loadPlans();
            } else {
              throw new Error(verifyRes?.error || "Failed to verify installment");
            }
          } catch (e) {
            console.error(e);
            toast.error(e.message || "Verification failed");
          } finally {
            setPayingInstallmentNumber(null);
          }
        },
        modal: {
          ondismiss: () => {
            setIsRazorpayOpen(false);
            setPayingInstallmentNumber(null);
          },
          confirm_close: false,
          escape: true,
          backdropclose: true,
        },
      };

      const rzp = new window.Razorpay(options);
      rzp.on("payment.failed", function (response) {
        try {
          pushPaymentFailure({
            currency: "INR",
            value: formatGtmPrice(installment.amount || (orderData.amount ? orderData.amount / 100 : 0)),
            payment_type: "DGRP Installment",
            order_id: plan.plan_code || String(plan._id || ""),
            error_code: response.error?.code || "",
            error_description: response.error?.description || "Payment failed",
          });
        } catch {}
        toast.error(response.error?.description || "Payment failed");
        setIsRazorpayOpen(false);
        setPayingInstallmentNumber(null);
      });
      setIsRazorpayOpen(true);
      rzp.open();
    } catch (err) {
      console.error(err);
      toast.error(err.message || "Failed to initiate installment payment");
      setIsRazorpayOpen(false);
      setPayingInstallmentNumber(null);
    }
  };

  // Open Pre-close Modal
  const handleOpenPreclose = async (plan) => {
    try {
      pushPromoClick({
        creative_name: "dgrp preclose opened",
        location_id: "account_dgrp",
        promo_id: plan.plan_code || String(plan._id || ""),
        promo_name: "Pre-close Plan",
      });
      setPrecloseData(null);
      setPrecloseLoading(true);
      setPrecloseModalOpen(true);
      const data = await calculateDgrpPreclose(plan._id);
      // apiFetch returns (not throws) "not found" answers: never open the popup on an error payload.
      if (!data || data.error) throw new Error(data?.error || "Could not calculate pre-closure");
      setPrecloseData({ ...data, plan });
    } catch (err) {
      console.error(err);
      toast.error(err?.message || "Failed to calculate pre-closure details");
      setPrecloseModalOpen(false);
    } finally {
      setPrecloseLoading(false);
    }
  };

  // Execute Pre-close Payment via Razorpay
  const handleExecutePreclose = async () => {
    if (!precloseData || !precloseData.plan) return;

    try {
      setPrecloseLoading(true);
      const isScriptLoaded = await loadRazorpayScript();
      if (!isScriptLoaded || !window.Razorpay) {
        throw new Error("Payment gateway is loading, please try again.");
      }

      const orderData = await createDgrpPrecloseOrder(precloseData.plan._id);
      if (!orderData || !orderData.orderId) {
        throw new Error(orderData?.error || orderData?.message || "Failed to initialize pre-closure payment");
      }

      const options = {
        key: orderData.key,
        // Checkout closes after 15 min: a quote is not held open (backend also expires it at 30).
        timeout: 900,
        amount: orderData.amount,
        currency: "INR",
        name: "Lucira Jewelry",
        description: `Pre-close Plan: ${precloseData.plan.plan_code}`,
        order_id: orderData.orderId,
        prefill: {
          name: `${user?.firstName || ""} ${user?.lastName || ""}`.trim(),
          email: user?.email || "",
          contact: user?.phone || user?.mobile || "",
        },
        theme: { color: "#5A413F" },
        handler: async function (response) {
          setIsRazorpayOpen(false);
          try {
            const verifyRes = await verifyDgrpPreclosePayment({
              plan_id: precloseData.plan._id,
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
              gold_savings: precloseData.gold_savings,
              amount_paid: precloseData.pending_preclose_amount,
            });

            if (verifyRes?.success) {
              try {
                const paidAmt = formatGtmPrice(precloseData.pending_preclose_amount || (orderData.amount ? orderData.amount / 100 : 0));
                pushPurchase({
                  transaction_id: response.razorpay_payment_id || response.razorpay_order_id || "",
                  currency: "INR",
                  value: paidAmt,
                  payment_type: "DGRP Pre-close",
                  order_type: "dgrp_preclose",
                  items: [
                    {
                      item_id: String(precloseData.plan.product?.sku || precloseData.plan._id || ""),
                      item_name: precloseData.plan.product?.title || `DGRP Plan ${precloseData.plan.plan_code || ""}`,
                      price: paidAmt,
                      quantity: 1,
                      item_category: "DGRP Pre-close",
                    },
                  ],
                });
                pushDgrpEvent("dgrp_preclose_complete", {
                  plan_id: String(precloseData.plan._id || ""),
                  plan_code: precloseData.plan.plan_code || "",
                  amount_paid: paidAmt,
                  gold_savings: formatGtmPrice(precloseData.gold_savings || 0),
                  razorpay_payment_id: response.razorpay_payment_id || "",
                });
              } catch (gtmErr) {
                console.warn("[DGRP] preclose GTM push failed:", gtmErr);
              }
              toast.success(
                precloseData.is_defaulter
                  ? "Plan successfully pre-closed!"
                  : "Plan successfully pre-closed at lowest gold rate!"
              );
              setPrecloseModalOpen(false);
              await loadPlans();
            } else {
              throw new Error(verifyRes?.error || "Pre-closure verification failed");
            }
          } catch (e) {
            console.error(e);
            toast.error(e.message || "Pre-closure verification failed");
          } finally {
            setPrecloseLoading(false);
          }
        },
        modal: {
          ondismiss: () => {
            setIsRazorpayOpen(false);
            setPrecloseLoading(false);
          },
          confirm_close: false,
          escape: true,
          backdropclose: true,
        },
      };

      const rzp = new window.Razorpay(options);
      rzp.on("payment.failed", function (response) {
        toast.error(response.error?.description || "Payment failed");
        setIsRazorpayOpen(false);
        setPrecloseLoading(false);
      });
      setIsRazorpayOpen(true);
      rzp.open();
    } catch (err) {
      console.error(err);
      toast.error(err.message || "Failed to process pre-closure");
      setIsRazorpayOpen(false);
      setPrecloseLoading(false);
    }
  };

  return (
    <div className="space-y-8 animate-in fade-in duration-300 pb-16">
      <style dangerouslySetInnerHTML={{ __html: `
        /* Razorpay Popup & Close Button Interaction Fix */
        .razorpay-container,
        .razorpay-backdrop,
        iframe.razorpay-checkout-frame,
        iframe[name^="rzp_"] {
          pointer-events: auto !important;
          z-index: 2147483647 !important;
        }

        .razorpay-container * {
          pointer-events: auto !important;
        }

        body:has(.razorpay-container) {
          pointer-events: auto !important;
        }
      ` }} />
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-zinc-100 pb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-zinc-900 font-serif">
            Double Gold Rate Protection
          </h1>
          <p className="text-xs sm:text-sm text-zinc-500 font-medium mt-1">
            DGRP Gold Rate Protection Plans &amp; Installments
          </p>
        </div>

        {/* Live Gold Rate Chip */}
        <div className="flex items-center gap-3 rounded-2xl bg-[#FAF2EB] px-4 py-2.5 border border-[#EBD8C8] self-start sm:self-auto">
          <div className="flex size-8 items-center justify-center rounded-full bg-[#5A413F] text-amber-300">
            <Coins size={16} />
          </div>
          <div>
            <span className="block text-[10px] font-bold text-zinc-500 uppercase tracking-wider">
              Today&apos;s 24KT Gold Rate
            </span>
            <span className="text-sm font-bold text-[#5A413F]">
              {currentGoldRate
                ? `₹${fmtPrice(currentGoldRate > 35000 ? Math.round(currentGoldRate / 10) : currentGoldRate)}/gm`
                : "—"}
            </span>
          </div>
        </div>
      </div>

      {/* Loading State */}
      {loading ? (
        <div className="flex flex-col items-center justify-center py-20 gap-3">
          <Loader2 className="animate-spin text-[#5A413F]" size={36} />
          <p className="text-xs font-bold uppercase tracking-widest text-zinc-400">
            Loading your Double Gold Rate Protection plans...
          </p>
        </div>
      ) : plans.length === 0 ? (
        /* Empty State (No Plans at all) */
        <div className="rounded-3xl border border-dashed border-zinc-200 bg-zinc-50/50 p-12 text-center space-y-4">
          <div className="mx-auto flex size-16 items-center justify-center rounded-full bg-[#FAF2EB] text-[#5A413F]">
            <Coins size={32} />
          </div>
          <div className="space-y-1">
            <h3 className="text-base font-bold text-zinc-900">No DGRP Plans Found</h3>
            <p className="text-xs text-zinc-500 max-w-sm mx-auto">
              Lock today&apos;s gold rate with only a 10% down payment and unlock luxury with 3 or 6 months easy installments.
            </p>
          </div>
          <Button asChild className="h-11 px-8 rounded-xl bg-[#5A413F] text-white font-bold uppercase tracking-wider hover:bg-[#463231]">
            <Link href="/collections/all">Explore Jewelry</Link>
          </Button>
        </div>
      ) : (
        /* Plans Container with Status Tabs */
        <div className="space-y-6">
          {/* Status Tabs */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {[
              { id: "all", label: `All Plans (${counts.total})` },
              { id: "active", label: `Active (${counts.active})` },
              { id: "cancelled", label: `Cancelled (${counts.cancelled})` },
              { id: "pre_closed", label: `Pre-Closed (${counts.preclosed})` },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setStatusFilter(tab.id)}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                  statusFilter === tab.id
                    ? "bg-[#5A413F] text-white shadow-xs"
                    : "bg-white text-zinc-500 border border-zinc-200 hover:bg-zinc-50 hover:text-zinc-900"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {filteredPlans.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-zinc-200 bg-white p-10 text-center space-y-2">
              <p className="text-sm font-bold text-zinc-700">No {statusFilter} plans found</p>
              <p className="text-xs text-zinc-400">Try selecting another filter above.</p>
            </div>
          ) : (
            filteredPlans.map((plan) => {
              const planKey = String(plan._id || plan.id || plan.plan_code);
              const isExpanded = String(expandedPlanId) === planKey;
              const liveMetrics = plan.live_metrics || {};
              const rawLockedRate = Number(liveMetrics.locked_gold_rate || plan.financials?.locked_gold_rate) || 0;
              // Today's rate for this plan's purity (from the backend). No fallback to the 24k rate:
              // comparing a 14KT lock with a 24k rate would show a wrong benefit.
              const rawTodayRate = Number(liveMetrics.today_gold_rate) || 0;

              // Normalize rates to per-gram if stored as 10g rate (> 35000)
              const lockedRate = rawLockedRate > 35000 ? Math.round(rawLockedRate / 10) : rawLockedRate;
              const todayRate = rawTodayRate > 35000 ? Math.round(rawTodayRate / 10) : rawTodayRate;
              const isPlanDefaulted = Boolean(
                plan.is_defaulter ||
                liveMetrics.is_defaulter ||
                (plan.installments || []).some((ins) => Number(ins.installment_number) >= 1 && ins.is_defaulter)
              );
              const overdueCount = Number(
                plan.default_summary?.overdue_count ??
                liveMetrics.overdue_count ??
                0
              );
              // Pre-closing lower-rate benefit applies only when gold fell AND the plan is not a defaulter.
              const benefit = !isPlanDefaulted && lockedRate && todayRate && todayRate < lockedRate
                ? lockedRate - todayRate
                : 0;

              const productValue = Number(plan.financials?.original_product_price || 0);
              const amountPaid = Number(plan.financials?.total_paid || 0);
              const currentBalance = Number(plan.financials?.amount_pending ?? Math.max(0, productValue - amountPaid));
              const isCancelled =
                plan.financials?.status === "cancelled" ||
                Boolean(plan.cancellation?.is_cancelled);
              // Fully paid (installments done or pre-closed), or already dispatched / delivered.
              const isCompleted = ["completed", "pre_closed", "dispatched", "delivered"].includes(plan.financials?.status);
              // Progress uses base principal settled (not surcharges) so defaulter surcharges never show 100% early.
              const principalPaid = Math.max(0, productValue - currentBalance);
              const completedPct = isCompleted
                ? 100
                : Math.min(100, Math.max(0, Math.round((principalPaid / (productValue || 1)) * 100)));

              const unpaidInstallments = (plan.installments || []).filter(
                (i) =>
                  String(i.status || "").toLowerCase() !== "paid" &&
                  String(i.status || "").toLowerCase() !== "pre_closed" &&
                  String(i.status || "").toLowerCase() !== "cancelled"
              );
              const nextIns = unpaidInstallments[0];
              const nextPaymentDateStr = !isCancelled && nextIns ? fmtNextPaymentDate(nextIns.due_date) : "";

              const statusBadge = isCancelled ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-red-50 text-red-600 border border-red-200 whitespace-nowrap">
                  <span className="size-1.5 rounded-full bg-red-500" />
                  Cancelled
                </span>
              ) : plan.financials?.status === "pre_closed" ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-purple-50 text-purple-700 border border-purple-200 whitespace-nowrap">
                  <span className="size-1.5 rounded-full bg-purple-500" />
                  Pre-Closed
                </span>
              ) : plan.financials?.status === "dispatched" || plan.financials?.status === "delivered" ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-blue-50 text-blue-700 border border-blue-200 whitespace-nowrap">
                  <span className="size-1.5 rounded-full bg-blue-500" />
                  {plan.financials?.status === "delivered" ? "Delivered" : "Dispatched"}
                </span>
              ) : plan.financials?.status === "completed" ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap">
                  <span className="size-1.5 rounded-full bg-emerald-500" />
                  Completed
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap">
                  <span className="size-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  Active Plan
                </span>
              );

              const productThumbnail = plan.product?.image ? (
                <Image
                  src={plan.product.image}
                  alt={plan.product.title || "Product"}
                  fill
                  className="object-contain p-1.5 sm:p-2 mix-blend-multiply"
                  unoptimized
                />
              ) : (
                <div className="flex flex-col items-center justify-center text-zinc-300 gap-1.5">
                  <Coins size={24} className="sm:size-8" />
                  <span className="text-[10px] font-medium text-zinc-400">Jewelry</span>
                </div>
              );

              return (
                <div
                  key={plan._id}
                  className={`bg-white rounded-2xl border p-4 sm:p-6 transition-all duration-200 shadow-sm ${
                    isCancelled ? "border-red-100 bg-red-50/10" : "border-zinc-200"
                  }`}
                >
                  {/* ── Top Section (Frame 1437258052) ── */}
                  <div className="flex flex-col md:flex-row gap-4 md:gap-6 items-start">
                    {/* Desktop: Square Product Image */}
                    <div className="hidden md:flex relative md:w-40 md:h-40 aspect-square shrink-0 rounded-xl bg-[#FBF8F7] border border-zinc-100 items-center justify-center p-3 overflow-hidden">
                      {productThumbnail}
                    </div>

                    {/* Right: Details & Action Row */}
                    <div className="flex-1 min-w-0 w-full flex flex-col justify-between self-stretch">
                      <div className="flex gap-3.5 items-start md:block">
                        {/* Mobile/Tablet: Compact Thumbnail inline with title */}
                        <div className="md:hidden relative size-20 sm:size-24 aspect-square shrink-0 rounded-xl bg-[#FBF8F7] border border-zinc-100 flex items-center justify-center p-2 overflow-hidden">
                          {productThumbnail}
                        </div>

                        <div className="flex-1 min-w-0">
                          {/* Status & Order Badges */}
                          <div className="flex flex-wrap items-center justify-between gap-1.5 sm:gap-2 mb-1.5 sm:mb-2">
                            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 min-w-0">
                              {plan.shopify_order_name && (
                                <span className="text-[10px] sm:text-xs font-bold text-zinc-600 bg-zinc-100 px-2 sm:px-2.5 py-0.5 rounded-full border border-zinc-200">
                                  Order {plan.shopify_order_name}
                                </span>
                              )}
                              <span className="text-[10px] font-mono text-zinc-400 truncate">
                                {plan.plan_code}
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5">
                              {isPlanDefaulted && !isCancelled && !isCompleted && (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-red-50 text-red-600 border border-red-200 whitespace-nowrap">
                                  {overdueCount > 1 ? `Defaulter · ${overdueCount} Overdue` : "Defaulter"}
                                </span>
                              )}
                              {!isPlanDefaulted && overdueCount > 0 && !isCancelled && !isCompleted && (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-amber-50 text-amber-700 border border-amber-200 whitespace-nowrap">
                                  {overdueCount} In Grace
                                </span>
                              )}
                              {statusBadge}
                            </div>
                          </div>

                          {/* Product Title */}
                          <h3 className="text-sm sm:text-base font-bold text-zinc-900 leading-snug">
                            {plan.product?.title || "Jewelry Piece"}
                          </h3>

                          {/* Specs Subtitle */}
                          <p className="text-[11px] sm:text-xs text-zinc-400 font-normal mt-0.5 leading-relaxed">
                            {getProductSpecsLine(plan.product)}
                          </p>
                        </div>
                      </div>

                      {/* 3 Rates Row */}
                      <div className="grid grid-cols-3 gap-2 sm:gap-6 my-3.5 sm:my-5 rounded-xl sm:rounded-none bg-[#FAF9F8] sm:bg-transparent p-2.5 sm:p-0 border border-zinc-100 sm:border-0">
                        <div>
                          <span className="block text-[10.5px] sm:text-xs text-zinc-500 font-normal">
                            <span className="sm:hidden">Locked Rate</span>
                            <span className="hidden sm:inline">Locked Gold Rate</span>
                          </span>
                          <span className="block text-sm sm:text-lg md:text-xl font-bold text-zinc-900 mt-0.5 sm:mt-1 tabular-nums">
                            ₹{fmtPrice(Math.round(lockedRate))}/gm
                          </span>
                        </div>

                        <div className="text-center sm:text-left">
                          <span className="block text-[10.5px] sm:text-xs text-zinc-500 font-normal">
                            <span className="sm:hidden">Today&apos;s Rate</span>
                            <span className="hidden sm:inline">Today&apos;s Gold Rate</span>
                          </span>
                          <span className="block text-sm sm:text-lg md:text-xl font-bold text-zinc-900 mt-0.5 sm:mt-1 tabular-nums">
                            {todayRate ? `₹${fmtPrice(Math.round(todayRate))}/gm` : "—"}
                          </span>
                        </div>

                        <div className="text-right sm:text-left">
                          <span className="block text-[10.5px] sm:text-xs text-zinc-500 font-normal">
                            <span className="sm:hidden">{isPlanDefaulted ? "Lower-Rate Benefit" : "Pre-close Benefit"}</span>
                            <span className="hidden sm:inline">{isPlanDefaulted ? "Lower-Rate Benefit" : "Benefit if Pre Closed Today"}</span>
                          </span>
                          {isPlanDefaulted && !isCancelled && !isCompleted ? (
                            <span className="block text-xs sm:text-sm font-bold text-red-600 mt-1">
                              Not eligible (Defaulter)
                            </span>
                          ) : (
                            <span className="block text-sm sm:text-lg md:text-xl font-bold text-[#16A34A] mt-0.5 sm:mt-1 tabular-nums">
                              ₹{benefit > 0 && !isCancelled ? fmtPrice(Math.round(benefit)) : "0"}/gm
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Buttons Row — One-click Pay Next Installment + Pre-close + View Plan */}
                      <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2.5 sm:gap-2.5 pt-0.5">
                        {isCancelled ? (
                          <button
                            disabled
                            className="col-span-2 sm:flex-1 h-10 bg-zinc-100 text-zinc-400 font-medium text-xs sm:text-[13px] rounded-xl cursor-not-allowed flex items-center justify-center border border-zinc-200/60"
                          >
                            Plan Cancelled
                          </button>
                        ) : !isCompleted && nextIns ? (
                          <>
                            <button
                              type="button"
                              onClick={() => handlePayInstallment(plan, nextIns)}
                              disabled={payingInstallmentNumber !== null}
                              className="col-span-2 sm:flex-[1.35] h-10 px-4 bg-[#5A413F] text-white font-semibold text-xs sm:text-[13px] rounded-xl hover:bg-[#463231] transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shadow-xs active:scale-[0.99]"
                            >
                              {payingInstallmentNumber === nextIns.installment_number ? (
                                <span key="paying" className="inline-flex items-center justify-center gap-2">
                                  <Loader2 size={14} className="animate-spin" />
                                  <span>Processing...</span>
                                </span>
                              ) : (
                                <span key="idle" className="inline-flex items-center justify-center gap-2">
                                  <CreditCard size={14} />
                                  <span>
                                    Pay {getInstallmentLabel(nextIns)} · ₹{fmtPrice(nextIns.payable_amount ?? nextIns.amount)}
                                  </span>
                                </span>
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenPreclose(plan)}
                              className="col-span-1 sm:flex-1 h-10 px-3 bg-[#FAF6F2] text-[#5A413F] border border-[#DFD2C8] font-semibold text-xs sm:text-[13px] rounded-xl hover:bg-[#F3ECE6] transition-all flex items-center justify-center cursor-pointer whitespace-nowrap"
                            >
                              Pre-close{benefit > 0 ? " & Save" : ""}
                            </button>
                          </>
                        ) : (
                          <button
                            onClick={() => handleOpenPreclose(plan)}
                            disabled={isCompleted}
                            className="col-span-2 sm:flex-1 h-10 bg-[#5A413F] text-white font-medium text-xs sm:text-[13px] rounded-xl hover:bg-[#463231] transition-all flex items-center justify-center cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shadow-xs"
                          >
                            Pre-close at Lowest Rate
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            const opening = String(expandedPlanId) !== planKey;
                            setExpandedPlanId(opening ? planKey : null);
                            if (opening) trackPlanViewed(plan, "view_plan_button");
                          }}
                          className={`${!isCancelled && !isCompleted ? "col-span-1" : "col-span-2"} sm:w-auto sm:px-5 h-10 bg-[#5A413F] text-white border border-[#5A413F] rounded-xl font-semibold text-xs sm:text-[13px] hover:bg-[#463231] transition-all flex items-center justify-center gap-1.5 cursor-pointer select-none whitespace-nowrap shadow-xs`}
                        >
                          <span>{isExpanded ? "Hide Plan" : "View Plan"}</span>
                          <ChevronDown size={14} className={`transition-transform duration-200 ${isExpanded ? "rotate-180" : ""}`} />
                        </button>

                        {!isCancelled && !isCompleted && (
                          <button
                            type="button"
                            onClick={() => {
                              setCancelModalOpenedAt(Date.now());
                              setCancelModalPlan(plan);
                            }}
                            title="View cancellation policy and request cancellation"
                            className="col-span-2 sm:w-auto sm:px-3.5 h-10 bg-white text-red-600 border border-red-200 rounded-xl font-medium text-xs sm:text-[13px] hover:bg-red-50 transition-all flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                          >
                            <XCircle size={14} />
                            <span>Cancel Plan</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                {/* ── Expanded Section (Frame 1437258053) ── */}
                {isExpanded && (
                  <div className="mt-6 pt-5 border-t border-zinc-100">
                    {/* Cancellation Alert Banner */}
                    {isCancelled && (
                      <div className="mb-5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-start gap-2.5">
                        <AlertCircle size={16} className="shrink-0 text-red-500 mt-0.5" />
                        <div>
                          <p className="font-semibold text-red-800">Plan Cancelled</p>
                          <p className="mt-0.5 text-red-600">
                            This plan was cancelled{plan.cancellation?.cancelled_at ? ` on ${fmtDate(plan.cancellation.cancelled_at)}` : ""}{plan.cancellation?.cancel_reason ? ` (${plan.cancellation.cancel_reason})` : ""}. All future installments and pre-closure actions are halted.
                          </p>
                          {typeof plan.cancellation?.cancellation_fee === "number" && (
                            <p className="mt-1 text-red-700 font-medium">
                              {plan.cancellation.within_48h
                                ? `Cancelled within 48 hours (₹0 fee) · Refundable amount: ₹${fmtPrice(plan.cancellation.refund_amount)}`
                                : `Cancellation fee (10%): ₹${fmtPrice(plan.cancellation.cancellation_fee)} · Refundable amount: ₹${fmtPrice(plan.cancellation.refund_amount)}`}
                            </p>
                          )}
                        </div>
                      </div>
                    )}

                    {/* 3 Financial Pillars */}
                    <div className="grid grid-cols-3 gap-2 sm:gap-6 rounded-xl sm:rounded-none bg-[#FAF9F8] sm:bg-transparent p-3 sm:p-0 border border-zinc-100 sm:border-0">
                      <div>
                        <span className="block text-[10.5px] sm:text-xs text-zinc-500 font-medium">
                          Product Value
                        </span>
                        <span className="block text-sm sm:text-lg md:text-xl font-bold text-zinc-900 mt-0.5 tabular-nums">
                          ₹{fmtPrice(productValue)}
                        </span>
                      </div>

                      <div className="text-center sm:text-left">
                        <span className="block text-[10.5px] sm:text-xs text-zinc-500 font-medium">
                          Amount Paid
                        </span>
                        <span className="block text-sm sm:text-lg md:text-xl font-bold text-emerald-700 sm:text-zinc-900 mt-0.5 tabular-nums">
                          ₹{fmtPrice(amountPaid)}
                        </span>
                      </div>

                      <div className="text-right">
                        <span className="block text-[10.5px] sm:text-xs text-zinc-500 font-medium">
                          Balance
                        </span>
                        <span className="block text-sm sm:text-lg md:text-xl font-bold text-zinc-900 mt-0.5 tabular-nums">
                          ₹{fmtPrice(currentBalance)}
                        </span>
                      </div>
                    </div>

                    {/* Progress Bar */}
                    <div className="mt-4 sm:mt-5">
                      <div className="w-full h-1.5 bg-[#E8E3DF] rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#5A413F] rounded-full transition-all duration-500"
                          style={{ width: `${completedPct}%` }}
                        />
                      </div>
                      <p className="text-[11px] sm:text-xs text-zinc-500 font-normal mt-2">
                        {completedPct}% Completed{nextPaymentDateStr ? ` - Next Payment by ${nextPaymentDateStr}` : ""}
                      </p>
                    </div>

                    {/* Next Due Quick-Pay Spotlight (Active plans only) */}
                    {!isCancelled && !isCompleted && nextIns && (() => {
                      const graceEnd = nextIns.grace_end_at
                        ? new Date(nextIns.grace_end_at)
                        : nextIns.due_date
                          ? new Date(new Date(nextIns.due_date).getTime() + 10 * 24 * 60 * 60 * 1000)
                          : null;
                      const nextPayable = nextIns.payable_amount ?? nextIns.amount;
                      const isPayingNext = payingInstallmentNumber === nextIns.installment_number;
                      return (
                        <div className="mt-5 rounded-2xl bg-[#FBF6F1] border border-[#E7DBD0] p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-[#5A413F]/10 text-[#5A413F]">
                                <Calendar size={11} />
                                Next Installment Due
                              </span>
                              {nextIns.is_defaulter && (
                                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-50 text-red-600 border border-red-200">
                                  Defaulter · Higher rate applies
                                </span>
                              )}
                            </div>
                            <div className="mt-1.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                              <span className="text-sm sm:text-base font-bold text-zinc-900">
                                {getInstallmentLabel(nextIns)}
                              </span>
                              <span className="text-xs text-zinc-600">
                                Due {fmtOrdinalDate(nextIns.due_date)}
                                {graceEnd && !Number.isNaN(graceEnd.getTime()) ? ` · Grace till ${fmtOrdinalDate(graceEnd)}` : ""}
                              </span>
                            </div>
                            {Number(nextIns.default_rate_surcharge || 0) > 0 && (
                              <p className="text-[11px] text-red-600 font-medium mt-0.5">
                                Includes +₹{fmtPrice(nextIns.default_rate_surcharge)} gold rate difference @ ₹{fmtPrice(nextIns.applied_gold_rate)}/gm
                              </p>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => handlePayInstallment(plan, nextIns)}
                            disabled={payingInstallmentNumber !== null}
                            className="w-full sm:w-auto sm:min-w-[170px] h-10 px-4 rounded-xl bg-[#5A413F] hover:bg-[#463231] text-white font-semibold text-xs sm:text-[13px] transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shadow-xs shrink-0"
                          >
                            {isPayingNext ? (
                              <span key="paying" className="inline-flex items-center justify-center gap-2">
                                <Loader2 size={14} className="animate-spin" />
                                <span>Opening Razorpay...</span>
                              </span>
                            ) : (
                              <span key="idle" className="inline-flex items-center justify-center gap-2">
                                <CreditCard size={14} />
                                <span>Pay ₹{fmtPrice(nextPayable)} Now</span>
                              </span>
                            )}
                          </button>
                        </div>
                      );
                    })()}

                    {/* Payment History */}
                    <div className="mt-5 sm:mt-6">
                      <div className="flex flex-wrap items-baseline justify-between gap-2 mb-2.5">
                        <h4 className="text-xs sm:text-sm font-bold text-zinc-900">
                          Payment History
                        </h4>
                        <span className="text-[11px] text-zinc-500">
                          10-day grace period from each due date · After 10 days: defaulter (higher applicable gold rate)
                        </span>
                      </div>

                      <div className="rounded-2xl border border-zinc-200/70 bg-white overflow-hidden divide-y divide-zinc-100">
                        <div className="hidden sm:grid sm:grid-cols-12 sm:gap-3 px-4 py-2.5 bg-[#FAF8F6] text-[10.5px] font-bold uppercase tracking-wider text-zinc-500">
                          <div className="col-span-3">Due Date</div>
                          <div className="col-span-4">Installment</div>
                          <div className="col-span-2">Status / Action</div>
                          <div className="col-span-3 text-right">Amount</div>
                        </div>
                        {(() => {
                          const firstUnpaid = plan.installments?.find(
                            (i) =>
                              String(i.status || "").toLowerCase() !== "paid" &&
                              String(i.status || "").toLowerCase() !== "pre_closed" &&
                              String(i.status || "").toLowerCase() !== "cancelled"
                          );

                          return plan.installments?.map((ins) => {
                            const isPaid = String(ins.status || "").toLowerCase() === "paid";
                            const isInsCancelled =
                              isCancelled || String(ins.status || "").toLowerCase() === "cancelled";
                            const isPreclosed =
                              String(ins.status || "").toLowerCase() === "pre_closed" ||
                              plan.financials?.status === "pre_closed";
                            const isPayingThis = payingInstallmentNumber === ins.installment_number;
                            const isFirstUnpaid = firstUnpaid?.installment_number === ins.installment_number;

                            // 10-day grace window after installment due date; defaulter after 10 days (server IST authoritative)
                            const GRACE_DAYS = 10;
                            let graceBadge = null;
                            let graceEndLabel = "";
                            let isPastDue = false;
                            let isPastGrace = false;
                            if (Number(ins.installment_number) > 0 && ins.due_date) {
                              const graceEnd = ins.grace_end_at ? new Date(ins.grace_end_at) : new Date(ins.due_date);
                              if (!ins.grace_end_at) {
                                graceEnd.setDate(graceEnd.getDate() + GRACE_DAYS);
                                graceEnd.setHours(23, 59, 59, 999);
                              }
                              const graceEndMs = graceEnd.getTime();
                              const dueMs = ins.due_end_at
                                ? new Date(ins.due_end_at).getTime()
                                : new Date(ins.due_date).setHours(23, 59, 59, 999);
                              if (!Number.isNaN(graceEndMs)) {
                                graceEndLabel = fmtOrdinalDate(graceEnd);
                              }
                              isPastDue = !Number.isNaN(dueMs) && nowMs > dueMs;
                              isPastGrace = !Number.isNaN(graceEndMs) && nowMs > graceEndMs;
                              if (!isPaid && !isInsCancelled && !isPreclosed) {
                                if (isPastGrace) {
                                  graceBadge = { type: "overdue", text: "Overdue · Higher rate applies" };
                                } else if (isPastDue) {
                                  const daysLeft = Math.max(1, Math.ceil((graceEndMs - nowMs) / (24 * 60 * 60 * 1000)));
                                  graceBadge = {
                                    type: ins.is_defaulter ? "overdue" : "grace",
                                    text: ins.is_defaulter ? `Grace · ${daysLeft}d left · Higher rate` : `Grace · ${daysLeft}d left`,
                                    payBy: graceEndLabel,
                                  };
                                } else if (ins.is_defaulter) {
                                  graceBadge = { type: "overdue", text: "Higher rate applies" };
                                }
                              }
                            }

                            const statusControl = isPaid ? (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap">
                                <span className="size-1.5 rounded-full bg-emerald-500 shrink-0" />
                                Paid
                              </span>
                            ) : isInsCancelled ? (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-red-50 text-red-600 border border-red-200 whitespace-nowrap">
                                <span className="size-1.5 rounded-full bg-red-500 shrink-0" />
                                Cancelled
                              </span>
                            ) : isPreclosed ? (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-purple-50 text-purple-700 border border-purple-200 whitespace-nowrap">
                                <span className="size-1.5 rounded-full bg-purple-500 shrink-0" />
                                Pre-Closed
                              </span>
                            ) : isFirstUnpaid && !isCancelled && !isCompleted ? (
                              <button
                                onClick={() => handlePayInstallment(plan, ins)}
                                disabled={isPayingThis || payingInstallmentNumber !== null}
                                className="px-3 py-1.5 rounded-lg bg-[#5A413F] text-white font-semibold text-[11px] sm:text-xs hover:bg-[#463231] transition-all cursor-pointer whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center gap-1.5 shadow-2xs"
                              >
                                {isPayingThis ? (
                                  <span key="paying" className="inline-flex items-center gap-1">
                                    <Loader2 size={12} className="animate-spin" />
                                    <span>Paying</span>
                                  </span>
                                ) : (
                                  <span key="idle" className="inline-flex items-center gap-1.5">
                                    <CreditCard size={12} />
                                    <span>Pay Now</span>
                                  </span>
                                )}
                              </button>
                            ) : isPastGrace ? (
                              <span
                                title="Pay earlier overdue installment first"
                                className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-red-50 text-red-600 border border-red-200 whitespace-nowrap"
                              >
                                <span className="size-1.5 rounded-full bg-red-500 shrink-0" />
                                Overdue
                              </span>
                            ) : isPastDue ? (
                              <span
                                title="Pay earlier installment first"
                                className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-amber-50 text-amber-700 border border-amber-200 whitespace-nowrap"
                              >
                                <span className="size-1.5 rounded-full bg-amber-500 shrink-0" />
                                In Grace
                              </span>
                            ) : (
                              <span className="text-[11px] sm:text-xs font-medium text-zinc-400 select-none whitespace-nowrap">
                                Upcoming
                              </span>
                            );

                            return (
                              <div
                                key={ins.installment_number}
                                className={`flex items-center justify-between gap-3 sm:grid sm:grid-cols-12 sm:gap-3 px-3.5 sm:px-4 py-3.5 text-xs sm:text-[13px] transition-colors ${
                                  isFirstUnpaid && !isCancelled && !isCompleted
                                    ? "bg-[#FBF6F1]/80 border-l-[3px] border-l-[#5A413F]"
                                    : "hover:bg-zinc-50/50"
                                }`}
                              >
                                {/* Mobile: stacked milestone + due date; Desktop: Date & Milestone columns */}
                                <div className="min-w-0 sm:hidden">
                                  <div className="font-semibold text-zinc-900 leading-snug">
                                    {getInstallmentLabel(ins)}
                                  </div>
                                  <div className="text-[11px] text-zinc-500 mt-0.5 flex flex-wrap items-center gap-1.5">
                                    <span>{fmtOrdinalDate(ins.due_date)}</span>
                                    {graceEndLabel && !isPaid && !isPreclosed && (
                                      <span className="text-[10px] text-zinc-400">
                                        · Grace till {graceEndLabel}
                                      </span>
                                    )}
                                    {graceBadge && (
                                      <span
                                        className={`inline-flex items-center px-1.5 py-0.5 rounded text-[9.5px] font-semibold ${
                                          graceBadge.type === "grace"
                                            ? "bg-amber-50 text-amber-700 border border-amber-200"
                                            : "bg-red-50 text-red-600 border border-red-200"
                                        }`}
                                      >
                                        {graceBadge.text}
                                      </span>
                                    )}
                                  </div>
                                </div>

                                <div className="hidden sm:block sm:col-span-3 font-normal text-zinc-700">
                                  <div>{fmtOrdinalDate(ins.due_date)}</div>
                                  {graceBadge?.payBy ? (
                                    <div className="text-[10.5px] text-amber-700 font-medium mt-0.5">
                                      Pay by {graceBadge.payBy}
                                    </div>
                                  ) : graceEndLabel && !isPaid && !isPreclosed ? (
                                    <div className="text-[10.5px] text-zinc-400 mt-0.5">
                                      Grace till {graceEndLabel}
                                    </div>
                                  ) : null}
                                </div>
                                <div className="hidden sm:block sm:col-span-4 font-normal text-zinc-800">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span>{getInstallmentLabel(ins)}</span>
                                    {graceBadge && (
                                      <span
                                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                                          graceBadge.type === "grace"
                                            ? "bg-amber-50 text-amber-700 border border-amber-200"
                                            : "bg-red-50 text-red-600 border border-red-200"
                                        }`}
                                      >
                                        {graceBadge.text}
                                      </span>
                                    )}
                                  </div>
                                </div>

                                {/* Mobile right: status + amount; Desktop: separate Status & Amount columns */}
                                <div className="flex items-center gap-2.5 shrink-0 sm:hidden">
                                  {statusControl}
                                  <div className="text-right min-w-[56px]">
                                    <span className="font-bold text-zinc-900 text-[13px] tabular-nums">
                                      ₹{fmtPrice(isPaid ? (ins.paid_amount ?? ins.amount) : (ins.payable_amount ?? ins.amount))}
                                    </span>
                                    {Number(ins.default_rate_surcharge || 0) > 0 && (
                                      <div className="text-[9.5px] text-red-600 font-medium leading-tight">
                                        +₹{fmtPrice(ins.default_rate_surcharge)} rate diff
                                      </div>
                                    )}
                                  </div>
                                </div>

                                <div className="hidden sm:block sm:col-span-2">
                                  {statusControl}
                                </div>
                                <div className="hidden sm:block sm:col-span-3 text-right font-bold text-zinc-900 tabular-nums">
                                  <div>₹{fmtPrice(isPaid ? (ins.paid_amount ?? ins.amount) : (ins.payable_amount ?? ins.amount))}</div>
                                  {Number(ins.default_rate_surcharge || 0) > 0 && (
                                    <div className="text-[10.5px] font-medium text-red-600 mt-0.5">
                                      incl. +₹{fmtPrice(ins.default_rate_surcharge)} @ ₹{fmtPrice(ins.applied_gold_rate)}/gm
                                    </div>
                                  )}
                                </div>
                              </div>
                            );
                          });
                        })()}
                      </div>
                      {!isCancelled && plan.financials?.status !== "delivered" && (
                        <div className="mt-3.5 rounded-xl bg-[#FAF7F5] border border-[#EDE3DA] px-3.5 py-2.5 flex items-center gap-2 text-[11px] sm:text-xs text-[#5A413F] font-medium">
                          <Clock size={14} className="shrink-0 text-[#5A413F]" />
                          <span>Your order will be delivered within 20 days of your final payment.</span>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    )}

      {/* ── Pre-close Modal ── */}
      <Dialog
        open={precloseModalOpen}
        onOpenChange={(open) => {
          if (isRazorpayOpen) return;
          setPrecloseModalOpen(open);
        }}
      >
        <DialogContent
          className="sm:max-w-md p-6 rounded-3xl bg-white border border-zinc-200"
          onPointerDownOutside={(e) => {
            if (isRazorpayOpen || document.querySelector(".razorpay-container")) {
              e.preventDefault();
            }
          }}
          onInteractOutside={(e) => {
            if (isRazorpayOpen || document.querySelector(".razorpay-container")) {
              e.preventDefault();
            }
          }}
          onFocusOutside={(e) => {
            e.preventDefault();
          }}
        >
          <DialogTitle className="text-lg font-serif font-bold text-[#5A413F]">
            {precloseData?.is_defaulter ? "Pre-close Plan" : "Pre-close at Lowest Gold Rate"}
          </DialogTitle>

          {precloseLoading && !precloseData ? (
            <div className="flex flex-col items-center justify-center py-10 gap-3">
              <Loader2 className="animate-spin text-[#5A413F]" size={32} />
              <p className="text-xs font-bold text-zinc-400 uppercase tracking-widest">
                Calculating live gold market rate...
              </p>
            </div>
          ) : precloseData ? (
            <div className="space-y-4 pt-2 text-xs">
              {precloseData.is_defaulter ? (
                <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-red-700 leading-relaxed">
                  <p className="font-bold text-red-800">Missed Payment (Defaulter)</p>
                  <p className="mt-0.5">
                    Because an installment was not paid within the 10-day grace period, the lower-rate benefit does not apply. The higher of your locked rate or today&apos;s gold rate applies to the remaining balance.
                  </p>
                </div>
              ) : (
                <p className="text-zinc-600 leading-relaxed">
                  You can pre-close this jewelry plan immediately with no penalty. If today&apos;s gold rate is lower than your locked rate, the savings are deducted from your balance.
                </p>
              )}

              <div className="space-y-2 rounded-2xl bg-zinc-50 p-4 border border-zinc-100">
                <div className="flex justify-between">
                  <span className="text-zinc-500">Locked Rate:</span>
                  <span className="font-bold text-zinc-900">₹{fmtPrice(precloseData.locked_gold_rate)}/gm</span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-zinc-500">Today&apos;s Rate:</span>
                  <span className="flex flex-wrap items-center justify-end gap-x-2 gap-y-0.5">
                    <RateTrend
                      today={precloseData.today_gold_rate}
                      locked={precloseData.locked_gold_rate}
                      defaulter={precloseData.is_defaulter}
                    />
                    <span className="font-bold text-zinc-900">₹{fmtPrice(precloseData.today_gold_rate)}/gm</span>
                  </span>
                </div>
                {precloseData.applied_gold_rate && (
                  <div className="flex justify-between">
                    <span className="text-zinc-500">Applicable Rate:</span>
                    <span className="font-bold text-zinc-900">₹{fmtPrice(precloseData.applied_gold_rate)}/gm</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-zinc-500">Metal Weight:</span>
                  <span className="font-bold text-zinc-900">
                    {precloseData.weight_missing ? "Not on record" : `${precloseData.metal_weight_grams} grams`}
                  </span>
                </div>
                {precloseData.savings_note && (
                  <p className="pt-1 border-t border-zinc-200 text-amber-700 font-medium">{precloseData.savings_note}</p>
                )}
                {precloseData.gold_savings > 0 && (
                  <div className="flex justify-between text-emerald-600 pt-1 border-t border-zinc-200">
                    <span className="font-bold">Gold Rate Drop Savings:</span>
                    <span className="font-bold">-₹{fmtPrice(precloseData.gold_savings)}</span>
                  </div>
                )}
                {Number(precloseData.default_rate_surcharge || 0) > 0 && (
                  <div className="flex justify-between text-red-600 pt-1 border-t border-zinc-200">
                    <span className="font-bold">Higher Gold Rate Difference:</span>
                    <span className="font-bold">+₹{fmtPrice(precloseData.default_rate_surcharge)}</span>
                  </div>
                )}
                <div className="flex justify-between pt-1 border-t border-zinc-200">
                  <span className="text-zinc-500">Remaining Base Balance:</span>
                  <span className="font-bold text-zinc-900">
                    ₹{fmtPrice(precloseData.remaining_base_pending ?? Math.max(0, precloseData.original_price - precloseData.total_paid_so_far))}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-500">Total Paid So Far:</span>
                  <span className="font-bold text-zinc-900">₹{fmtPrice(precloseData.total_paid_so_far)}</span>
                </div>
                <div className="flex justify-between text-sm font-bold text-[#5A413F] pt-2 border-t border-zinc-300">
                  <span>Net Pending to Pre-close:</span>
                  <span>₹{fmtPrice(precloseData.pending_preclose_amount)}</span>
                </div>
              </div>

              <div className="pt-2">
                <Button
                  disabled={precloseLoading || precloseData.pending_preclose_amount <= 0 || precloseData.can_preclose === false}
                  onClick={handleExecutePreclose}
                  className="w-full h-12 bg-[#5A413F] text-white font-bold uppercase tracking-wider rounded-xl hover:bg-[#463231] shadow-lg shadow-[#5A413F]/20 cursor-pointer flex items-center justify-center gap-2"
                >
                  {precloseLoading ? (
                    <span key="loading" className="inline-flex items-center justify-center gap-2">
                      <Loader2 size={16} className="animate-spin" />
                      <span>PROCESSING...</span>
                    </span>
                  ) : (
                    <span key="idle">{`PAY ₹${fmtPrice(precloseData.pending_preclose_amount)} & PRE-CLOSE`}</span>
                  )}
                </Button>
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      {/* ── Cancellation Policy Modal ── */}
      <Dialog
        open={Boolean(cancelModalPlan)}
        onOpenChange={(open) => {
          if (!open) setCancelModalPlan(null);
        }}
      >
        <DialogContent className="sm:max-w-md p-6 rounded-3xl bg-white border border-zinc-200">
          <DialogTitle className="text-lg font-serif font-bold text-[#5A413F] flex items-center gap-2">
            <AlertCircle size={18} className="text-red-600 shrink-0" />
            Cancel DGRP Plan
          </DialogTitle>

          {cancelModalPlan && (() => {
            const origVal = Number(cancelModalPlan.financials?.original_product_price || 0);
            const paidVal = Number(cancelModalPlan.financials?.total_paid || 0);
            const bookedMs = cancelModalPlan.created_at ? new Date(cancelModalPlan.created_at).getTime() : NaN;
            const fallbackWithin48h = !Number.isNaN(bookedMs) && cancelModalOpenedAt > 0 && (cancelModalOpenedAt - bookedMs) <= 48 * 60 * 60 * 1000;
            const preview = cancelModalPlan.cancellation_preview || {
              within_48h: fallbackWithin48h,
              cancellation_fee: fallbackWithin48h ? 0 : Math.round(origVal * 0.10),
              refund_amount: Math.max(0, paidVal - (fallbackWithin48h ? 0 : Math.round(origVal * 0.10))),
              free_cancel_until: !Number.isNaN(bookedMs) ? new Date(bookedMs + 48 * 60 * 60 * 1000).toISOString() : null,
            };
            return (
            <div className="space-y-4 pt-1 text-xs">
              <div className="rounded-2xl bg-zinc-50 p-3.5 border border-zinc-100 space-y-1.5">
                <p className="font-bold text-zinc-900 text-sm leading-snug">
                  {cancelModalPlan.product?.title || "Jewelry Piece"}
                </p>
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-zinc-500">
                  {cancelModalPlan.shopify_order_name && (
                    <span>Order {cancelModalPlan.shopify_order_name}</span>
                  )}
                  {cancelModalPlan.plan_code && (
                    <span className="font-mono">· {cancelModalPlan.plan_code}</span>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2 pt-2 mt-2 border-t border-zinc-200/70">
                  <div>
                    <span className="block text-[11px] text-zinc-500">Product Value</span>
                    <span className="font-bold text-zinc-900">
                      ₹{fmtPrice(origVal)}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="block text-[11px] text-zinc-500">Amount Paid</span>
                    <span className="font-bold text-zinc-900">
                      ₹{fmtPrice(paidVal)}
                    </span>
                  </div>
                </div>
                <div className="pt-2 mt-2 border-t border-zinc-200/70 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-zinc-500">
                      {preview.within_48h ? "Cancellation Fee (within 48h)" : "Cancellation Fee (10% of order value)"}
                    </span>
                    <span className={`font-bold ${preview.within_48h ? "text-emerald-700" : "text-red-600"}`}>
                      {preview.within_48h ? "₹0 (Free)" : `-₹${fmtPrice(preview.cancellation_fee)}`}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[13px]">
                    <span className="font-semibold text-zinc-800">Estimated Refund</span>
                    <span className="font-bold text-[#5A413F]">₹{fmtPrice(preview.refund_amount)}</span>
                  </div>
                </div>
              </div>

              <div className="rounded-2xl bg-[#FAF7F5] border border-[#EDE3DA] p-4 space-y-2">
                <p className="text-xs font-bold text-[#5A413F] uppercase tracking-wider">
                  Cancellation &amp; Exchange Policy
                </p>
                <ul className="list-disc pl-4 space-y-1.5 text-zinc-700 leading-relaxed">
                  <li>
                    <span className="font-semibold text-zinc-900">48-Hour Cancellation:</span>{" "}
                    Free cancellation within 48 hours of booking.
                  </li>
                  <li>
                    <span className="font-semibold text-zinc-900">After 48 Hours:</span>{" "}
                    10% of the order value is deducted as a cancellation fee, and the remaining paid amount will be refunded.
                  </li>
                  <li>
                    <span className="font-semibold text-zinc-900">Exchange Only (No Refund):</span>{" "}
                    Delivered DGRP orders are eligible for exchange only; money-back refunds do not apply.
                  </li>
                </ul>
              </div>

              <div className="flex flex-col-reverse sm:flex-row gap-2.5 pt-1">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setCancelModalPlan(null)}
                  className="w-full sm:flex-1 h-10 rounded-xl border-zinc-200 text-zinc-700 font-semibold text-xs cursor-pointer"
                >
                  Keep Plan
                </Button>
                <Button
                  asChild
                  variant="destructive"
                  className="w-full sm:flex-1 h-10 rounded-xl bg-red-600 hover:bg-red-700 text-white font-semibold text-xs cursor-pointer"
                >
                  <a
                    href={buildCancelWhatsAppUrl(cancelModalPlan)}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setCancelModalPlan(null)}
                    style={{ backgroundColor: "#DC2626", color: "#FFFFFF" }}
                  >
                    <XCircle size={14} />
                    <span>Proceed to Cancel</span>
                  </a>
                </Button>
              </div>
            </div>
            );
          })()}
        </DialogContent>
      </Dialog>
    </div>
  );
}
