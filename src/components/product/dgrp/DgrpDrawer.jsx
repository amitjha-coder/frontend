"use client";

import React, { useState, useEffect, useRef } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useSelector } from "react-redux";
import { useLoginGate } from "@/hooks/useAtcLoginGate";
import {
  X,
  ChevronLeft,
  TrendingUp,
  TrendingDown,
  Calendar,
  CreditCard,
  Clock,
  Gift,
  Truck,
  Store,
  CheckCircle2,
  Loader2,
  Coins,
  ShieldCheck,
  ChevronDown,
  Info,
  ArrowUpRight,
  XCircle,
  Plus,
  Pencil,
  MapPin,
} from "lucide-react";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ToggleSwitch } from "@/components/ui/toggle-switch";
import { Checkbox } from "@/components/ui/checkbox";
import { toast } from "react-toastify";
import { createDgrpAdvanceOrder, verifyDgrpAdvancePayment, fetchDgrpConfig } from "@/lib/api";
import { useStorePickup } from "@/hooks/checkout/useStorePickup";
import { StorePickupSection } from "@/components/checkout/shipping/StorePickupSection";
import { useCustomerAddresses } from "@/hooks/checkout/useCustomerAddresses";
import { usePincodeDeliverability, checkPincodeDeliverability } from "@/hooks/checkout/usePincodeDeliverability";
import {
  emptyAddressForm,
  normalizeAddressForm,
  validateAddressForm,
  sameAddressId,
  INDIAN_STATES,
} from "@/lib/checkout/address-helpers";
import { cleanPhoneInput, toTenDigit } from "@/lib/phone";
import { sendDgrpZohoDeal } from "@/lib/checkout-crm";
import shopifyLoader from "@/utils/shopifyLoader";
import {
  pushPromoClick,
  pushBeginCheckout,
  pushAddPaymentInfo,
  pushPurchase,
  pushPaymentFailure,
  pushDgrpEvent,
  getNumericId,
  formatGtmPrice,
} from "@/lib/gtm";

// Shopify CDN Assets for DGRP Drawer
const DGRP_ASSETS = {
  goldIcon: "https://cdn.shopify.com/s/files/1/0739/8516/3482/files/gold-icon-image.png?v=1791012529",
  lockKeyLogo: "https://cdn.shopify.com/s/files/1/0739/8516/3482/files/lock-_-key-image_00101f3b-6800-4911-a09b-d121c52996ff.png?v=1791012529",
  pendant: "https://cdn.shopify.com/s/files/1/0739/8516/3482/files/silver-pendant.png?v=1794659009",
  vectorUp: "https://cdn.shopify.com/s/files/1/0739/8516/3482/files/Vector_e4c67206-c91d-462a-8ac5-5fa67efde47f.png?v=1791012545",
  vectorDown: "https://cdn.shopify.com/s/files/1/0739/8516/3482/files/Vector-1.png?v=1791012545",
};

// Shown until /api/dgrp/config answers (same defaults as the backend). The live
// list comes from the admin-editable `terms` setting, so policy text is not hard-coded here.
const FALLBACK_TERMS = [
  "Pay 10% of the order value today to book the selected piece and lock today's gold rate.",
  "Pay the balance within 3 months for gold jewelry or 6 months for diamond jewelry. Each monthly installment includes a 10-day grace period from its due date.",
  "If the gold rate increases, you pay only the locked rate on the gold weight.",
  "If the gold rate falls below your locked rate, you can pre-close (pay the full balance) and get the lower rate. There is no penalty for early pre-closure.",
  "Missed payment (defaulter): if an installment is not paid within the 10-day grace period after its due date, you are marked as a defaulter, the lower-rate benefit will not apply, and the higher of your locked rate or the current gold rate on the day of payment will apply.",
  "Cancellation: Free cancellation within 48 hours of booking. After 48 hours, 10% of the order value is deducted as a cancellation fee and the remaining paid amount will be refunded.",
  "Exchange only (no refund): After plan completion and delivery, DGRP orders are eligible for exchange only; money-back refunds do not apply.",
  "No interest and no processing fee.",
  "The DGRP plan is linked to the selected jewelry product and cannot be modified or transferred unless expressly permitted by Lucira.",
  "Your jewelry and complimentary Silver Diamond Pendant are dispatched or handed over only after the full amount is paid.",
  "The brand reserves the right to change or cancel any order at any stage due to unforeseen circumstances, including natural calamities, COVID-19 or similar pandemic-related events, or other exceptional situations beyond its control.",
];

const ordinal = (n) => (n === 1 ? "1st" : n === 2 ? "2nd" : n === 3 ? "3rd" : `${n}th`);

const IST_OFFSET_MS = (5 * 60 + 30) * 60 * 1000;
// Same as the backend's addMonthsIST: add months on the IST calendar, clamping the day to the
// month's last day (31 Aug -> 30 Sep -> 31 Oct).
function addMonthsIST(date, months) {
  const s = new Date(new Date(date).getTime() + IST_OFFSET_MS);
  const y = s.getUTCFullYear();
  const m = s.getUTCMonth() + months;
  const lastDay = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const t = Date.UTC(y, m, Math.min(s.getUTCDate(), lastDay),
    s.getUTCHours(), s.getUTCMinutes(), s.getUTCSeconds(), s.getUTCMilliseconds());
  return new Date(t - IST_OFFSET_MS);
}

// Mirrors the schedule /verify-advance-payment saves (due date = booking date + i months, month-end
// safe; every installment is the monthly amount and the last one takes the rounding remainder so
// the total equals `balance`), so the preview matches what the customer later sees in My Account.
function buildInstallmentSchedule(tenureMonths, monthlyEmi, balance, from = new Date()) {
  const n = Number(tenureMonths || 0);
  const total = Math.max(0, Math.round(Number(balance) || 0));
  let emi = Math.round(Number(monthlyEmi) || (n ? total / n : 0));
  if (n && emi * (n - 1) > total) emi = Math.floor(total / n);
  const rows = [];
  for (let i = 1; i <= n; i++) {
    const due = addMonthsIST(from, i);
    const amount = i === n && total ? total - emi * (n - 1) : emi;
    rows.push({ number: i, label: `${ordinal(i)} installment`, dueDate: due, amount });
  }
  return rows;
}

const formatDueDate = (d) =>
  d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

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

export default function DgrpDrawer({
  isOpen,
  onClose,
  product,
  activeVariant,
  currentPrice = 0,
  lockedGoldRate = 15802,
  isDiamond = true,
  gift = undefined,
  tenureMonths = 6,
  advanceAmount = 0,
  monthlyEmi = 0,
  priceBreakup = null,
  activeColor = "",
  activeKarat = "",
  selectedSize = "",
  shippingDate = "",
}) {
  const router = useRouter();
  const { user, accessToken, isAuthModalOpen } = useSelector((state) => state.user || {});
  const requireLogin = useLoginGate();

  // Helper to prevent closing DGRP drawer when clicking inside login popup or other portals
  const shouldBlockOutsideClose = (e) => {
    if (isRazorpayOpen || isAuthModalOpen) return true;
    if (typeof document !== "undefined") {
      if (document.querySelector(".razorpay-container")) return true;
      if (document.querySelector(".react-modal-sheet-container")) return true;
      if (document.querySelector(".react-modal-sheet-root")) return true;
      if (document.querySelector(".react-modal-sheet-backdrop")) return true;
      if (document.querySelector('[data-slot="dialog-content"]')) return true;
      if (document.querySelector('[role="dialog"]:not(.dgrp-drawer-sheet)')) return true;
    }
    const target = e?.target;
    if (target && typeof target.closest === "function") {
      if (
        target.closest(".react-modal-sheet-root") ||
        target.closest(".react-modal-sheet-container") ||
        target.closest(".react-modal-sheet-backdrop") ||
        target.closest("[data-radix-portal]") ||
        target.closest('[role="dialog"]:not(.dgrp-drawer-sheet)')
      ) {
        return true;
      }
    }
    return false;
  };

  // Steps: 1 = Offer Breakdown, 2 = Address & Payment, 3 = Success
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [isRazorpayOpen, setIsRazorpayOpen] = useState(false);
  const prevIsOpenRef = useRef(false);
  const zohoDealFiredRef = useRef(false);

  // Terms & conditions (from /api/dgrp/config) and the customer's agreement before paying
  const [terms, setTerms] = useState(FALLBACK_TERMS);
  const [rateUpdatedLabel, setRateUpdatedLabel] = useState("Live Gold Rate");
  const [showTerms, setShowTerms] = useState(false);
  // Fuller rate-protection explanation (chart), opened from the info icon in "How it works"
  const [showRateExplainer, setShowRateExplainer] = useState(false);
  const rateExplainerRef = useRef(null);

  useEffect(() => {
    if (!showRateExplainer) return;
    const id = setTimeout(() => {
      rateExplainerRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }, 40);
    return () => clearTimeout(id);
  }, [showRateExplainer]);
  const [agreedToTerms, setAgreedToTerms] = useState(false);
  const [termsError, setTermsError] = useState(false);
  const termsConsentRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    fetchDgrpConfig()
      .then((cfg) => {
        if (cancelled) return;
        if (Array.isArray(cfg?.terms) && cfg.terms.length > 0) {
          setTerms(
            cfg.terms.map((t) =>
              String(t || "").replace(/lock\s*(?:&|and)\s*key/gi, "DGRP")
            )
          );
        }
        if (cfg?.current_rate_timestamp) {
          const ts = new Date(cfg.current_rate_timestamp);
          if (!Number.isNaN(ts.getTime())) {
            const formatted = ts.toLocaleTimeString("en-IN", {
              hour: "numeric",
              minute: "2-digit",
              hour12: true,
            });
            setRateUpdatedLabel(`Updated Today ${formatted}`);
          }
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  // Address & Form state matching shipping page
  const [deliveryMethod, setDeliveryMethod] = useState("delivery");
  const [isCompanyPurchase, setIsCompanyPurchase] = useState(false);
  const [makeDefault, setMakeDefault] = useState(true);
  const [sameAsBilling, setSameAsBilling] = useState(true);
  const [isSavingAddress, setIsSavingAddress] = useState(false);
  const [addressForm, setAddressForm] = useState(emptyAddressForm);
  const [billingForm, setBillingForm] = useState(emptyAddressForm);
  const [addressMode, setAddressMode] = useState("list"); // "list" | "add" | "edit"
  const [editingAddressId, setEditingAddressId] = useState("");

  // Customer addresses hook
  const {
    addresses,
    selectedAddressId,
    setSelectedAddressId,
    selectedAddress,
    hasSavedAddresses,
    loadingAddresses,
    createAddress,
    updateAddress,
  } = useCustomerAddresses({ accessToken, user });

  // Store Pickup hook matching shipping page flow
  const pickup = useStorePickup({ selectedShippingZip: addressForm.zip });

  // Pincode deliverability check for delivery address
  const trimmedZip = String(addressForm.zip || "").trim();
  const hasCompleteZip = /^\d{6}$/.test(trimmedZip);
  const { isDeliverable, checkingPincode } = usePincodeDeliverability(trimmedZip, {
    enabled: isOpen && step === 2 && deliveryMethod === "delivery" && hasCompleteZip,
  });

  const updateAddressField = (field, value) => {
    setAddressForm((prev) => ({ ...prev, [field]: value }));
  };

  const updateBillingField = (field, value) => {
    setBillingForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleBillingPincodeChange = (value) => {
    const cleanZip = value.replace(/\D/g, "").slice(0, 6);
    updateBillingField("zip", cleanZip);
    if (cleanZip.length === 6) {
      fetch(`https://api.postalpincode.in/pincode/${cleanZip}`)
        .then((res) => res.json())
        .then((data) => {
          if (data?.[0]?.Status === "Success" && data[0].PostOffice?.length > 0) {
            const po = data[0].PostOffice[0];
            setBillingForm((prev) => ({
              ...prev,
              city: prev.city || po.District || po.Block || "",
              province: prev.province || po.State || "",
            }));
          }
        })
        .catch(() => {});
    }
  };

  const handlePincodeChange = (value) => {
    const cleanZip = value.replace(/\D/g, "").slice(0, 6);
    updateAddressField("zip", cleanZip);
    if (cleanZip.length === 6) {
      fetch(`https://api.postalpincode.in/pincode/${cleanZip}`)
        .then((res) => res.json())
        .then((data) => {
          if (data?.[0]?.Status === "Success" && data[0].PostOffice?.length > 0) {
            const po = data[0].PostOffice[0];
            setAddressForm((prev) => ({
              ...prev,
              city: prev.city || po.District || po.Block || "",
              province: prev.province || po.State || "",
            }));
          }
        })
        .catch(() => {});
    }
  };

  // Prevent Radix body pointer-events lock when Razorpay or the login sheet opens
  useEffect(() => {
    if (!isRazorpayOpen && !isAuthModalOpen) return;

    const originalPointerEvents = document.body.style.pointerEvents;
    document.body.style.pointerEvents = "auto";

    const unlockPortals = () => {
      if (document.body.style.pointerEvents === "none") {
        document.body.style.pointerEvents = "auto";
      }
      document
        .querySelectorAll(".react-modal-sheet-root, .react-modal-sheet-container, .react-modal-sheet-backdrop, [data-slot='dialog-content']")
        .forEach((el) => {
          el.style.pointerEvents = "auto";
        });
      const rzpContainer = document.querySelector(".razorpay-container");
      if (rzpContainer) {
        rzpContainer.style.pointerEvents = "auto";
        rzpContainer.style.zIndex = "2147483647";
      }
    };

    unlockPortals();
    const fixInterval = setInterval(unlockPortals, 100);

    return () => {
      clearInterval(fixInterval);
      document.body.style.pointerEvents = originalPointerEvents || "";
    };
  }, [isRazorpayOpen, isAuthModalOpen]);

  // Reset to Step 1 only when drawer transitions from closed to open
  useEffect(() => {
    if (isOpen && !prevIsOpenRef.current) {
      setStep(1);
      setAddressMode("list");
      setEditingAddressId("");
      zohoDealFiredRef.current = false;
    }
    prevIsOpenRef.current = isOpen;
  }, [isOpen]);

  // Sync addressForm when selected saved address changes (unless user is actively adding/editing)
  useEffect(() => {
    if (!isOpen) return;
    if (addressMode === "add" || addressMode === "edit") return;
    const activeAddr = selectedAddress || addresses?.find((a) => a.isDefault) || addresses?.[0];
    if (activeAddr) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setAddressForm(normalizeAddressForm(activeAddr, user || {}));
      setIsCompanyPurchase(Boolean(activeAddr.company || activeAddr.gstin));
    } else if (!loadingAddresses && user) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setAddressForm(normalizeAddressForm({}, user || {}));
    }
  }, [isOpen, selectedAddress, addresses, user, addressMode, loadingAddresses]);

  const handleSelectSavedAddress = (addr) => {
    if (!addr) return;
    setSelectedAddressId(addr.id);
    setAddressForm(normalizeAddressForm(addr, user || {}));
    setIsCompanyPurchase(Boolean(addr.company || addr.gstin));
    setAddressMode("list");
    setEditingAddressId("");
  };

  const handleStartAddAddress = () => {
    setEditingAddressId("");
    setAddressForm(normalizeAddressForm({}, user || {}));
    setIsCompanyPurchase(false);
    setMakeDefault(!hasSavedAddresses);
    setAddressMode("add");
  };

  const handleStartEditAddress = (addr, e) => {
    e?.stopPropagation?.();
    if (!addr) return;
    setEditingAddressId(addr.id);
    setAddressForm(normalizeAddressForm(addr, user || {}));
    setIsCompanyPurchase(Boolean(addr.company || addr.gstin));
    setMakeDefault(Boolean(addr.isDefault));
    setAddressMode("edit");
  };

  const handleCancelAddressForm = () => {
    const activeAddr = selectedAddress || addresses?.find((a) => a.isDefault) || addresses?.[0];
    if (activeAddr) {
      setAddressForm(normalizeAddressForm(activeAddr, user || {}));
      setIsCompanyPurchase(Boolean(activeAddr.company || activeAddr.gstin));
    }
    setEditingAddressId("");
    setAddressMode("list");
  };

  const handleSaveAddressClick = async () => {
    const validationError = validateAddressForm(addressForm);
    if (validationError) {
      toast.error(validationError);
      return;
    }
    try {
      setIsSavingAddress(true);
      if (accessToken && !accessToken.startsWith("simulated_")) {
        if (addressMode === "edit" && editingAddressId && updateAddress) {
          await updateAddress(editingAddressId, addressForm, { makeDefault });
          toast.success("Address updated");
        } else if (createAddress) {
          await createAddress(addressForm, { makeDefault });
          toast.success("Address saved");
        }
      } else {
        toast.success("Address saved");
      }
      setEditingAddressId("");
      setAddressMode("list");
    } catch (err) {
      if (err.message && err.message.toLowerCase().includes("address already exists")) {
        toast.success("Address saved");
        setEditingAddressId("");
        setAddressMode("list");
      } else {
        toast.error(err.message || "Unable to save address");
      }
    } finally {
      setIsSavingAddress(false);
    }
  };

  const formatPrice = (val) => {
    if (!val) return "0";
    return Number(val).toLocaleString("en-IN");
  };

  // Selected product's actual purity and metal rate (handles both Gold KT and 950 Platinum)
  const rawPurity =
    activeKarat ||
    priceBreakup?.raw_breakup?.metal?.purity ||
    activeVariant?.metafields?.metal_purity ||
    activeVariant?.selectedOptions?.find((o) => /karat|purity|metal/i.test(o.name))?.value ||
    "18KT";
  const isPlatinum =
    /plat|plt|pt\s*950|^950$/i.test(String(rawPurity || "").trim()) ||
    /platinum/i.test(String(activeColor || "")) ||
    /platinum/i.test(
      String(
        priceBreakup?.raw_breakup?.metal?.metal_type ||
          priceBreakup?.raw_breakup?.metal?.type ||
          ""
      )
    );
  const cleanKaratDigits = String(rawPurity).match(/\d+/)?.[0];
  const displayKarat = isPlatinum
    ? "950 Platinum"
    : cleanKaratDigits
    ? `${cleanKaratDigits}KT`
    : "18KT";
  const currentRateLabel = isPlatinum
    ? "Current 950 Platinum Rate"
    : `Current ${displayKarat} Gold Rate`;

  const variantRateFromBreakup = Number(priceBreakup?.raw_breakup?.metal?.rate_per_gram);
  const effectiveGoldRate =
    variantRateFromBreakup > 0
      ? variantRateFromBreakup
      : !isPlatinum && cleanKaratDigits && Number(cleanKaratDigits) <= 24 && Number(lockedGoldRate) > 0
      ? Math.round((Number(lockedGoldRate) * Number(cleanKaratDigits)) / 24)
      : Number(lockedGoldRate || 0);

  const totalInstallmentSum = monthlyEmi * tenureMonths;
  const schedule = buildInstallmentSchedule(tenureMonths, monthlyEmi, Number(currentPrice || 0) - Number(advanceAmount || 0));
  const firstDue = schedule[0];
  // Gift for this booking. `gift` comes from the DGRP gift tiers when the PDP passes it;
  // without it the drawer shows the default gift (Free Silver Diamond Pendant).
  const giftLabel = gift === undefined ? "Free Silver Diamond Pendant" : gift?.giftTitle || "";

  // Collapsible T&C list, shown in step 1 (offer) and step 2 (before paying)
  const termsBlock = (
    <div className="rounded-[8px] border border-[#EDE3DA] bg-white">
      <button
        type="button"
        onClick={() => setShowTerms((v) => !v)}
        className="flex w-full items-center justify-between px-3 py-2.5 text-[12px] font-semibold text-[#2D201E] cursor-pointer"
        aria-expanded={showTerms}
      >
        Terms &amp; conditions
        <ChevronDown size={16} className={`text-[#5A413F] transition-transform ${showTerms ? "rotate-180" : ""}`} />
      </button>
      {showTerms && (
        <ul className="list-disc space-y-1.5 border-t border-[#EDE3DA] px-3 py-2.5 pl-7 text-[11.5px] leading-snug text-[#4A3F3D]">
          {terms.map((t, i) => (
            <li key={i}>{t}</li>
          ))}
        </ul>
      )}
    </div>
  );
  const rateHighSim = Math.round(effectiveGoldRate * 1.18);
  const rateLowSim = Math.round(effectiveGoldRate * 0.92);

  const fireDrawerPromoClick = (actionName, stepName) => {
    try {
      pushPromoClick({
        promo_id: activeVariant?.sku || product?.sku || String(product?.id || ""),
        promo_name: product?.title || "DGRP Gold Rate Protection",
        creative_name: actionName,
        promo_position: stepName,
        location_id: "DGRP Drawer",
        product_id: String(product?.shopifyId || product?.id || ""),
        product_name: product?.title || "",
        sku: activeVariant?.sku || "",
        variant_id: String(activeVariant?.id || ""),
        price: Number(currentPrice || activeVariant?.price || 0),
        offer_price: Number(advanceAmount || 0),
        advance_amount: Number(advanceAmount || 0),
        monthly_emi: Number(monthlyEmi || 0),
        tenure_months: Number(tenureMonths || 6),
        locked_gold_rate: Number(effectiveGoldRate || lockedGoldRate || 0),
        karat: displayKarat,
      });
    } catch (e) {
      console.warn("[DGRP] promoClick push failed:", e);
    }
  };

  const resolveDgrpCategory = () => {
    let category = product?.type || product?.productType || "";
    if (!category) {
      const lowerTitle = (product?.title || "").toLowerCase();
      if (lowerTitle.includes("ring")) category = "Rings";
      else if (lowerTitle.includes("earring") || lowerTitle.includes("bali")) category = "Earrings";
      else if (lowerTitle.includes("pendant")) category = "Pendants";
      else if (lowerTitle.includes("bracelet")) category = "Bracelets";
      else category = isDiamond ? "Diamond Jewelry" : "Gold Jewelry";
    }
    return category;
  };

  const buildDgrpGtmItem = () => ({
    item_id: getNumericId(product?.shopifyId || product?.id),
    shopify_product_id: activeVariant?.sku || product?.sku || "",
    variant_id: String(getNumericId(activeVariant?.id)),
    item_name: product?.title || "Jewelry Item",
    item_variant: activeVariant?.title || displayKarat,
    item_brand: "Lucira Jewelry",
    item_category: "",
    price: Number(currentPrice || activeVariant?.price || 0),
    quantity: 1,
    category: resolveDgrpCategory(),
    index: 0,
  });

  const buildDgrpPaymentItem = () => ({
    item_id: getNumericId(product?.shopifyId || product?.id),
    variant_id: getNumericId(activeVariant?.id),
    item_name: product?.title || "Jewelry Item",
    item_variant: activeVariant?.title || displayKarat,
    item_brand: "Lucira Jewelry",
    item_category: "",
    price: Number(currentPrice || activeVariant?.price || 0),
    quantity: 1,
    category: resolveDgrpCategory(),
    index: 0,
  });

  // Create a Zoho CRM deal once the logged-in customer enters Step 2 (Checkout) —
  // fires immediately if already logged in, or right after login completes.
  useEffect(() => {
    if (!isOpen || step !== 2 || zohoDealFiredRef.current) return;
    if (!user && !accessToken) return;

    const mobile = user?.phone || user?.mobile || addressForm.phone || "";
    if (!mobile) return;

    zohoDealFiredRef.current = true;
    sendDgrpZohoDeal({
      firstName: user?.firstName || addressForm.firstName || "",
      lastName: user?.lastName || addressForm.lastName || "",
      fullName: user?.name || "",
      mobile,
      email: user?.email || addressForm.email || "",
      productName: product?.title || "",
      productHandle: product?.handle || "",
      variantId: activeVariant?.id ? String(getNumericId(activeVariant.id)) : "",
      sku: activeVariant?.sku || product?.sku || "",
      variant: activeVariant?.title || displayKarat,
      karat: displayKarat,
      productPrice: Number(currentPrice || activeVariant?.price || 0),
      advanceAmount: Number(advanceAmount || 0),
      monthlyEmi: Number(monthlyEmi || 0),
      tenureMonths: Number(tenureMonths || 6),
      lockedGoldRate: Number(effectiveGoldRate || lockedGoldRate || 0),
      address: addressForm.address1 || "",
      city: addressForm.city || "",
      state: addressForm.province || "",
      zip: addressForm.zip || "",
    });
  }, [
    isOpen,
    step,
    user,
    accessToken,
    addressForm.firstName,
    addressForm.lastName,
    addressForm.phone,
    addressForm.email,
    addressForm.address1,
    addressForm.city,
    addressForm.province,
    addressForm.zip,
    product?.title,
    product?.handle,
    product?.sku,
    activeVariant?.id,
    activeVariant?.sku,
    activeVariant?.title,
    activeVariant?.price,
    currentPrice,
    advanceAmount,
    monthlyEmi,
    tenureMonths,
    effectiveGoldRate,
    lockedGoldRate,
    displayKarat,
  ]);

  const handleContinueToStep2 = () => {
    fireDrawerPromoClick("DGRP Continue to Step 2", "DGRP Drawer Step 1");
    const openStep2 = () => {
      setStep(2);
      try {
        pushBeginCheckout({
          payment_type: "DGRP",
          send_to: "G-K6H0NZ4YJ8",
          value: Number(advanceAmount || 0),
          currency: "INR",
          items: [buildDgrpGtmItem()],
          coupon: "NA",
        });
        pushDgrpEvent("dgrp_checkout_started", {
          product_id: String(product?.shopifyId || product?.id || ""),
          product_name: product?.title || "",
          sku: activeVariant?.sku || "",
          product_price: formatGtmPrice(currentPrice || activeVariant?.price || 0),
          advance_amount: formatGtmPrice(advanceAmount),
          monthly_emi: formatGtmPrice(monthlyEmi),
          tenure_months: Number(tenureMonths || 6),
          locked_gold_rate: Number(effectiveGoldRate || lockedGoldRate || 0),
          karat: displayKarat,
        });
      } catch (e) {
        console.warn("[DGRP] begin_checkout push failed:", e);
      }
    };
    if (
      requireLogin(
        openStep2,
        {
          overrideHeading: "Login to Lock Gold Rate",
          overrideSubtext: "",
          overrideButtonText: "CONTINUE",
        }
      )
    ) {
      return;
    }
    openStep2();
  };

  // Handle Pay 10% Advance via Razorpay
  const handlePayAdvance = async () => {
    fireDrawerPromoClick("DGRP Pay Advance Clicked", "DGRP Drawer Step 2");
    if (!agreedToTerms) {
      setTermsError(true);
      setShowTerms(true);
      toast.error("Please read and accept the terms to continue");
      requestAnimationFrame(() => {
        setTimeout(() => {
          termsConsentRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
        }, 60);
      });
      return;
    }
    if (
      requireLogin(
        () => {},
        {
          overrideHeading: "Login to Lock Gold Rate",
          overrideSubtext: "",
          overrideButtonText: "CONTINUE",
        }
      )
    ) {
      return;
    }

    if (deliveryMethod === "delivery") {
      const validationError = validateAddressForm(addressForm);
      if (validationError) {
        toast.error(validationError);
        return;
      }
      if (checkingPincode) {
        toast.error("Checking pincode delivery, please wait a moment...");
        return;
      }
      if (!isDeliverable || !(await checkPincodeDeliverability(trimmedZip))) {
        toast.error("We are not delivering products to this pincode. Please choose another address or Pickup.");
        return;
      }
      if (!sameAsBilling) {
        const billingError = validateAddressForm(billingForm);
        if (billingError) {
          toast.error(`Billing address: ${billingError}`);
          return;
        }
      }
    } else {
      const cleanPhone = (addressForm.phone || "").replace(/\D/g, "");
      if (!cleanPhone || cleanPhone.length !== 10 || !/^[6-9]\d{9}$/.test(cleanPhone)) {
        toast.error("Please enter a valid 10-digit Indian mobile number");
        return;
      }
      if (!pickup.selectedStore) {
        toast.error("Please find and select a store for pickup");
        return;
      }
    }

    try {
      setLoading(true);
      const isScriptLoaded = await loadRazorpayScript();
      if (!isScriptLoaded || !window.Razorpay) {
        throw new Error("Unable to initialize payment gateway. Please check your connection.");
      }

      const resolvedAddress = deliveryMethod === "pickup"
        ? {
            delivery_method: "pickup",
            is_company: false,
            first_name: addressForm.firstName,
            last_name: addressForm.lastName,
            store_id: pickup.selectedStore?.id || "",
            store_name: pickup.selectedStore?.name || pickup.selectedStore?.code || "",
            address_line: pickup.selectedStore?.address || "",
            landmark: pickup.selectedStore?.name || "",
            pincode: pickup.selectedStore?.zip || "",
            city: pickup.selectedStore?.city || "",
            state: pickup.selectedStore?.state || "",
            country: "India",
            mobile: addressForm.phone,
            email: addressForm.email,
          }
        : {
            delivery_method: "delivery",
            is_company: isCompanyPurchase,
            company: isCompanyPurchase ? addressForm.company : "",
            gstin: isCompanyPurchase ? addressForm.gstin : "",
            first_name: addressForm.firstName,
            last_name: addressForm.lastName,
            address_line: addressForm.address1,
            landmark: addressForm.address2,
            pincode: addressForm.zip,
            city: addressForm.city,
            state: addressForm.province,
            country: "India",
            mobile: addressForm.phone,
            email: addressForm.email,
          };

      const resolvedBillingAddress =
        deliveryMethod === "delivery" && !sameAsBilling
          ? {
              delivery_method: "delivery",
              is_company: isCompanyPurchase,
              company: isCompanyPurchase ? billingForm.company || addressForm.company : "",
              gstin: isCompanyPurchase ? billingForm.gstin || addressForm.gstin : "",
              first_name: billingForm.firstName,
              last_name: billingForm.lastName,
              address_line: billingForm.address1,
              landmark: billingForm.address2,
              pincode: billingForm.zip,
              city: billingForm.city,
              state: billingForm.province,
              country: "India",
              mobile: billingForm.phone,
              email: billingForm.email || addressForm.email,
            }
          : null;

      const raw = priceBreakup || {};
      const fallbackWeight = activeVariant?.metafields?.metal_weight || "0";
      const fallbackDiamondPcs = activeVariant?.metafields?.diamonds?.reduce((acc, d) => acc + (parseInt(d.pieces) || 0), 0) || 0;
      const diamondCharges = raw?.raw_breakup?.diamond?.final || 0;
      const diamondCaratVal = Number(
        raw?.raw_breakup?.diamond?.carat ??
        raw?.raw_breakup?.diamond?.total_carat ??
        activeVariant?.metafields?.diamond_carat ??
        0
      );
      const diamondPcsVal =
        raw?.raw_breakup?.diamond?.pcs ??
        raw?.raw_breakup?.diamond?.total_pcs ??
        fallbackDiamondPcs ??
        0;

      const orderPayload = {
        product: {
          id: product?.id || product?.shopifyId,
          variantId: activeVariant?.id,
          title: product?.title || "Jewelry Item",
          image: activeVariant?.image?.url || product?.featuredImage?.url || (product?.media && product?.media[0]?.url) || "",
          sku: activeVariant?.sku || product?.sku || "",
          metal_purity: activeKarat || activeVariant?.metafields?.metal_purity || "18KT",
          metal_color: activeColor || activeVariant?.metafields?.metal_color || "Yellow Gold",
          // Real gold weight only (no made-up default): the rate lock and pre-close savings use it.
          metal_weight: Number(raw?.raw_breakup?.metal?.weight || fallbackWeight || 0),
          diamond_carat: diamondCaratVal,
          is_diamond: isDiamond,
          goldPricePerGram: effectiveGoldRate || raw?.raw_breakup?.metal?.rate_per_gram || lockedGoldRate || 0,
          goldWeight: raw?.raw_breakup?.metal?.weight || parseFloat(fallbackWeight) || 0,
          goldPrice: raw?.raw_breakup?.metal?.cost || 0,
          makingCharges: raw?.raw_breakup?.making_charges?.final || 0,
          diamondCharges: diamondCharges,
          gst: raw?.raw_breakup?.gst?.amount || 0,
          finalPrice: currentPrice || activeVariant?.price || 0,
          diamondTotalPcs: diamondPcsVal,
          diamondTotalCarat: diamondCaratVal,
          shippingDate: shippingDate || "",
          variantTitle: activeVariant?.title || `${activeKarat || "18KT"} ${activeColor || "Yellow Gold"}${selectedSize ? " / " + selectedSize : ""}`,
          color: activeColor || activeVariant?.metafields?.metal_color || "",
          karat: activeKarat || activeVariant?.metafields?.metal_purity || "",
          size: selectedSize || "",
        },
        product_price: currentPrice,
        locked_gold_rate: effectiveGoldRate || lockedGoldRate,
        is_diamond: isDiamond,
        agreed_to_terms: Boolean(agreedToTerms),
        customer: {
          user_id: user?.id || null,
          first_name: addressForm.firstName,
          last_name: addressForm.lastName,
          email: addressForm.email,
          mobile: addressForm.phone,
        },
        shipping_address: resolvedAddress,
        ...(resolvedBillingAddress ? { billing_address: resolvedBillingAddress } : {}),
      };

      const orderData = await createDgrpAdvanceOrder(orderPayload);

      if (!orderData || !orderData.orderId) {
        throw new Error(orderData?.error || orderData?.message || "Failed to create advance payment order");
      }

      const razorpayOptions = {
        key: orderData.key,
        // Checkout closes after 15 min: the locked rate is not held open (backend also expires it at 30).
        timeout: 900,
        amount: orderData.amount,
        currency: "INR",
        name: "Lucira Jewelry",
        description: `10% Gold Rate Protection Advance: ${product?.title?.slice(0, 30)}`,
        order_id: orderData.orderId,
        prefill: {
          name: `${addressForm.firstName} ${addressForm.lastName}`.trim(),
          email: addressForm.email,
          contact: addressForm.phone,
        },
        theme: {
          color: "#5A413F",
        },
        notes: {
          delivery_method: deliveryMethod,
          shipping_address: deliveryMethod === "pickup"
            ? `Pickup at ${pickup.selectedStore?.name}: ${pickup.selectedStore?.address}, ${pickup.selectedStore?.city}`
            : `${addressForm.address1}, ${addressForm.address2 ? addressForm.address2 + ", " : ""}${addressForm.city}, ${addressForm.province} - ${addressForm.zip}`,
        },
        handler: async function (response) {
          setIsRazorpayOpen(false);
          try {
            setLoading(true);
            const verifyPayload = {
              dgrpOrderId: orderData.dgrpOrderId,
              draftId: orderData.draftId,
              razorpayPaymentId: response.razorpay_payment_id,
              razorpayOrderId: response.razorpay_order_id,
              razorpaySignature: response.razorpay_signature,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_order_id: response.razorpay_order_id,
              razorpay_signature: response.razorpay_signature,
              // No plan details: the backend builds the plan from the order it saved (server-priced).
            };

            const verifyRes = await verifyDgrpAdvancePayment(verifyPayload);
            if (!verifyRes?.success) {
              throw new Error(
                verifyRes?.error || verifyRes?.message || "Payment verification failed. Please contact support."
              );
            }
            try {
              const item = buildDgrpGtmItem();
              pushPurchase({
                transaction_id: response.razorpay_payment_id || orderData.dgrpOrderId || "",
                currency: "INR",
                value: formatGtmPrice(advanceAmount),
                payment_type: "DGRP",
                order_type: "dgrp",
                items: [item],
              });
              pushDgrpEvent("dgrp_booking_complete", {
                dgrp_order_id: orderData.dgrpOrderId || "",
                razorpay_order_id: response.razorpay_order_id || "",
                razorpay_payment_id: response.razorpay_payment_id || "",
                product_id: String(product?.shopifyId || product?.id || ""),
                product_name: product?.title || "",
                sku: activeVariant?.sku || "",
                product_price: formatGtmPrice(currentPrice || activeVariant?.price || 0),
                advance_amount: formatGtmPrice(advanceAmount),
                monthly_emi: formatGtmPrice(monthlyEmi),
                tenure_months: Number(tenureMonths || 6),
                locked_gold_rate: Number(effectiveGoldRate || lockedGoldRate || 0),
                karat: displayKarat,
                delivery_method: deliveryMethod,
                mobile: addressForm.phone || "",
              });
            } catch (gtmErr) {
              console.warn("[DGRP] purchase push failed:", gtmErr);
            }
            toast.success("10% Down payment received! Gold rate successfully locked.");
            setStep(3);
          } catch (verifyErr) {
            console.error("Advance verification error:", verifyErr);
            toast.error(verifyErr.message || "Payment verification failed. Please contact support.");
          } finally {
            setLoading(false);
          }
        },
        modal: {
          ondismiss: () => {
            setIsRazorpayOpen(false);
            setLoading(false);
            toast.info("Payment window closed.");
          },
          confirm_close: false,
          escape: true,
          backdropclose: true,
        },
      };

      const rzp = new window.Razorpay(razorpayOptions);
      rzp.on("payment.failed", function (response) {
        try {
          pushPaymentFailure({
            currency: "INR",
            value: formatGtmPrice(advanceAmount),
            payment_type: "DGRP 10% Advance",
            order_id: orderData.dgrpOrderId || orderData.orderId || "",
            error_code: response.error?.code || "",
            error_description: response.error?.description || "Payment failed",
          });
        } catch (gtmErr) {
          console.warn("[DGRP] payment failure push failed:", gtmErr);
        }
        toast.error(response.error?.description || "Payment failed");
        setIsRazorpayOpen(false);
        setLoading(false);
      });

      try {
        pushAddPaymentInfo({
          payment_type: "DGRP",
          value: Number(advanceAmount || 0),
          currency: "INR",
          coupon: "NA",
          loyalty_points: 0,
          send_to: "G-K6H0NZ4YJ8",
          items: [buildDgrpPaymentItem()],
        });
      } catch (gtmErr) {
        console.warn("[DGRP] add_payment_info push failed:", gtmErr);
      }

      setIsRazorpayOpen(true);
      rzp.open();
    } catch (err) {
      console.error("Advance order error:", err);
      toast.error(err.message || "Failed to process payment");
      setIsRazorpayOpen(false);
      setLoading(false);
    }
  };

  const productImgSrc =
    activeVariant?.image?.url ||
    product?.featuredImage?.url ||
    (product?.media && product?.media[0]?.url) ||
    "";

  return (
    <>
      {isOpen && (
        <div
          aria-hidden="true"
          className="fixed inset-0 bg-black/45 z-[599] transition-opacity duration-200"
          onClick={() => {
            if (shouldBlockOutsideClose()) return;
            onClose?.();
          }}
        />
      )}
      <Sheet
        open={isOpen}
        modal={false}
        onOpenChange={(open) => {
          if (!open) {
            if (shouldBlockOutsideClose()) return;
            onClose?.();
          }
        }}
      >
      <SheetContent
        side="right"
        className="dgrp-drawer-sheet w-full sm:max-w-[440px] p-0 flex flex-col h-full max-h-[100dvh] bg-white border-l border-zinc-200 z-[600] overflow-hidden gap-0"
        style={{ maxWidth: "440px" }}
        showCloseButton={false}
        onPointerDownOutside={(e) => {
          if (shouldBlockOutsideClose(e)) {
            e.preventDefault();
          }
        }}
        onInteractOutside={(e) => {
          if (shouldBlockOutsideClose(e)) {
            e.preventDefault();
          }
        }}
        onFocusOutside={(e) => {
          if (!shouldBlockOutsideClose(e)) {
            e.preventDefault();
          }
        }}
      >
        {/* Scoped CSS for smooth Digi Gold Drawer transitions in this file */}
        <style dangerouslySetInnerHTML={{ __html: `
          @keyframes dgrpSheetSlideIn {
            0% {
              transform: translate3d(100%, 0, 0);
            }
            100% {
              transform: translate3d(0, 0, 0);
            }
          }

          @keyframes dgrpSheetSlideOut {
            0% {
              transform: translate3d(0, 0, 0);
            }
            100% {
              transform: translate3d(100%, 0, 0);
            }
          }

          @keyframes dgrpOverlayFadeIn {
            0% {
              opacity: 0;
            }
            100% {
              opacity: 1;
            }
          }

          @keyframes dgrpOverlayFadeOut {
            0% {
              opacity: 1;
            }
            100% {
              opacity: 0;
            }
          }

          @keyframes dgrpStepEnter {
            0% {
              opacity: 0;
              transform: translateY(6px);
            }
            100% {
              opacity: 1;
              transform: translateY(0);
            }
          }

          /* Smooth slide-in and slide-out for DGRP drawer */
          .dgrp-drawer-sheet[data-state="open"] {
            animation: dgrpSheetSlideIn 400ms cubic-bezier(0.16, 1, 0.3, 1) forwards !important;
            will-change: transform;
          }

          .dgrp-drawer-sheet[data-state="closed"] {
            animation: dgrpSheetSlideOut 300ms cubic-bezier(0.16, 1, 0.3, 1) forwards !important;
            will-change: transform;
          }

          /* Smooth overlay fade */
          body:has(.dgrp-drawer-sheet) [data-slot="sheet-overlay"][data-state="open"] {
            animation: dgrpOverlayFadeIn 350ms cubic-bezier(0.16, 1, 0.3, 1) forwards !important;
          }

          body:has(.dgrp-drawer-sheet) [data-slot="sheet-overlay"][data-state="closed"] {
            animation: dgrpOverlayFadeOut 250ms cubic-bezier(0.16, 1, 0.3, 1) forwards !important;
          }

          .dgrp-step-transition {
            animation: dgrpStepEnter 280ms cubic-bezier(0.16, 1, 0.3, 1) forwards;
          }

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
        `}} />

        <SheetTitle className="sr-only">Double Gold Rate Protection</SheetTitle>

        {/* Header Bar */}
        <div className="shrink-0 flex items-center justify-between bg-white px-5 sm:px-6 pt-5 pb-3 font-figtree border-b border-zinc-100/60 transition-colors">
          <div className="flex items-center gap-1.5">
            {step === 2 && (
              <button
                type="button"
                onClick={() => setStep(1)}
                className="flex size-7 -ml-1 items-center justify-center rounded-full text-zinc-600 hover:bg-zinc-100 hover:text-black transition-colors cursor-pointer"
                aria-label="Back to Offer"
              >
                <ChevronLeft size={19} strokeWidth={2} />
              </button>
            )}
            <h2 className="font-abhaya text-2xl font-semibold tracking-tight text-[#1F1918]">
              {step === 2 ? "Checkout" : "Double Gold Rate Protection"}
            </h2>
          </div>
          <button
            onClick={onClose}
            className="flex size-8 items-center justify-center rounded-full text-zinc-700 hover:bg-zinc-100 hover:text-black transition-colors cursor-pointer"
            aria-label="Close"
          >
            <X size={20} strokeWidth={1.8} />
          </button>
        </div>

        {/* Scrollable Body Content */}
        <div className={`flex-1 overflow-y-auto min-h-0 overscroll-contain ${step === 2 ? "bg-white" : "bg-[#F5F5F5]"}`}>

        {/* ───────────────────────────────────────────────────────────── */}
        {/* STEP 1: Offer Breakdown (Exact Figma Frame 1 Design) */}
        {/* ───────────────────────────────────────────────────────────── */}
        {step === 1 && (
          <div className="px-4 sm:px-5 pb-6 pt-3.5 space-y-3.5 font-figtree dgrp-step-transition">
            {/* Live Gold Rate Banner */}
            <div className="rounded-[12px] bg-white shadow-[0_2px_8px_rgba(28,25,23,0.06)] px-3.5 py-2.5 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="relative size-8 rounded-full overflow-hidden shrink-0">
                  <Image
                    loader={shopifyLoader}
                    src={DGRP_ASSETS.goldIcon}
                    alt={currentRateLabel}
                    width={64}
                    height={64}
                    className="size-full object-cover"
                    priority
                  />
                </div>
                <div>
                  <p className="text-[11px] font-semibold text-[#2D201E] leading-tight">
                    {currentRateLabel}
                  </p>
                  <p className="text-[9.5px] text-[#7A6A64] mt-0.5">
                    {rateUpdatedLabel}
                  </p>
                </div>
              </div>
              <div className="rounded-[8px] bg-[#FAF8F6] border border-[#EDE6E0] px-2.5 py-1 text-[11.5px] font-bold text-[#2D201E] tracking-tight shadow-none">
                ₹{formatPrice(effectiveGoldRate)}/gm
              </div>
            </div>

            {/* Installment plan summary: everything the customer commits to */}
            <div className="rounded-[14px] bg-white p-3.5 sm:p-4">
              <div className="flex items-start gap-3">
                <div className="relative size-[68px] shrink-0 overflow-hidden rounded-[8px] bg-white">
                  {productImgSrc ? (
                    <Image
                      loader={productImgSrc.includes("cdn.shopify.com") ? shopifyLoader : undefined}
                      src={productImgSrc}
                      alt={product?.title || "Selected jewelry"}
                      fill
                      className="object-contain p-1"
                      unoptimized={!productImgSrc.includes("cdn.shopify.com")}
                    />
                  ) : null}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-[#5A413F]">
                    Installment plan
                  </p>
                  <p className="mt-1 text-[22px] sm:text-[24px] font-semibold leading-none text-[#1C1917]">
                    ₹{formatPrice(monthlyEmi)}
                    <span className="text-[13px] font-medium text-[#4A3F3D]">/month</span>
                  </p>
                  <p className="mt-1 text-[12px] text-[#4A3F3D]">
                    for {tenureMonths} months, after ₹{formatPrice(advanceAmount)} today
                  </p>
                  {product?.title ? (
                    <p className="mt-1 truncate text-[11px] text-[#7A6A64]">{product.title}</p>
                  ) : null}
                </div>
              </div>

              <div className="mt-3 space-y-1.5 border-t border-[#EFECE9] pt-3 text-[12.5px]">
                <div className="flex items-center justify-between">
                  <span className="text-[#4A3F3D]">Pay today (10% down payment)</span>
                  <span className="font-semibold text-[#1C1917]">₹{formatPrice(advanceAmount)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#4A3F3D]">Monthly installment</span>
                  <span className="font-semibold text-[#1C1917]">
                    ₹{formatPrice(monthlyEmi)} &times; {tenureMonths}
                  </span>
                </div>
                {firstDue ? (
                  <div className="flex items-center justify-between">
                    <span className="text-[#4A3F3D]">First installment due</span>
                    <span className="font-semibold text-[#1C1917]">{formatDueDate(firstDue.dueDate)}</span>
                  </div>
                ) : null}
                <div className="flex items-center justify-between">
                  <span className="text-[#4A3F3D]">Total</span>
                  <span className="font-semibold text-[#1C1917]">₹{formatPrice(currentPrice)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-[#4A3F3D]">
                    <Gift size={13} className="text-[#5A413F]" />
                    {giftLabel}
                  </span>
                  <span className="font-semibold text-[#189351]">Free</span>
                </div>
              </div>
            </div>

            {/* How it works: what happens if the gold rate goes up or down after locking.
                The info icon opens a fuller explanation with a chart. */}
            <div className="font-figtree">
              <div className="flex items-center gap-1.5">
                <h4 className="text-[14px] font-semibold tracking-tight text-[#1C1917]">
                  How it works if you lock gold at ₹{formatPrice(effectiveGoldRate)}/gm
                </h4>
                <button
                  type="button"
                  onClick={() => setShowRateExplainer((v) => !v)}
                  aria-expanded={showRateExplainer}
                  aria-controls="dgrp-rate-explainer"
                  aria-label={showRateExplainer ? "Hide how your rate is protected" : "Show how your rate is protected"}
                  className={`-m-1 shrink-0 rounded-full p-1 transition-colors cursor-pointer ${showRateExplainer ? "text-[#5A413F]" : "text-[#8A6A3A] hover:text-[#5A413F]"}`}
                >
                  <Info size={16} />
                </button>
              </div>
              <div className="mt-0.5 flex items-center justify-between gap-3">
                <p className="text-[11.5px] text-[#7A6A64]">Example gold rates, for illustration only.</p>
                {/* Full explainer page. New tab, so the booking in this drawer is not lost. */}
                <a
                  href="/pages/double-gold-rate-protection"
                  target="_blank"
                  rel="noopener"
                  onClick={() =>
                    pushPromoClick({
                      creative_name: "dgrp drawer view details",
                      location_id: "product_page",
                      promo_id: "double-gold-rate-protection",
                      promo_name: "View details",
                    })
                  }
                  className="inline-flex shrink-0 items-center gap-0.5 text-[11.5px] font-semibold text-[#5A413F] underline underline-offset-2 hover:text-[#3E2C2A]"
                >
                  View details
                  <ArrowUpRight size={13} aria-hidden="true" />
                </a>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2.5">
                {/* Gold rate goes up */}
                <div className="flex flex-col rounded-[14px] bg-white p-3">
                  <div className="flex items-center gap-1.5 text-[11.5px] font-semibold text-[#8A6A3A]">
                    <TrendingUp size={14} />
                    If gold rate goes up
                  </div>
                  <p className="mt-1.5 text-[11.5px] text-[#7A6A64]">Market rate</p>
                  <p className="text-[16px] font-semibold leading-tight text-[#1C1917]">₹{formatPrice(rateHighSim)}/gm</p>
                  <div className="mt-3 rounded-[9px] bg-[#FBF3EA] px-2.5 py-2">
                    <p className="text-[11px] text-[#7A6A64]">You pay only</p>
                    <p className="text-[14px] font-semibold text-[#5A413F]">₹{formatPrice(effectiveGoldRate)}/gm</p>
                  </div>
                </div>

                {/* Gold rate goes down */}
                <div className="flex flex-col rounded-[14px] bg-white p-3">
                  <div className="flex items-center gap-1.5 text-[11.5px] font-semibold text-[#189351]">
                    <TrendingDown size={14} />
                    If gold rate goes down
                  </div>
                  <p className="mt-1.5 text-[11.5px] text-[#7A6A64]">Market rate</p>
                  <p className="text-[16px] font-semibold leading-tight text-[#1C1917]">₹{formatPrice(rateLowSim)}/gm</p>
                  <div className="mt-3 rounded-[9px] bg-[#ECF8F1] px-2.5 py-2">
                    <p className="text-[11px] text-[#5C6B63]">Pay balance early at</p>
                    <p className="text-[14px] font-semibold text-[#189351]">₹{formatPrice(rateLowSim)}/gm</p>
                  </div>
                </div>
              </div>

              <div className="mt-3.5 flex items-center gap-3 text-[11.5px] font-medium text-[#5A413F]">
                <span className="h-px flex-1 bg-[#DDD7D2]" />
                You win whichever way gold moves
                <span className="h-px flex-1 bg-[#DDD7D2]" />
              </div>

              {/* Fuller explanation: chart of the locked rate against the market going either way */}
              {showRateExplainer && (
                <section ref={rateExplainerRef} id="dgrp-rate-explainer" className="mt-3.5 rounded-[14px] bg-white p-3.5 sm:p-4">
                  <div className="flex items-baseline justify-between gap-3">
                    <h4 className="text-[14px] font-semibold text-[#1C1917]">How your rate is protected</h4>
                    <span className="shrink-0 text-[11px] text-[#7A6A64]">Illustrative rates</span>
                  </div>

                  <svg
                    viewBox="0 0 320 116"
                    className="mt-3 block h-auto w-full"
                    role="img"
                    aria-label={`Locked at ₹${formatPrice(effectiveGoldRate)} per gram. If gold rises to ₹${formatPrice(rateHighSim)} you still pay the locked rate; if it falls to ₹${formatPrice(rateLowSim)} you can pay early at the lower rate.`}
                  >
                    {/* zone above the locked rate: the rise you are protected from */}
                    <path d="M16 58 C 90 56, 130 36, 190 36 S 270 18, 300 16 L 300 58 Z" fill="#EFE7DF" opacity="0.6" />
                    {/* locked rate */}
                    <line x1="0" y1="58" x2="320" y2="58" stroke="#8A6A3A" strokeWidth="1.25" strokeDasharray="4 4" />
                    {/* market rises */}
                    <path d="M16 58 C 90 56, 130 36, 190 36 S 270 18, 300 16" fill="none" stroke="#5A413F" strokeWidth="1.75" strokeLinecap="round" />
                    {/* market falls */}
                    <path d="M16 58 C 90 60, 130 78, 190 80 S 270 96, 300 98" fill="none" stroke="#189351" strokeWidth="1.75" strokeLinecap="round" />
                    <circle cx="16" cy="58" r="3.5" fill="#5A413F" />
                    <circle cx="300" cy="16" r="3.5" fill="#5A413F" />
                    <circle cx="300" cy="98" r="3.5" fill="#189351" />
                    <text x="316" y="53" fontSize="10.5" fill="#8A6A3A" textAnchor="end">Locked ₹{formatPrice(effectiveGoldRate)}</text>
                    <text x="292" y="12" fontSize="10.5" fill="#5A413F" textAnchor="end">₹{formatPrice(rateHighSim)}</text>
                    <text x="292" y="112" fontSize="10.5" fill="#189351" textAnchor="end">₹{formatPrice(rateLowSim)}</text>
                  </svg>

                  <div className="mt-3 space-y-2 border-t border-[#EFECE9] pt-3 text-[12.5px]">
                    <div className="flex items-start justify-between gap-3">
                      <span className="flex items-center gap-1.5 text-[#4A3F3D]">
                        <TrendingUp size={14} className="shrink-0 text-[#5A413F]" />
                        Gold rises to ₹{formatPrice(rateHighSim)}/gm
                      </span>
                      <span className="shrink-0 text-right font-semibold text-[#1C1917]">
                        You pay ₹{formatPrice(effectiveGoldRate)}/gm
                      </span>
                    </div>
                    <div className="flex items-start justify-between gap-3">
                      <span className="flex items-center gap-1.5 text-[#4A3F3D]">
                        <TrendingDown size={14} className="shrink-0 text-[#189351]" />
                        Gold falls to ₹{formatPrice(rateLowSim)}/gm
                      </span>
                      <span className="shrink-0 text-right font-semibold text-[#189351]">
                        Pay early at ₹{formatPrice(rateLowSim)}/gm
                      </span>
                    </div>
                  </div>

                  <p className="mt-3 text-[11.5px] text-[#7A6A64]">
                    If gold falls, pay your full balance early to get the lower rate. No interest, no processing fee and no penalty for paying early.
                  </p>
                </section>
              )}
            </div>

            {termsBlock}
          </div>
        )}

        {/* ───────────────────────────────────────────────────────────── */}
        {/* STEP 2: Address & Payment */}
        {/* ───────────────────────────────────────────────────────────── */}
        {step === 2 && (
          <div className="p-4 sm:p-5 space-y-4 font-figtree dgrp-step-transition">
            {/* Breakdown Summary Card */}
            <div className="rounded-[12px] bg-[#FAFAFA] p-3.5 space-y-2.5 text-[12.5px]">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-[#4A3F3D]">
                  <Calendar size={14} className="text-[#5A413F] shrink-0" />
                  10% Down Payment
                </span>
                <span className="font-semibold text-[#1C1917] tabular-nums">₹{formatPrice(advanceAmount)}</span>
              </div>

              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-[#4A3F3D]">
                  <CreditCard size={14} className="text-[#5A413F] shrink-0" />
                  Monthly Installment
                </span>
                <span className="font-semibold text-[#1C1917] tabular-nums">₹{formatPrice(monthlyEmi)}</span>
              </div>

              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-[#4A3F3D]">
                  <Clock size={14} className="text-[#5A413F] shrink-0" />
                  Total Installment ({tenureMonths} months)
                </span>
                <span className="font-semibold text-[#1C1917] tabular-nums">₹{formatPrice(totalInstallmentSum)}</span>
              </div>

              {giftLabel && (
                <div className="flex items-center justify-between pt-2 border-t border-zinc-200/60 text-[#4A3F3D]">
                  <span className="flex items-center gap-2">
                    <Gift size={14} className="text-[#189351] shrink-0" />
                    <span className="font-medium text-[#1C1917]">{giftLabel}</span>
                  </span>
                  <span className="font-semibold text-[#189351] tabular-nums shrink-0">
                    Free <span className="line-through text-zinc-400 font-normal ml-1">₹10,000</span>
                  </span>
                </div>
              )}
            </div>

            {/* Payment Schedule Card */}
            <div className="rounded-[12px] bg-[#FAFAFA] overflow-hidden">
              <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 border-b border-zinc-200/60">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#2D201E]">
                  Payment Schedule
                </p>
                <span className="text-[11px] font-medium text-[#7A6A64]">
                  Today + {tenureMonths} EMIs
                </span>
              </div>

              <div className="divide-y divide-zinc-200/50 text-[12.5px]">
                <div className="flex items-center justify-between bg-[#F3EFEA]/70 px-3.5 py-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="size-2 rounded-full bg-[#5A413F] shrink-0" />
                    <div className="min-w-0">
                      <span className="font-semibold text-[#2D201E]">Today</span>
                      <span className="text-[#7A6A64]"> · 10% down payment</span>
                    </div>
                  </div>
                  <span className="font-bold text-[#5A413F] tabular-nums shrink-0">₹{formatPrice(advanceAmount)}</span>
                </div>

                {schedule.map((row) => (
                  <div key={row.number} className="flex items-center justify-between px-3.5 py-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="size-2 rounded-full border-[1.5px] border-[#C9B9AD] bg-white shrink-0" />
                      <span className="text-[#4A3F3D] truncate">
                        <span className="font-medium text-[#2D201E]">{formatDueDate(row.dueDate)}</span>
                        <span className="text-[#8C7B75]"> · {row.label}</span>
                      </span>
                    </div>
                    <span className="font-semibold text-[#1C1917] tabular-nums shrink-0">₹{formatPrice(row.amount)}</span>
                  </div>
                ))}
              </div>

              <div className="flex items-center gap-2 border-t border-zinc-200/60 px-3.5 py-2.5 text-[11.5px] text-[#6B5A54]">
                <Truck size={13} className="shrink-0 text-[#5A413F]" />
                <span>Your order will be delivered within 20 days of your final payment.</span>
              </div>
            </div>

            {/* Delivery Method Tabs — matching checkout shipping page */}
            <div className="pt-1">
              <label className="block mb-2 text-[10.5px] sm:text-[11px] font-semibold uppercase tracking-wider text-zinc-800 font-figtree">
                DELIVERY METHOD
              </label>

              <div className="flex w-full gap-2 relative z-10 -mb-[1px]">
                <button
                  type="button"
                  onClick={() => setDeliveryMethod("delivery")}
                  className={`relative flex-1 flex items-center justify-center gap-1.5 py-2.5 text-[12px] sm:text-[12.5px] transition-all cursor-pointer font-figtree rounded-t-[8px] rounded-b-none ${
                    deliveryMethod === "delivery"
                      ? "bg-[#F5F5F5] text-[#5A413F] font-semibold"
                      : "bg-transparent text-zinc-500 font-medium hover:bg-zinc-50 hover:text-zinc-800"
                  }`}
                >
                  <svg width="14" height="11" viewBox="0 0 15 12" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <path d="M8.5 9.83333V1.83333C8.5 1.47971 8.35952 1.14057 8.10948 0.890524C7.85943 0.640476 7.52029 0.5 7.16667 0.5H1.83333C1.47971 0.5 1.14057 0.640476 0.890524 0.890524C0.640476 1.14057 0.5 1.47971 0.5 1.83333V9.16667C0.5 9.34348 0.570238 9.51305 0.695262 9.63807C0.820286 9.7631 0.989856 9.83333 1.16667 9.83333H2.5M2.5 9.83333C2.5 10.5697 3.09695 11.1667 3.83333 11.1667C4.56971 11.1667 5.16667 10.5697 5.16667 9.83333M2.5 9.83333C2.5 9.09695 3.09695 8.5 3.83333 8.5C4.56971 8.5 5.16667 9.09695 5.16667 9.83333M9.16667 9.83333H5.16667M9.16667 9.83333C9.16667 10.5697 9.76362 11.1667 10.5 11.1667C11.2364 11.1667 11.8333 10.5697 11.8333 9.83333M9.16667 9.83333C9.16667 9.09695 9.76362 8.5 10.5 8.5C11.2364 8.5 11.8333 9.09695 11.8333 9.83333M11.8333 9.83333H13.1667C13.3435 9.83333 13.513 9.7631 13.6381 9.63807C13.7631 9.51305 13.8333 9.34348 13.8333 9.16667V6.73333C13.8331 6.58204 13.7813 6.43534 13.6867 6.31733L11.3667 3.41733C11.3043 3.33925 11.2252 3.27619 11.1352 3.2328C11.0452 3.18941 10.9466 3.16681 10.8467 3.16667H8.5" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  <span>Delivery</span>
                  {deliveryMethod === "delivery" && (
                    <>
                      <div className="absolute bottom-0 -left-3 w-3 h-3 text-[#F5F5F5]">
                        <svg viewBox="0 0 12 12" fill="currentColor"><path d="M12 12V0C12 6.627 6.627 12 0 12h12z" /></svg>
                      </div>
                      <div className="absolute bottom-0 -right-3 w-3 h-3 text-[#F5F5F5]">
                        <svg viewBox="0 0 12 12" fill="currentColor"><path d="M0 12V0c0 6.627 5.373 12 12 12H0z" /></svg>
                      </div>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setDeliveryMethod("pickup")}
                  className={`relative flex-1 flex items-center justify-center gap-1.5 py-2.5 text-[12px] sm:text-[12.5px] transition-all cursor-pointer font-figtree rounded-t-[8px] rounded-b-none ${
                    deliveryMethod === "pickup"
                      ? "bg-[#F5F5F5] text-[#5A413F] font-semibold"
                      : "bg-transparent text-zinc-500 font-medium hover:bg-zinc-50 hover:text-zinc-800"
                  }`}
                >
                  <svg width="11" height="14" viewBox="0 0 12 15" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <path d="M6.234 13.6993C7.474 12.6287 11.1667 9.162 11.1667 5.83333C11.1667 4.41885 10.6048 3.06229 9.60457 2.0621C8.60438 1.0619 7.24782 0.5 5.83333 0.5C4.41885 0.5 3.06229 1.0619 2.0621 2.0621C1.0619 3.06229 0.5 4.41885 0.5 5.83333C0.5 9.162 4.19267 12.6287 5.43267 13.6993C5.54818 13.7862 5.6888 13.8332 5.83333 13.8332C5.97787 13.8332 6.11848 13.7862 6.234 13.6993Z" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" />
                    <path d="M5.83333 7.83333C6.9379 7.83333 7.83333 6.9379 7.83333 5.83333C7.83333 4.72876 6.9379 3.83333 5.83333 3.83333C4.72876 3.83333 3.83333 4.72876 3.83333 5.83333C3.83333 6.9379 4.72876 7.83333 5.83333 7.83333Z" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  <span>Pickup</span>
                  {deliveryMethod === "pickup" && (
                    <>
                      <div className="absolute bottom-0 -left-3 w-3 h-3 text-[#F5F5F5]">
                        <svg viewBox="0 0 12 12" fill="currentColor"><path d="M12 12V0C12 6.627 6.627 12 0 12h12z" /></svg>
                      </div>
                      <div className="absolute bottom-0 -right-3 w-3 h-3 text-[#F5F5F5]">
                        <svg viewBox="0 0 12 12" fill="currentColor"><path d="M0 12V0c0 6.627 5.373 12 12 12H0z" /></svg>
                      </div>
                    </>
                  )}
                </button>
              </div>

              {/* Tab Body */}
              <div className="bg-[#F5F5F5] -mx-4 sm:-mx-5 px-4 sm:px-5 py-3.5 rounded-b-[10px] space-y-3">
                {deliveryMethod === "delivery" ? (
                  <div className="space-y-3 font-figtree">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-figtree text-[13px] sm:text-[13.5px] font-semibold text-[#1C1917]">
                        {addressMode === "edit"
                          ? "Edit Shipping Address"
                          : addressMode === "add" && hasSavedAddresses
                          ? "Add New Address"
                          : "Shipping Address"}
                      </h3>
                      {hasSavedAddresses && addressMode === "list" && (
                        <button
                          type="button"
                          onClick={handleStartAddAddress}
                          className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#5A413F] hover:text-[#3E2C2A] transition-colors cursor-pointer"
                        >
                          <Plus size={14} />
                          <span>Add New</span>
                        </button>
                      )}
                      {hasSavedAddresses && addressMode !== "list" && (
                        <button
                          type="button"
                          onClick={handleCancelAddressForm}
                          className="text-[12px] font-medium text-zinc-500 hover:text-zinc-800 transition-colors cursor-pointer"
                        >
                          Back to saved
                        </button>
                      )}
                    </div>

                    {loadingAddresses && !hasSavedAddresses ? (
                      <div className="flex items-center gap-2 rounded-[8px] border border-zinc-200 bg-white px-3.5 py-3 text-[12px] text-zinc-500">
                        <Loader2 className="size-3.5 animate-spin text-[#5A413F]" />
                        <span>Loading saved addresses...</span>
                      </div>
                    ) : hasSavedAddresses && addressMode === "list" ? (
                      <div className="space-y-2">
                        {addresses.map((addr) => {
                          const isSelected = sameAddressId(addr.id, selectedAddressId);
                          const fullName = [addr.firstName, addr.lastName].filter(Boolean).join(" ").trim() || "Saved Address";
                          const cityStateZip = [addr.city, addr.province].filter(Boolean).join(", ") + (addr.zip ? ` - ${addr.zip}` : "");
                          const displayPhone = toTenDigit(addr.phone || user?.phone || user?.mobile || "");
                          return (
                            <div
                              key={addr.id}
                              role="button"
                              tabIndex={0}
                              onClick={() => handleSelectSavedAddress(addr)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter" || e.key === " ") {
                                  e.preventDefault();
                                  handleSelectSavedAddress(addr);
                                }
                              }}
                              className={`rounded-[10px] border p-3 transition-all cursor-pointer ${
                                isSelected
                                  ? "bg-white border-[#5A413F] ring-1 ring-[#5A413F]/15 shadow-xs"
                                  : "bg-white/80 border-zinc-200 hover:border-zinc-300"
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex items-start gap-2.5 min-w-0">
                                  <span
                                    className={`mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border ${
                                      isSelected ? "border-[#5A413F]" : "border-zinc-300"
                                    }`}
                                  >
                                    {isSelected && <span className="size-2 rounded-full bg-[#5A413F]" />}
                                  </span>
                                  <div className="min-w-0 space-y-0.5">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span className="text-[13px] font-semibold text-[#1C1917] leading-snug">
                                        {fullName}
                                      </span>
                                      {addr.isDefault && (
                                        <span className="rounded-full bg-[#F5EDE6] px-2 py-0.5 text-[10px] font-semibold text-[#5A413F]">
                                          Default
                                        </span>
                                      )}
                                    </div>
                                    {addr.company && (
                                      <p className="text-[11.5px] font-medium text-zinc-600">{addr.company}</p>
                                    )}
                                    <p className="text-[12px] text-zinc-600 leading-relaxed">
                                      {addr.address1}
                                      {addr.address2 ? `, ${addr.address2}` : ""}
                                    </p>
                                    {cityStateZip && (
                                      <p className="text-[12px] text-zinc-600">{cityStateZip}</p>
                                    )}
                                    {displayPhone && (
                                      <p className="text-[11.5px] text-zinc-500 pt-0.5">+91 {displayPhone}</p>
                                    )}
                                  </div>
                                </div>

                                <button
                                  type="button"
                                  onClick={(e) => handleStartEditAddress(addr, e)}
                                  className="inline-flex shrink-0 items-center gap-1 rounded-[6px] border border-zinc-200 bg-white px-2 py-1 text-[11px] font-medium text-zinc-600 hover:border-[#5A413F]/40 hover:text-[#5A413F] transition-colors cursor-pointer"
                                >
                                  <Pencil size={11} />
                                  <span>Edit</span>
                                </button>
                              </div>
                            </div>
                          );
                        })}

                        {hasCompleteZip && !checkingPincode && !isDeliverable && (
                          <div className="p-3 rounded-[8px] bg-red-50 border border-red-200 flex items-center gap-2 text-red-700">
                            <XCircle className="size-4 shrink-0 text-red-600" />
                            <p className="text-[11.5px] font-semibold leading-snug">
                              Not deliverable at pincode {trimmedZip}. Please edit this address, choose another, or switch to Pickup.
                            </p>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        {/* Purchasing for Company Toggle */}
                        <div className="flex items-center justify-between gap-3 py-0.5">
                          <label
                            htmlFor="drawer-company-purchase"
                            className="text-[12px] font-medium font-figtree text-zinc-500 cursor-pointer"
                          >
                            Purchasing for / under Company
                          </label>
                          <div className="scale-85 origin-right">
                            <ToggleSwitch
                              id="drawer-company-purchase"
                              checked={isCompanyPurchase}
                              onCheckedChange={(next) => {
                                setIsCompanyPurchase(next);
                                if (!next) {
                                  setAddressForm((prev) => ({ ...prev, company: "", gstin: "" }));
                                }
                              }}
                            />
                          </div>
                        </div>

                        {/* Form Inputs Grid */}
                        <div className="grid grid-cols-2 gap-2">
                          <Input
                            placeholder="First Name *"
                            value={addressForm.firstName}
                            onChange={(e) => updateAddressField("firstName", e.target.value)}
                            className="h-[38px] rounded-[6px] border border-zinc-200 bg-white font-figtree text-[12.5px] text-zinc-900 placeholder:text-zinc-400 px-2.5 shadow-none focus-visible:ring-0 focus-visible:border-[#5A413F]"
                          />
                          <Input
                            placeholder="Last Name *"
                            value={addressForm.lastName}
                            onChange={(e) => updateAddressField("lastName", e.target.value)}
                            className="h-[38px] rounded-[6px] border border-zinc-200 bg-white font-figtree text-[12.5px] text-zinc-900 placeholder:text-zinc-400 px-2.5 shadow-none focus-visible:ring-0 focus-visible:border-[#5A413F]"
                          />

                          {isCompanyPurchase && (
                            <>
                              <div className="col-span-2">
                                <Input
                                  placeholder="Company Name *"
                                  value={addressForm.company}
                                  onChange={(e) => updateAddressField("company", e.target.value)}
                                  className="h-[38px] rounded-[6px] border border-zinc-200 bg-white font-figtree text-[12.5px] text-zinc-900 placeholder:text-zinc-400 px-2.5 shadow-none focus-visible:ring-0 focus-visible:border-[#5A413F]"
                                />
                              </div>
                              <div className="col-span-2">
                                <Input
                                  placeholder="GSTIN (Optional)"
                                  value={addressForm.gstin}
                                  onChange={(e) => updateAddressField("gstin", e.target.value.toUpperCase())}
                                  maxLength={15}
                                  className="h-[38px] rounded-[6px] border border-zinc-200 bg-white font-figtree text-[12.5px] text-zinc-900 placeholder:text-zinc-400 px-2.5 shadow-none focus-visible:ring-0 focus-visible:border-[#5A413F]"
                                />
                              </div>
                            </>
                          )}

                          <div className="col-span-2">
                            <Input
                              placeholder="Address *"
                              value={addressForm.address1}
                              onChange={(e) => updateAddressField("address1", e.target.value)}
                              className="h-[38px] rounded-[6px] border border-zinc-200 bg-white font-figtree text-[12.5px] text-zinc-900 placeholder:text-zinc-400 px-2.5 shadow-none focus-visible:ring-0 focus-visible:border-[#5A413F]"
                            />
                          </div>

                          <div className="col-span-2">
                            <Input
                              placeholder="Landmark (Optional)"
                              value={addressForm.address2}
                              onChange={(e) => updateAddressField("address2", e.target.value)}
                              className="h-[38px] rounded-[6px] border border-zinc-200 bg-white font-figtree text-[12.5px] text-zinc-900 placeholder:text-zinc-400 px-2.5 shadow-none focus-visible:ring-0 focus-visible:border-[#5A413F]"
                            />
                          </div>

                          <Input
                            placeholder="Pincode *"
                            value={addressForm.zip}
                            maxLength={6}
                            onChange={(e) => handlePincodeChange(e.target.value)}
                            className={`h-[38px] rounded-[6px] border bg-white font-figtree text-[12.5px] text-zinc-900 placeholder:text-zinc-400 px-2.5 shadow-none focus-visible:ring-0 ${
                              hasCompleteZip && !checkingPincode && !isDeliverable
                                ? "border-red-400 focus-visible:border-red-500"
                                : "border-zinc-200 focus-visible:border-[#5A413F]"
                            }`}
                          />
                          <Input
                            placeholder="City *"
                            value={addressForm.city}
                            onChange={(e) => updateAddressField("city", e.target.value)}
                            className="h-[38px] rounded-[6px] border border-zinc-200 bg-white font-figtree text-[12.5px] text-zinc-900 placeholder:text-zinc-400 px-2.5 shadow-none focus-visible:ring-0 focus-visible:border-[#5A413F]"
                          />

                          <div className="relative w-full">
                            <select
                              value={addressForm.province}
                              onChange={(e) => updateAddressField("province", e.target.value)}
                              className="w-full h-[38px] appearance-none rounded-[6px] border border-zinc-200 bg-white font-figtree text-[12.5px] text-zinc-900 placeholder:text-zinc-400 px-2.5 pr-8 outline-none shadow-none focus-visible:ring-0 focus-visible:border-[#5A413F] cursor-pointer"
                            >
                              <option value="" disabled className="text-zinc-400">
                                State *
                              </option>
                              {INDIAN_STATES.map((state) => (
                                <option key={state} value={state} className="text-zinc-900">
                                  {state}
                                </option>
                              ))}
                            </select>
                            <ChevronDown className="text-zinc-500 pointer-events-none absolute top-1/2 right-2.5 size-3.5 -translate-y-1/2" />
                          </div>

                          <Input
                            value="India"
                            readOnly
                            className="h-[38px] rounded-[6px] border border-zinc-200 bg-white font-figtree text-[12.5px] text-zinc-500 px-2.5 shadow-none cursor-default"
                          />

                          <div className="col-span-2 flex items-center px-2.5 h-[38px] rounded-[6px] border border-zinc-200 bg-white font-figtree text-[12.5px]">
                            <span className="text-zinc-900 mr-2 text-[12.5px] font-medium select-none">+91</span>
                            <input
                              type="tel"
                              placeholder="Phone *"
                              value={addressForm.phone}
                              maxLength={10}
                              onChange={(e) => updateAddressField("phone", cleanPhoneInput(e.target.value))}
                              className="h-full grow bg-transparent outline-none text-[12.5px] font-figtree text-zinc-900 placeholder:text-zinc-400"
                            />
                          </div>

                          <div className="col-span-2">
                            <Input
                              type="email"
                              placeholder="Mail Id"
                              value={addressForm.email}
                              onChange={(e) => updateAddressField("email", e.target.value)}
                              className="h-[38px] rounded-[6px] border border-zinc-200 bg-white font-figtree text-[12.5px] text-zinc-900 placeholder:text-zinc-400 px-2.5 shadow-none focus-visible:ring-0 focus-visible:border-[#5A413F]"
                            />
                          </div>
                        </div>

                        {hasCompleteZip && !checkingPincode && !isDeliverable && (
                          <div className="p-3 rounded-[8px] bg-red-50 border border-red-200 flex items-center gap-2 text-red-700">
                            <XCircle className="size-4 shrink-0 text-red-600" />
                            <p className="text-[11.5px] font-semibold leading-snug">
                              Not deliverable at pincode {trimmedZip}. Please try another pincode or switch to Pickup.
                            </p>
                          </div>
                        )}

                        {/* Default Address Checkbox */}
                        <div className="flex items-center gap-2 pt-0.5">
                          <Checkbox
                            id="drawer-make-default"
                            checked={makeDefault}
                            onCheckedChange={(checked) => setMakeDefault(Boolean(checked))}
                            className="size-3.5 rounded-[3px] border-zinc-300 data-[state=checked]:bg-[#5A413F] data-[state=checked]:border-[#5A413F]"
                          />
                          <label
                            htmlFor="drawer-make-default"
                            className="text-[11.5px] font-figtree font-medium text-zinc-500 cursor-pointer select-none"
                          >
                            Use this as my Default Shopping Address
                          </label>
                        </div>

                        {/* Save / Update Address Actions */}
                        <div className="flex items-center gap-2 pt-0.5">
                          {hasSavedAddresses && (
                            <Button
                              type="button"
                              onClick={handleCancelAddressForm}
                              disabled={isSavingAddress}
                              className="h-[38px] px-4 bg-white hover:bg-zinc-50 border border-zinc-300 text-zinc-700 font-figtree font-medium text-[12.5px] rounded-[6px] transition-colors shadow-none cursor-pointer"
                            >
                              Cancel
                            </Button>
                          )}
                          <Button
                            type="button"
                            onClick={handleSaveAddressClick}
                            disabled={isSavingAddress}
                            className="flex-1 h-[38px] bg-[#5A413F] hover:bg-[#46312F] text-white font-figtree font-medium text-[12.5px] rounded-[6px] transition-colors shadow-none cursor-pointer"
                          >
                            {isSavingAddress ? (
                              <span key="saving" className="inline-flex items-center justify-center">
                                <Loader2 className="size-3.5 animate-spin" />
                              </span>
                            ) : (
                              <span key="idle">{addressMode === "edit" ? "Update Address" : "Save Address"}</span>
                            )}
                          </Button>
                        </div>
                      </div>
                    )}

                    {/* Billing Same as Shipping Toggle */}
                    <div className="flex items-center justify-between gap-3 pt-1">
                      <span className="text-[12px] font-medium font-figtree text-zinc-800">
                        Billing Address same as Shipping Address
                      </span>
                      <div className="scale-85 origin-right">
                        <ToggleSwitch
                          checked={sameAsBilling}
                          onCheckedChange={setSameAsBilling}
                        />
                      </div>
                    </div>

                    {!sameAsBilling && (
                      <div className="space-y-2.5 pt-2 border-t border-zinc-100">
                        <h4 className="font-figtree text-[12.5px] font-medium text-black">
                          Billing Address
                        </h4>
                        <div className="grid grid-cols-2 gap-2">
                          <Input
                            placeholder="First Name *"
                            value={billingForm.firstName}
                            onChange={(e) => updateBillingField("firstName", e.target.value)}
                            className="h-[38px] rounded-[4px] border border-zinc-200 bg-white font-figtree text-[12.5px] text-zinc-900 placeholder:text-zinc-400 px-2.5 shadow-none focus-visible:ring-0 focus-visible:border-zinc-400"
                          />
                          <Input
                            placeholder="Last Name *"
                            value={billingForm.lastName}
                            onChange={(e) => updateBillingField("lastName", e.target.value)}
                            className="h-[38px] rounded-[4px] border border-zinc-200 bg-white font-figtree text-[12.5px] text-zinc-900 placeholder:text-zinc-400 px-2.5 shadow-none focus-visible:ring-0 focus-visible:border-zinc-400"
                          />
                          <div className="col-span-2">
                            <Input
                              placeholder="Billing Address *"
                              value={billingForm.address1}
                              onChange={(e) => updateBillingField("address1", e.target.value)}
                              className="h-[38px] rounded-[4px] border border-zinc-200 bg-white font-figtree text-[12.5px] text-zinc-900 placeholder:text-zinc-400 px-2.5 shadow-none focus-visible:ring-0 focus-visible:border-zinc-400"
                            />
                          </div>
                          <div className="col-span-2">
                            <Input
                              placeholder="Landmark (Optional)"
                              value={billingForm.address2}
                              onChange={(e) => updateBillingField("address2", e.target.value)}
                              className="h-[38px] rounded-[4px] border border-zinc-200 bg-white font-figtree text-[12.5px] text-zinc-900 placeholder:text-zinc-400 px-2.5 shadow-none focus-visible:ring-0 focus-visible:border-zinc-400"
                            />
                          </div>
                          <Input
                            placeholder="Pincode *"
                            value={billingForm.zip}
                            maxLength={6}
                            onChange={(e) => handleBillingPincodeChange(e.target.value)}
                            className="h-[38px] rounded-[4px] border border-zinc-200 bg-white font-figtree text-[12.5px] text-zinc-900 placeholder:text-zinc-400 px-2.5 shadow-none focus-visible:ring-0 focus-visible:border-zinc-400"
                          />
                          <Input
                            placeholder="City *"
                            value={billingForm.city}
                            onChange={(e) => updateBillingField("city", e.target.value)}
                            className="h-[38px] rounded-[4px] border border-zinc-200 bg-white font-figtree text-[12.5px] text-zinc-900 placeholder:text-zinc-400 px-2.5 shadow-none focus-visible:ring-0 focus-visible:border-zinc-400"
                          />
                          <div className="relative w-full">
                            <select
                              value={billingForm.province}
                              onChange={(e) => updateBillingField("province", e.target.value)}
                              className="w-full h-[38px] appearance-none rounded-[4px] border border-zinc-200 bg-white font-figtree text-[12.5px] text-zinc-900 placeholder:text-zinc-400 px-2.5 pr-8 outline-none shadow-none focus-visible:ring-0 focus-visible:border-zinc-400 cursor-pointer"
                            >
                              <option value="" disabled className="text-zinc-400">
                                State *
                              </option>
                              {INDIAN_STATES.map((state) => (
                                <option key={state} value={state} className="text-zinc-900">
                                  {state}
                                </option>
                              ))}
                            </select>
                            <ChevronDown className="text-zinc-500 pointer-events-none absolute top-1/2 right-2.5 size-3.5 -translate-y-1/2" />
                          </div>
                          <Input
                            value="India"
                            readOnly
                            className="h-[38px] rounded-[4px] border border-zinc-200 bg-white font-figtree text-[12.5px] text-zinc-500 px-2.5 shadow-none cursor-default"
                          />
                          <div className="col-span-2 flex items-center px-2.5 h-[38px] rounded-[4px] border border-zinc-200 bg-white font-figtree text-[12.5px]">
                            <span className="text-zinc-900 mr-2 text-[12.5px] font-medium select-none">+91</span>
                            <input
                              type="tel"
                              placeholder="Phone *"
                              value={billingForm.phone}
                              maxLength={10}
                              onChange={(e) => updateBillingField("phone", cleanPhoneInput(e.target.value))}
                              className="h-full grow bg-transparent outline-none text-[12.5px] font-figtree text-zinc-900 placeholder:text-zinc-400"
                            />
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-3 font-figtree">
                    <StorePickupSection
                      isDesktop={false}
                      pickup={pickup}
                      pickupPhone={addressForm.phone}
                      setPickupPhone={(val) => updateAddressField("phone", cleanPhoneInput(val))}
                      cartItems={[{ inStock: true, leadTime: 12 }]}
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Terms: must be accepted before the advance can be paid */}
            <div className="space-y-2 pt-1 font-figtree">
              {termsBlock}
              <div
                ref={termsConsentRef}
                className={`flex items-start gap-2 rounded-[8px] p-2 -mx-2 transition-colors ${
                  termsError ? "bg-red-50/80 ring-1 ring-red-200" : ""
                }`}
              >
                <Checkbox
                  id="dgrp-agree-terms"
                  checked={agreedToTerms}
                  onCheckedChange={(checked) => {
                    setAgreedToTerms(Boolean(checked));
                    if (checked) setTermsError(false);
                  }}
                  className={`mt-0.5 size-4 rounded-[3px] data-[state=checked]:bg-[#5A413F] data-[state=checked]:border-[#5A413F] ${
                    termsError ? "border-red-500" : "border-zinc-300"
                  }`}
                />
                <label
                  htmlFor="dgrp-agree-terms"
                  className={`text-[12px] leading-snug cursor-pointer select-none ${termsError ? "text-red-600" : "text-zinc-700"}`}
                >
                  I have read and agree to the terms, including paying the {tenureMonths} monthly installments
                  in the payment schedule above.
                </label>
              </div>
            </div>

          </div>
        )}

        {/* ───────────────────────────────────────────────────────────── */}
        {/* STEP 3: Success Screen */}
        {/* ───────────────────────────────────────────────────────────── */}
        {step === 3 && (
          <div className="p-8 text-center space-y-6 font-figtree dgrp-step-transition">
            {/* Product Centerpiece */}
            <div className="mx-auto size-40 sm:size-48 relative overflow-hidden rounded-[8px] bg-zinc-50 border border-zinc-200 p-4 shadow-xs flex items-center justify-center">
              {productImgSrc ? (
                <Image
                  loader={productImgSrc.includes("cdn.shopify.com") ? shopifyLoader : undefined}
                  src={productImgSrc}
                  alt={product?.title || "Jewelry piece"}
                  fill
                  className="object-contain p-2"
                  unoptimized={!productImgSrc.includes("cdn.shopify.com")}
                />
              ) : (
                <CheckCircle2 size={64} className="text-emerald-500" />
              )}
            </div>

            {/* "Its Yours" Header */}
            <div className="space-y-2">
              <div className="inline-flex items-center gap-1.5 text-emerald-600 font-semibold text-lg sm:text-xl">
                <CheckCircle2 size={24} className="text-emerald-600" />
                <span>It&apos;s Yours</span>
              </div>
              {firstDue ? (
                <p className="text-sm text-zinc-700 font-medium">
                  Your first installment of ₹{formatPrice(firstDue.amount)} is due on{" "}
                  {formatDueDate(firstDue.dueDate)}.
                </p>
              ) : null}
              <p className="text-xs text-zinc-500 font-medium">
                You can see and pay every installment from My Account.
              </p>
            </div>

            {/* Go to My Account CTA */}
            <Button
              onClick={() => {
                onClose?.();
                router.push("/admin/digi-gold");
              }}
              className="w-full h-[48px] bg-[#523A36] hover:bg-[#422D2A] text-white font-figtree font-semibold uppercase tracking-wider text-[13px] sm:text-[14px] rounded-[6px] transition-colors cursor-pointer shadow-xs"
            >
              GO TO MY ACCOUNT
            </Button>
          </div>
        )}
        </div>

        {/* Fixed / Sticky Bottom Action Bar for Step 1 & Step 2 */}
        {(step === 1 || step === 2) && (
          <div
            className="shrink-0 sticky bottom-0 z-30 bg-white/95 backdrop-blur-sm border-t border-zinc-100 px-5 sm:px-6 py-3 shadow-[0_-4px_16px_rgba(0,0,0,0.06)]"
            style={{ paddingBottom: "max(12px, env(safe-area-inset-bottom))" }}
          >
            {step === 1 && (
              <div className="flex items-center gap-4 font-figtree">
                <div className="shrink-0">
                  <p className="text-[11px] text-[#7A6A64]">Pay today</p>
                  <p className="text-[17px] font-semibold leading-tight text-[#1C1917]">₹{formatPrice(advanceAmount)}</p>
                </div>
                <Button
                  onClick={handleContinueToStep2}
                  className="h-[46px] flex-1 bg-[#523A36] hover:bg-[#422D2A] text-white font-figtree font-semibold uppercase tracking-wider text-[12.5px] sm:text-[13px] rounded-[8px] transition-colors cursor-pointer flex items-center justify-center gap-2 shadow-xs"
                >
                  CONTINUE
                </Button>
              </div>
            )}

            {step === 2 && (
              deliveryMethod === "pickup" && pickup.showStoreDialog ? (
                <Button
                  type="button"
                  onClick={pickup.saveStoreSelection}
                  className="w-full h-[44px] bg-[#523A36] hover:bg-[#422D2A] text-white font-figtree font-semibold uppercase tracking-wider text-[12.5px] sm:text-[13px] rounded-[6px] transition-colors cursor-pointer"
                >
                  {pickup.sortedStores.length === 0 ? "CLOSE" : "CONFIRM"}
                </Button>
              ) : (
                <Button
                  disabled={loading || (deliveryMethod === "delivery" && hasCompleteZip && (checkingPincode || !isDeliverable))}
                  onClick={handlePayAdvance}
                  className="w-full h-[44px] bg-[#523A36] hover:bg-[#422D2A] text-white font-figtree font-semibold uppercase tracking-wider text-[12.5px] sm:text-[13px] rounded-[6px] transition-colors cursor-pointer flex items-center justify-center gap-2 disabled:cursor-not-allowed disabled:opacity-60 shadow-xs"
                >
                  {loading ? (
                    <span key="loading" className="inline-flex items-center justify-center gap-2">
                      <Loader2 size={16} className="animate-spin" />
                      <span>PROCESSING...</span>
                    </span>
                  ) : (
                    <span key="idle">PAY ₹{formatPrice(advanceAmount)}</span>
                  )}
                </Button>
              )
            )}
          </div>
        )}
      </SheetContent>
      </Sheet>
    </>
  );
}
