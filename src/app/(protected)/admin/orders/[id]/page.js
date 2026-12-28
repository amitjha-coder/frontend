"use client";

import { useEffect, useState } from "react";
import { 
  ChevronLeft, 
  ChevronDown,
  Package, 
  Truck, 
  CheckCircle2, 
  Clock, 
  CreditCard,
  MapPin,
  HelpCircle,
  AlertCircle,
  Loader2,
  RefreshCcw,
  ExternalLink,
  Copy,
  Check,
  Calendar,
  Download,
  ShieldCheck,
  Info,
  Coins,
  ArrowRight
} from "lucide-react";
import Image from "next/image";
import shopifyLoader from "@/utils/shopifyLoader";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { toast } from "react-toastify";
import { useSelector } from "react-redux";
import { apiFetch, downloadOrderInvoice } from "@/lib/api";
import { SpecChips, SpecCompareTable } from "@/components/dashboard/OrderSpecsCard";
import { getOrderImage } from "@/lib/utils";
import { isOrderCancelled } from "@/lib/order-status";
import { shopifyStorefrontFetch, toShopifyGid } from "@/lib/shopify-client";

function getClickpostTrackingUrl(waybill, cpId, isReverse = false, ref = null) {
  const path = isReverse ? "/en/reverse" : "/en";
  const cpParam = cpId ? `&cp_id=${encodeURIComponent(cpId)}` : "";
  if (waybill) {
    return `https://lucirajewelry.clickpost.in${path}?waybill=${encodeURIComponent(waybill)}&source=dashboard${cpParam}`;
  }
  if (ref) {
    return `https://lucirajewelry.clickpost.in${path}?order_id=${encodeURIComponent(ref)}&source=dashboard${cpParam}`;
  }
  return "";
}

// Specific query to get order details with handles via Customer
const GET_ORDER_WITH_HANDLES = `
  query getCustomerOrder($customerAccessToken: String!) {
    customer(customerAccessToken: $customerAccessToken) {
      orders(first: 50) {
        edges {
          node {
            id
            orderNumber
            lineItems(first: 20) {
              edges {
                node {
                  title
                  customAttributes {
                    key
                    value
                  }
                  variant {
                    id
                    sku
                    product {
                      handle
                    }
                  }
                }
              }
            }
          }
        }
      }
    }
  }
`;

export default function OrderDetailsPage() {
  const { id } = useParams();
  const { accessToken } = useSelector((state) => state.user);
  const [order, setOrder] = useState(null);
  const [clickpostData, setClickpostData] = useState(null);
  const [showDetailedJourney, setShowDetailedJourney] = useState(false);
  const [sortAscending, setSortAscending] = useState(false);
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(true);
  const [downloadingInvoice, setDownloadingInvoice] = useState(false);
  const [openSpecs, setOpenSpecs] = useState({}); // item index -> ordered vs delivered table open
  const router = useRouter();

  const handleDownloadInvoice = async () => {
    if (downloadingInvoice) return;
    setDownloadingInvoice(true);
    try {
      const { blob, filename } = await downloadOrderInvoice(id, accessToken);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      toast.error(err?.message || "Could not download the invoice. Please try again.");
    } finally {
      setDownloadingInvoice(false);
    }
  };

  const handleCopyWaybill = (text) => {
    if (!text) return;
    try {
      navigator.clipboard.writeText(text);
      setCopied(true);
      toast.success("Tracking number copied!");
      setTimeout(() => setCopied(false), 2000);
    } catch (_) {
      toast.info(text);
    }
  };

  useEffect(() => {
    async function fetchOrderDetails() {
      if (!id) return;
      try {
        setLoading(true);
        
        // 1. Fetch basic order details from our backend
        let orderData = null;
        try {
          const data = await apiFetch(`/api/customer/orders/${id}`);
          orderData = data.order;
        } catch (err) {
          console.warn("[OrderDetails] Backend fetch failed:", err);
        }

        // 2. If handles are missing, fetch them from Shopify Storefront API fallback
        if (orderData && accessToken) {
          console.log("[OrderDetails] Checking handles...");
          const hasMissingHandles = orderData.lineItems?.some(item => !item.handle && !item.productHandle && !item.product_handle);
          
          if (hasMissingHandles) {
            console.log("[OrderDetails] Fetching missing handles from Storefront API...");
            try {
              const sfData = await shopifyStorefrontFetch(GET_ORDER_WITH_HANDLES, {
                customerAccessToken: accessToken
              });

              // Find order by exact ID or orderNumber
              const sfOrder = sfData?.customer?.orders?.edges?.find(e => {
                const node = e.node;
                const nodeNum = String(node.orderNumber);
                const orderDataNum = String(orderData.orderNumber);
                return node.id.includes(id) || nodeNum === orderDataNum;
              })?.node;
              
              if (sfOrder) {
                orderData.lineItems = orderData.lineItems.map(item => {
                  // Match by variant ID first, then by SKU, then by title (case-insensitive)
                  const sfItem = sfOrder.lineItems.edges.find(e => {
                    const sfNode = e.node;
                    const itemVarId = (item.variantId || item.variant?.id || "").split("/").pop();
                    const sfVarId = (sfNode.variant?.id || "").split("/").pop();
                    
                    const skuMatch = item.sku && sfNode.variant?.sku && item.sku === sfNode.variant.sku;
                    const titleMatch = (sfNode.title || "").toLowerCase() === (item.title || "").toLowerCase();
                    
                    return (itemVarId && itemVarId === sfVarId) || skuMatch || titleMatch;
                  })?.node;

                  return {
                    ...item,
                    handle: sfItem?.variant?.product?.handle || item.handle
                  };
                });
              }
            } catch (sfErr) {
              console.warn("[OrderDetails] Storefront fallback failed:", sfErr);
            }
          }
        }

        // 3. Fetch ClickPost tracking status and order status link
        try {
          const lookupTarget = orderData?.orderNumber || id;
          const cpRes = await apiFetch(`/api/clickpost/track/${lookupTarget}`);
          if (cpRes?.success && (cpRes.clickpostUrl || cpRes.waybill || cpRes.tracking)) {
            const isRev = Boolean(cpRes.isReverse || cpRes.is_rvp || cpRes.tracking?.additional?.is_rvp || cpRes.courierName?.toLowerCase().includes("reverse"));
            const partnerId = cpRes.cpId || cpRes.tracking?.additional?.courier_partner_id || (isRev ? 165 : 29) || orderData?.trackingInfo?.cp_id || orderData?.customStatus?.clickpost_courier_partner_id || null;
            const finalUrl = cpRes.clickpostUrl || getClickpostTrackingUrl(cpRes.waybill || orderData?.trackingInfo?.waybill, partnerId, isRev, lookupTarget);
            setClickpostData({
              ...cpRes,
              clickpostUrl: finalUrl
            });
          } else if (orderData?.trackingInfo?.waybill) {
            const isRev = Boolean(orderData.trackingInfo.isReverse || orderData.trackingInfo.is_rvp);
            setClickpostData({
              waybill: orderData.trackingInfo.waybill,
              courierName: orderData.trackingInfo.courier,
              clickpostUrl: orderData.trackingInfo.trackingUrl || getClickpostTrackingUrl(orderData.trackingInfo.waybill, orderData.trackingInfo.cp_id || orderData.customStatus?.clickpost_courier_partner_id, isRev, lookupTarget),
              tracking: null
            });
          }
        } catch (cpErr) {
          console.warn("[OrderDetails] Clickpost fetch error (non-fatal):", cpErr);
          const lookupTarget = orderData?.orderNumber || id;
          if (orderData?.trackingInfo?.waybill) {
            setClickpostData({
              waybill: orderData.trackingInfo.waybill,
              courierName: orderData.trackingInfo.courier,
              clickpostUrl: orderData.trackingInfo.trackingUrl || getClickpostTrackingUrl(orderData.trackingInfo.waybill, orderData.trackingInfo.cp_id || orderData.customStatus?.clickpost_courier_partner_id, false, lookupTarget),
              tracking: null
            });
          }
        }

        setOrder(orderData);
      } catch (err) {
        console.error("Order details fetch error:", err);
        toast.error("Failed to load order details");
      } finally {
        setLoading(false);
      }
    }
    fetchOrderDetails();
  }, [id, accessToken]);

  const handleReturnClick = () => {
    if (isCancelled) {
      toast.info("This order has been cancelled and cannot be returned");
      return;
    }
    if (isDgrpOrder) {
      toast.info("Double Gold Rate Protection orders are eligible for exchange only; money-back refunds do not apply.");
      return;
    }
    if (String(order.fulfillmentStatus || "").toUpperCase() !== 'FULFILLED') {
      toast.info("Returns are available once your order is delivered");
      return;
    }
    router.push(`/admin/orders/${id}/return`);
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] space-y-4">
        <Loader2 className="size-10 animate-spin text-primary" />
        <p className="text-zinc-500 font-bold uppercase tracking-widest text-xs">Loading order details...</p>   
      </div>
    );
  }

  if (!order) {
    return (
      <div className="text-center py-20 font-figtree">
        <AlertCircle size={48} className="mx-auto text-zinc-300 mb-4" />
        <h3 className="text-xl font-bold text-zinc-900">Order not found</h3>
        <Link prefetch={false} href="/admin/orders" className="text-primary hover:underline mt-4 block font-bold uppercase tracking-widest text-xs">
          Back to all orders
        </Link>
      </div>
    );
  }

  const formatCurrency = (amount, currencyCode) => {
    const val = parseFloat(amount || 0);
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: currencyCode || 'INR',
    }).format(val);
  };

  // Sorting logic for items
  const INSURANCE_VARIANT_ID = "gid://shopify/ProductVariant/47709366026458";
  const sortedLineItems = [...(order.lineItems || [])]
   .filter(item => {
     const rawProps = item.properties || item.customAttributes || [];
     const props = Array.isArray(rawProps)
       ? rawProps.reduce((acc, p) => ({ ...acc, [p.key || p.name]: p.value }), {})
       : rawProps;
     return !props['_byj_parent'] && !(props['_byj_group_id'] && !props['_byj_preview']);
   })
   .sort((a, b) => {
     const priceA = parseFloat(a.price?.amount || a.price || 0);
     const priceB = parseFloat(b.price?.amount || b.price || 0);
     return priceB - priceA;
   });

  const insuranceIdx = sortedLineItems.findIndex(item => 
    (item.variantId || item.variant?.id) === INSURANCE_VARIANT_ID || 
    (item.title || "").toLowerCase().includes("insurance")
  );

  if (insuranceIdx !== -1) {
    const insuranceItem = sortedLineItems.splice(insuranceIdx, 1)[0];
    if (sortedLineItems.length >= 1) {
      sortedLineItems.splice(1, 0, insuranceItem);
    } else {
      sortedLineItems.push(insuranceItem);
    }
  }

  // Parse order placed date
  const orderPlacedDate = order.processedAt ? new Date(order.processedAt) : new Date();

  // Helper to parse dates in DD/MM/YYYY or YYYY-MM-DD
  const parseFlexibleDate = (val) => {
    if (!val) return null;
    const s = String(val).trim();
    if (s.includes('/')) {
      const parts = s.split('/');
      if (parts.length === 3) {
        return new Date(`${parts[2]}-${parts[1]}-${parts[0]}`);
      }
    }
    const d = new Date(s);
    return isNaN(d.getTime()) ? null : d;
  };

  // Extract MTO and In-Stock dispatch dates
  let mtoDispatchDate = parseFlexibleDate(order.mtoDispatchDate);
  let inStockDispatchDate = parseFlexibleDate(order.inStockDispatchDate);

  sortedLineItems.forEach(item => {
    const rawProps = item.properties || item.customAttributes || [];
    const props = Array.isArray(rawProps)
      ? rawProps.reduce((acc, p) => ({ ...acc, [p.key || p.name]: p.value }), {})
      : rawProps;
    
    let shipDateStr = item.shippingDate || null;
    if (!shipDateStr) {
      for (const [k, v] of Object.entries(props)) {
        const normK = k.toLowerCase().replace(/[^a-z]/g, '');
        if (normK.includes('shippingdate') || normK.includes('dispatchdate')) {
          shipDateStr = v;
          break;
        }
      }
    }

    if (shipDateStr) {
      const parsed = parseFlexibleDate(shipDateStr);
      if (parsed) {
        const isIns = item.isInsurance || 
                      (item.title || "").toLowerCase().includes("insurance") || 
                      (item.sku || "").toLowerCase().includes("ins");
        if (isIns) {
          if (!inStockDispatchDate || parsed > inStockDispatchDate) inStockDispatchDate = parsed;
        } else {
          if (!mtoDispatchDate || parsed > mtoDispatchDate) mtoDispatchDate = parsed;
        }
      }
    }
  });

  const targetDispatchDate = mtoDispatchDate || inStockDispatchDate || parseFlexibleDate(order.targetDispatchDate);

  const stages = [
    "Order Confirmed",
    "Processing",
    "Manufacturing",
    "Quality Control",
    "Certification",
    "Invoice",
    "Dispatch",
    "In Transit",
    "Out For Delivery",
    "Delivered"
  ];

  const isDeliveredText = (val) => {
    const s = String(val || "").toLowerCase().replace(/[^a-z0-9]/g, "");
    if (!s) return false;
    if (/undeliver|notdeliver|deliveryfail|faileddeliver|deliveryattempt|attempteddeliver|outfordeliver|rto/.test(s)) return false;
    return s === "delivered" || s.startsWith("delivered") || s.startsWith("shipmentdelivered") || s.includes("successfullydelivered");
  };

  const parseScanDate = (val) => {
    if (!val) return null;
    if (val instanceof Date) return isNaN(val.getTime()) ? null : val;
    const s = String(val).trim();
    const normalized = /^\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}(:\d{2})?$/.test(s) ? s.replace(/\s+/, "T") : s;
    const d = new Date(normalized);
    return isNaN(d.getTime()) ? null : d;
  };

  // Extract real courier milestone dates from ClickPost scans (for Dispatch, In Transit, Out For Delivery, Delivered)
  const clickpostScanDates = (() => {
    const dates = {
      5: null, // Dispatch
      6: null, // In Transit
      7: null, // Out For Delivery
      8: null, // Delivered
    };

    const scans = clickpostData?.tracking?.scans || [];
    for (const scan of scans) {
      const bucket = scan.clickpost_status_bucket;
      const desc = (scan.clickpost_status_description || scan.status || scan.remark || "").toLowerCase().replace(/[^a-z0-9]/g, '');
      const t = parseScanDate(scan.timestamp);
      if (!t) continue;

      if (Number(bucket) === 6 || isDeliveredText(desc)) {
        if (!dates[8] || t > dates[8]) dates[8] = t;
      } else if (Number(bucket) === 4 || desc.includes('outfordelivery') || desc.includes('outfordeliver')) {
        if (!dates[7] || t > dates[7]) dates[7] = t;
      } else if (Number(bucket) === 3 || desc.includes('intransit') || desc.includes('transit') || desc.includes('reachedhub') || desc.includes('departed')) {
        if (!dates[6] || t > dates[6]) dates[6] = t;
      } else if (
        Number(bucket) === 2 || 
        desc.includes('pickedup') || 
        desc.includes('dispatched') || 
        desc.includes('pickupdone') || 
        desc.includes('manifested') || 
        desc.includes('inward')
      ) {
        if (!dates[5] || t < dates[5]) dates[5] = t;
      }
    }

    const latest = clickpostData?.tracking?.latest_status;
    if (latest?.timestamp) {
      const lt = parseScanDate(latest.timestamp);
      if (lt) {
        const b = latest.clickpost_status_bucket;
        const d = (latest.clickpost_status_description || latest.status || "").toLowerCase().replace(/[^a-z0-9]/g, '');
        if (Number(b) === 6 || isDeliveredText(d)) {
          if (!dates[8]) dates[8] = lt;
        } else if (Number(b) === 4 || d.includes('outfordelivery')) {
          if (!dates[7]) dates[7] = lt;
        } else if (Number(b) === 3 || d.includes('intransit') || d.includes('transit')) {
          if (!dates[6]) dates[6] = lt;
        } else if (Number(b) === 2 || d.includes('pickedup') || d.includes('dispatched') || d.includes('pickupdone')) {
          if (!dates[5]) dates[5] = lt;
        }
      }
    }

    const additional = clickpostData?.tracking?.additional;
    if (!dates[5] && additional?.pickup_date) {
      const pt = parseScanDate(additional.pickup_date);
      if (pt) dates[5] = pt;
    }

    return dates;
  })();

  // Extract status strings for stage calculation
  const rawStatus = (order.reason_status_description || order.status || "").toLowerCase();
  const normalizedStatus = rawStatus.replace(/[^a-z0-9]/g, '');
  const normalizedOrderStatus = String(order.status || "").toLowerCase().replace(/[^a-z0-9]/g, '');
  // ERP's original milestone text (e.g. "Ready To Invoice") — older records
  // had it collapsed into status "Dispatch", so check it separately.
  const normalizedErpStatus = String(order.erpStatus || "").toLowerCase().replace(/[^a-z0-9]/g, '');
  const isShipStatusText = (s) => s.includes('readytoship') || s.includes('dispatch') || s.includes('shipped') || s.includes('packed');
  const isInvoiceStatusText = (s) => s.includes('invoice') && !isShipStatusText(s);
  const hasInvoice = Boolean(order.invoice?.available);
  const invoiceDate = order.invoice?.documentDate ? new Date(order.invoice.documentDate) : null;

  // Dynamic calculation of milestone dates for all orders (In-stock, Express, MTO)
  // Indices here are the pre-Invoice layout (5 = Dispatch … 8 = Delivered);
  // they're remapped onto `stages` (which has Invoice at 5) right below.
  const baseStageDates = (() => {
    const placed = new Date(orderPlacedDate);
    const placedDay = new Date(placed.getFullYear(), placed.getMonth(), placed.getDate());

    let dispatchDay;
    if (targetDispatchDate && !isNaN(targetDispatchDate.getTime())) {
      dispatchDay = new Date(targetDispatchDate.getFullYear(), targetDispatchDate.getMonth(), targetDispatchDate.getDate());
    } else {
      dispatchDay = new Date(placedDay.getTime() + 10 * 86400000);
    }

    if (dispatchDay < placedDay) {
      dispatchDay = placedDay;
    }

    const diffDays = Math.round((dispatchDay.getTime() - placedDay.getTime()) / 86400000);

    // If actual courier dispatch scan exists from ClickPost or ERP dispatch milestone exists, use it
    const actualDispatch = clickpostScanDates?.[5];
    const erpDispatchDate = (isShipStatusText(normalizedErpStatus || normalizedStatus)) && order.documentDate ? new Date(order.documentDate) : null;
    const effectiveDispatch = actualDispatch || (erpDispatchDate && !isNaN(erpDispatchDate.getTime()) ? erpDispatchDate : dispatchDay);

    if (diffDays <= 0) {
      // In-stock / Same-day shipping: crafting is already complete; everything aligns with dispatch target
      return {
        0: placed,
        1: placed,
        2: placed,
        3: placed,
        4: placed,
        5: effectiveDispatch,
        6: clickpostScanDates?.[6] || null,
        7: clickpostScanDates?.[7] || null,
        8: clickpostScanDates?.[8] || null,
      };
    }

    if (diffDays === 1) {
      // Next-day shipping
      return {
        0: placed,
        1: placed,
        2: placed,
        3: dispatchDay,
        4: dispatchDay,
        5: effectiveDispatch,
        6: clickpostScanDates?.[6] || null,
        7: clickpostScanDates?.[7] || null,
        8: clickpostScanDates?.[8] || null,
      };
    }

    if (diffDays <= 3) {
      // 2-3 days shipping
      const mid1 = new Date(placedDay.getTime() + 1 * 86400000);
      return {
        0: placed,
        1: placed,
        2: mid1,
        3: mid1,
        4: dispatchDay,
        5: effectiveDispatch,
        6: clickpostScanDates?.[6] || null,
        7: clickpostScanDates?.[7] || null,
        8: clickpostScanDates?.[8] || null,
      };
    }

    // MTO / Extended timeline (4+ days)
    const d1 = new Date(placedDay.getTime() + 1 * 86400000); // 1 day after order confirmed (Processing)
    const d2 = new Date(d1.getTime() + 1 * 86400000); // 1 day after processing (Manufacturing starts)
    const d3 = new Date(dispatchDay.getTime() - 2 * 86400000); // 2 days before dispatch (Quality Control)
    const d4 = new Date(dispatchDay.getTime() - 1 * 86400000); // 1 day before dispatch (Certification)

    // Ensure sanity / monotonic progression if timeline is compressed
    const finalD1 = d1 > dispatchDay ? dispatchDay : d1;
    const finalD2 = d2 < finalD1 ? finalD1 : (d2 > dispatchDay ? dispatchDay : d2);
    const finalD3 = d3 < finalD2 ? finalD2 : (d3 > dispatchDay ? dispatchDay : d3);
    const finalD4 = d4 < finalD3 ? finalD3 : (d4 > dispatchDay ? dispatchDay : d4);

    return {
      0: placed,
      1: finalD1,
      2: finalD2,
      3: finalD3,
      4: finalD4,
      5: effectiveDispatch,
      6: clickpostScanDates?.[6] || null,
      7: clickpostScanDates?.[7] || null,
      8: clickpostScanDates?.[8] || null,
    };
  })();

  // Remap onto `stages`: Invoice slots in at 5, Dispatch onwards shift by one.
  const erpInvoiceDate = isInvoiceStatusText(normalizedErpStatus || normalizedStatus) && order.documentDate ? new Date(order.documentDate) : null;
  const resolvedInvoiceDate = (invoiceDate && !isNaN(invoiceDate.getTime()))
    ? invoiceDate
    : (erpInvoiceDate && !isNaN(erpInvoiceDate.getTime()) ? erpInvoiceDate : null);
  const stageDates = {
    0: baseStageDates[0],
    1: baseStageDates[1],
    2: baseStageDates[2],
    3: baseStageDates[3],
    4: baseStageDates[4],
    5: resolvedInvoiceDate || baseStageDates[5], // Invoice (falls back to the dispatch estimate)
    // Dispatch can never precede the invoice — an old dispatch estimate
    // (e.g. 24 Oct) is pushed to the actual invoice date (e.g. 31 Oct).
    6: resolvedInvoiceDate && baseStageDates[5] && baseStageDates[5] < resolvedInvoiceDate
      ? resolvedInvoiceDate
      : baseStageDates[5],
    7: baseStageDates[6], // In Transit
    8: baseStageDates[7], // Out For Delivery
    9: baseStageDates[8], // Delivered
  };

  // Map Shopify, custom ERP & ClickPost live courier tracking to stage index
  let currentStageIndex = 0;
  const isCancelled = isOrderCancelled(order);
  const status = (order.fulfillmentStatus || "").toUpperCase();
  const fStatus = (order.financialStatus || "").toUpperCase();

  const nowTime = Date.now();

  const cpBucket = clickpostData?.tracking?.status_bucket ?? 
                   clickpostData?.tracking?.latest_status?.clickpost_status_bucket ?? 
                   order.customStatus?.clickpost_status_bucket;
  const cpDesc = (
    clickpostData?.tracking?.status_description || 
    clickpostData?.tracking?.latest_status?.clickpost_status_description || 
    clickpostData?.tracking?.latest_status?.status || 
    order.customStatus?.clickpost_status_description || 
    ""
  ).toLowerCase().replace(/[^a-z0-9]/g, '');

  const hasCourierPickup = Boolean(
    (cpBucket && cpBucket >= 2) || 
    cpDesc.includes('pickedup') || 
    cpDesc.includes('dispatched') || 
    clickpostScanDates[5]
  );
  const isFulfilled = status === 'FULFILLED' || status === 'SHIPPED';

  // Check if this order has an active reverse pickup (return/exchange RVP)
  const isReverse = Boolean(
    clickpostData?.isReverse || 
    clickpostData?.is_rvp || 
    clickpostData?.tracking?.additional?.is_rvp || 
    clickpostData?.courierName?.toLowerCase().includes("reverse") ||
    order?.isReverse ||
    order?.trackingInfo?.isReverse ||
    order?.customStatus?.is_rvp ||
    normalizedStatus.includes("rvp") ||
    normalizedStatus.includes("reverse")
  );

  const reverseStages = [
    "Pickup Requested",
    "Out For Pickup",
    "Picked up",
    "Returned"
  ];

  const reverseStageDates = (() => {
    const dates = { 0: null, 1: null, 2: null, 3: null };
    const scans = clickpostData?.tracking?.scans || [];
    for (const scan of scans) {
      const desc = (scan.clickpost_status_description || scan.status || scan.remark || "").toLowerCase().replace(/[^a-z0-9]/g, '');
      const t = scan.timestamp ? new Date(scan.timestamp) : null;
      if (!t || isNaN(t.getTime())) continue;

      if (desc.includes('returned') || (desc.includes('deliver') && !desc.includes('outfordelivery')) || scan.clickpost_status_bucket === 6) {
        if (!dates[3] || t > dates[3]) dates[3] = t;
      } else if (desc.includes('pickedup') || desc.includes('reachedhub') || desc.includes('intransit') || desc.includes('transit')) {
        if (!dates[2] || t > dates[2]) dates[2] = t;
      } else if (desc.includes('outforpickup') || desc.includes('scheduled') || desc.includes('accepted')) {
        if (!dates[1] || t > dates[1]) dates[1] = t;
      } else if (desc.includes('requested') || desc.includes('pickuppending') || desc.includes('orderplaced')) {
        if (!dates[0] || t > dates[0]) dates[0] = t;
      }
    }
    const edd = clickpostData?.tracking?.additional?.courier_partner_edd || clickpostData?.tracking?.additional?.initial_edd_by_carrier;
    if (edd) {
      const ed = new Date(edd);
      if (!isNaN(ed.getTime()) && !dates[3]) dates[3] = ed;
    }
    return dates;
  })();

  let currentReverseStageIndex = 0;
  if (cpBucket === 6 || cpDesc.includes('returned') || (cpDesc.includes('deliver') && !cpDesc.includes('outfordelivery')) || cpDesc.includes('closed') || cpDesc.includes('completed')) {
    currentReverseStageIndex = 3;
  } else if (cpBucket === 3 || cpBucket === 2 || cpDesc.includes('pickedup') || cpDesc.includes('transit') || cpDesc.includes('reachedhub') || cpDesc.includes('departed')) {
    currentReverseStageIndex = 2;
  } else if (cpDesc.includes('outforpickup') || cpDesc.includes('scheduled') || cpDesc.includes('accepted')) {
    currentReverseStageIndex = 1;
  } else {
    currentReverseStageIndex = 0;
  }

  // Upcoming dispatch date guard (e.g. 10 Oct for MTO placed on 22 Sept):
  // Courier hasn't moved yet (cpBucket <= 1). Crafting milestones apply.
  const isBeforeDispatchDate = Boolean(targetDispatchDate && nowTime < stageDates[6]?.getTime());

  const cpBucketNum = cpBucket != null && cpBucket !== "" ? Number(cpBucket) : null;
  const hasFulfillmentWaybill = Boolean(
    Array.isArray(order.fulfillments) &&
      order.fulfillments.some((f) => f.trackingNumber || (f.trackingNumbers && f.trackingNumbers.length > 0))
  );
  const hasCourierTracking = Boolean(
    hasFulfillmentWaybill ||
      order.trackingInfo?.waybill ||
      clickpostData?.waybill ||
      clickpostData?.tracking ||
      order.customStatus?.clickpost_waybill ||
      order.customStatus?.waybill ||
      order.customStatus?.awb ||
      cpBucketNum != null
  );
  const hasDeliveredFulfillment =
    (Array.isArray(order.fulfillments) &&
      order.fulfillments.some((f) => String(f.shipmentStatus || f.shipment_status || "").toLowerCase() === "delivered")) ||
    isDeliveredText(order.trackingInfo?.status);
  const hasOutForDeliveryFulfillment =
    Array.isArray(order.fulfillments) &&
    order.fulfillments.some((f) => String(f.shipmentStatus || f.shipment_status || "").toLowerCase() === "out_for_delivery");
  const hasInTransitFulfillment =
    Array.isArray(order.fulfillments) &&
    order.fulfillments.some((f) => String(f.shipmentStatus || f.shipment_status || "").toLowerCase() === "in_transit");

  // ClickPost live tracking & Shopify delivery checks:
  // From Dispatch onwards, courier orders track In Transit / Out For Delivery / Delivered via ClickPost
  // (or explicit Shopify shipment_status = delivered). Plain Shopify "FULFILLED" only means Delivered
  // for non-courier orders (e.g. in-store / POS pickup with no waybill or ClickPost tracking).
  const isDelivered =
    status === 'DELIVERED' ||
    (status === 'FULFILLED' && !hasCourierTracking) ||
    hasDeliveredFulfillment ||
    cpBucketNum === 6 ||
    isDeliveredText(cpDesc) ||
    isDeliveredText(normalizedOrderStatus) ||
    isDeliveredText(normalizedStatus);
  const isOutForDelivery =
    cpBucketNum === 4 ||
    cpDesc.includes('outfordelivery') ||
    hasOutForDeliveryFulfillment ||
    normalizedOrderStatus.includes('outfordelivery') ||
    normalizedStatus.includes('outfordelivery');
  const isInTransit =
    cpBucketNum === 3 ||
    cpDesc.includes('intransit') ||
    cpDesc.includes('transit') ||
    cpDesc.includes('reachedhub') ||
    cpDesc.includes('departed') ||
    hasInTransitFulfillment ||
    (!isBeforeDispatchDate && (normalizedOrderStatus.includes('transit') || normalizedStatus.includes('transit') || status === 'IN_TRANSIT'));
  // A real "Ready To Invoice" ERP text overrides the legacy collapsed "Dispatch" status.
  const erpSaysInvoiceOnly = isInvoiceStatusText(normalizedErpStatus);
  const isInvoiced = hasInvoice || erpSaysInvoiceOnly || isInvoiceStatusText(normalizedStatus);
  // Once invoiced, Dispatch is reached as soon as its date arrives (e.g. invoice
  // and dispatch both on 31 Oct) — no need to wait for a courier scan.
  const dispatchDate = stageDates[6];
  const dispatchDayStart = dispatchDate && !isNaN(dispatchDate.getTime())
    ? new Date(dispatchDate.getFullYear(), dispatchDate.getMonth(), dispatchDate.getDate()).getTime()
    : null;
  const invoicedAndDispatchDue = isInvoiced && dispatchDayStart !== null && nowTime >= dispatchDayStart;
  const isDispatched = cpBucketNum === 2 || cpDesc.includes('pickedup') || cpDesc.includes('dispatched') || hasCourierPickup || hasFulfillmentWaybill || isFulfilled || (!erpSaysInvoiceOnly && isShipStatusText(normalizedStatus)) || isShipStatusText(normalizedErpStatus) || invoicedAndDispatchDue;

  if (isCancelled) {
    currentStageIndex = 0;
  } else if (isDelivered) {
    currentStageIndex = 9; // Delivered (from ClickPost bucket 6)
  } else if (isOutForDelivery) {
    currentStageIndex = 8; // Out For Delivery (from ClickPost bucket 4)
  } else if (isInTransit) {
    currentStageIndex = 7; // In Transit (from ClickPost bucket 3)
  } else if (isDispatched) {
    currentStageIndex = 6; // Dispatch (from ClickPost bucket 2)
  } else if (isInvoiced) {
    currentStageIndex = 5; // Invoice (OrnaVerse invoice posted / ERP "Ready To Invoice")
  }
  // Manufacturing & crafting milestones
  else if (normalizedStatus.includes('certif') || normalizedStatus.includes('hallmark') || (stageDates[4] && nowTime >= stageDates[4].getTime())) {
    currentStageIndex = 4; // Certification (1 day before dispatch)
  } 
  else if (normalizedStatus.includes('quality') || normalizedStatus.includes('qc') || (stageDates[3] && nowTime >= stageDates[3].getTime())) {
    currentStageIndex = 3; // Quality Control (2 days before dispatch)
  } 
  else if (normalizedStatus.includes('manufactur') || normalizedStatus.includes('production') || normalizedStatus.includes('making') || (stageDates[2] && nowTime >= stageDates[2].getTime())) {
    currentStageIndex = 2; // Manufacturing (1 day after processing)
  } 
  else if (
    normalizedStatus.includes('process') || 
    normalizedStatus.includes('pogenerated') ||
    normalizedStatus.includes('orderplaced') ||
    normalizedStatus.includes('inprogress') ||
    status === 'IN_PROGRESS' ||
    fStatus === 'PAID' ||
    fStatus === 'PARTIALLY_PAID' ||
    (stageDates[1] && nowTime >= stageDates[1].getTime())
  ) {
    currentStageIndex = 1; // Processing / PO Generated
  } else {
    currentStageIndex = 0; // Order Confirmed
  }

  // Active stages and progression (Switching seamlessly if reverse pickup is active)
  const displayStages = isReverse ? reverseStages : stages;
  const activeCurrentIndex = isReverse ? currentReverseStageIndex : currentStageIndex;
  const showInvoiceButton = hasInvoice && !isCancelled;
  const isOrderFulfilled = String(order.fulfillmentStatus || "").toUpperCase() === "FULFILLED";

  // DGRP plan resolution
  const noteAttrs = order.noteAttributes || order.customAttributes || [];
  const attrsMap = {};
  if (Array.isArray(noteAttrs)) {
    noteAttrs.forEach((a) => {
      attrsMap[a.name || a.key] = a.value;
    });
  }
  const tagsStr = typeof order.tags === "string" ? order.tags : Array.isArray(order.tags) ? order.tags.join(",") : "";
  const hasDgrpTag = tagsStr.includes("DGRP") || tagsStr.includes("LOCK_AND_KEY");
  const isDgrpLineItem = (item, properties) => {
    const title = (item.title || item.name || "").toLowerCase();
    if (title.includes("lock & key") || title.includes("dgrp")) return true;
    return Boolean(
      properties["_Plan Type"]?.includes("Lock & Key") ||
      properties["Plan Type"]?.includes("Lock & Key") ||
      properties["_dgrp_plan_code"] ||
      properties["_dgrp_enrolled"]
    );
  };
  const hasDgrpLineItem = (order.lineItems || []).some((item) => {
    const rawProps = item.properties || item.customAttributes || [];
    const props = Array.isArray(rawProps)
      ? rawProps.reduce((acc, p) => ({ ...acc, [p.key || p.name]: p.value }), {})
      : rawProps;
    return isDgrpLineItem(item, props);
  });

  const isDgrpOrder = Boolean(
    order.isDgrp ||
    order.dgrpPlan ||
    hasDgrpTag ||
    attrsMap["payment_gateway"] === "DGRP" ||
    Boolean(attrsMap["dgrp_plan_code"]) ||
    hasDgrpLineItem
  );

  const dgrpPlan = order.dgrpPlan;
  const dgrpPlanCode = dgrpPlan?.plan_code || attrsMap["dgrp_plan_code"] || null;
  const dgrpLockedRate = dgrpPlan?.financials?.locked_gold_rate || attrsMap["dgrp_locked_gold_rate"] || null;
  const dgrpTenure = dgrpPlan?.financials?.installment_tenure_months || attrsMap["dgrp_tenure_months"] || 6;
  const dgrpAdvance = dgrpPlan?.financials?.advance_amount || attrsMap["dgrp_advance_amount"] || (order.totalPrice?.amount ? Math.round(Number(order.totalPrice.amount) * 0.10) : null);
  const dgrpPending = dgrpPlan?.financials?.amount_pending || attrsMap["dgrp_pending_balance"] || (order.totalPrice?.amount && dgrpAdvance ? Number(order.totalPrice.amount) - Number(dgrpAdvance) : null);
  const dgrpMonthlyEmi = dgrpPlan?.financials?.monthly_installment || attrsMap["dgrp_monthly_emi"] || (dgrpPending ? Math.round(Number(dgrpPending) / Number(dgrpTenure)) : null);
  const dgrpStatus = dgrpPlan?.financials?.status || (String(order.financialStatus || "").toUpperCase() === "PAID" ? "completed" : "active");
  const dgrpNextIns = dgrpPlan?.live_metrics?.next_installment || dgrpPlan?.installments?.find((ins) => ins.status === "pending");
  const isDgrpPaymentComplete =
    !isDgrpOrder ||
    ["completed", "pre_closed", "dispatched", "delivered"].includes(dgrpStatus) ||
    String(order.financialStatus || "").toLowerCase() === "paid" ||
    isDelivered ||
    (isOrderFulfilled && !hasCourierTracking);
  const isDgrpPaymentPending = isDgrpOrder && !isCancelled && !isDgrpPaymentComplete;

  // ── Customer-facing summary (first fold) ──
  const fmtShort = (d) => (d && !isNaN(new Date(d).getTime()) ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : null);
  const fmtLong = (d) => (d && !isNaN(new Date(d).getTime()) ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }) : null);
  // 10 detailed stages → 5 phases: Confirmed | Crafting (1-4) | Invoiced (5) | On its way (6-8) | Delivered (9)
  const phaseIndex = currentStageIndex === 0 ? 0 : currentStageIndex <= 4 ? 1 : currentStageIndex === 5 ? 2 : currentStageIndex <= 8 ? 3 : 4;
  const phases = [
    { label: "Confirmed", date: fmtShort(stageDates[0]) },
    { label: "Crafting", date: [fmtShort(stageDates[1]), fmtShort(stageDates[4])].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).join(" – ") || null },
    { label: "Invoiced", date: fmtShort(stageDates[5]) },
    { label: "On its way", date: fmtShort(stageDates[6]) },
    { label: "Delivered", date: fmtShort(stageDates[9]) },
  ];
  const headline = isCancelled
    ? "This order was cancelled"
    : isDgrpPaymentPending
      ? "Your DGRP plan is active"
      : isReverse
        ? (currentReverseStageIndex >= 3 ? "Your return has reached us" : "Your return is on its way back")
        : [
            "Your order is confirmed",
            "Your jewellery is being crafted",
            "Your jewellery is being crafted",
            "Your jewellery is being crafted",
            "Your jewellery is being crafted",
            "Your order is invoiced",
            "Your order has been dispatched",
            "Your order is on its way",
            "Out for delivery today",
            "Your order has been delivered",
          ][currentStageIndex];
  const headlineDetail = isCancelled
    ? (order.cancelledAt ? `Cancelled on ${fmtLong(order.cancelledAt)}` : null)
    : isDgrpPaymentPending
      ? "Order tracking begins after all plan payments are completed"
      : isReverse
        ? (clickpostData?.tracking?.latest_status?.status || "Reverse pickup in progress")
        : currentStageIndex >= 9
          ? (isDgrpOrder
              ? `Delivered ${fmtShort(stageDates[9]) || ""} · Exchange only (no refund)`.replace("Delivered  ·", "Delivered ·")
              : order.returnDeadline && new Date(order.returnDeadline) >= new Date()
                ? `Delivered ${fmtShort(stageDates[9]) || ""} · returns open until ${fmtShort(order.returnDeadline)}`.replace("Delivered  ·", "Delivered ·")
                : `Delivered ${fmtShort(stageDates[9]) || ""}`.trim())
          : currentStageIndex >= 6
            ? (clickpostData?.tracking?.additional?.courier_partner_edd ? `Expected by ${fmtShort(clickpostData.tracking.additional.courier_partner_edd)}` : `Dispatched ${fmtShort(stageDates[6]) || ""}`.trim())
            : stageDates[6] ? `Expected dispatch by ${fmtShort(stageDates[6])}` : null;
  const trackUrl = clickpostData?.clickpostUrl || order.trackingInfo?.trackingUrl || null;
  const showTrackButton = Boolean(trackUrl) && !isCancelled && !isDgrpPaymentPending && (isReverse || currentStageIndex >= 6 || clickpostData?.waybill);
  const [showFullJourney, setShowFullJourney] = [showDetailedJourney, setShowDetailedJourney];

  const isInsuranceLine = (item) =>
    (item.variantId || item.variant?.id) === INSURANCE_VARIANT_ID || (item.title || "").toLowerCase().includes("insurance");
  const productLineItems = sortedLineItems.filter((item) => !isInsuranceLine(item));
  const insuranceLineItem = sortedLineItems.find(isInsuranceLine) || null;

  const paymentStatus = (() => {
    const s = String(order.financialStatus || "").toLowerCase();
    if (s === "paid") return { label: "Paid", tone: "bg-emerald-50 text-emerald-800 border-emerald-200/70" };
    if (s === "partially_paid") return { label: "Partially paid", tone: "bg-amber-50 text-amber-900 border-amber-200/70" };
    if (s === "pending" || s === "authorized") return { label: s === "pending" ? "Payment pending" : "Authorised", tone: "bg-amber-50 text-amber-900 border-amber-200/70" };
    if (s === "refunded") return { label: "Refunded", tone: "bg-zinc-100 text-zinc-700 border-zinc-200" };
    if (s === "partially_refunded") return { label: "Partially refunded", tone: "bg-zinc-100 text-zinc-700 border-zinc-200" };
    if (s === "voided") return { label: "Voided", tone: "bg-red-50 text-red-800 border-red-200/70" };
    return { label: s ? s.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase()) : "—", tone: "bg-zinc-100 text-zinc-700 border-zinc-200" };
  })();
  const paymentMethodLabel = (order.paymentMethods || [])
    .map((m) => {
      const k = String(m).toLowerCase();
      if (k.includes("cash on delivery") || k === "cod") return "Cash on delivery";
      if (k.includes("razorpay")) return "Razorpay (UPI / card / netbanking)";
      if (k.includes("gift")) return "Gift card";
      return String(m).replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());
    })
    .filter((v, i, a) => a.indexOf(v) === i)
    .join(", ");

  const canRequestReturn = !isDgrpOrder && !isCancelled && !isReverse && (isDelivered || (isOrderFulfilled && !hasCourierTracking)) &&
    (!order.returnDeadline || new Date(order.returnDeadline) >= new Date());
  const activeStageDates = isReverse ? reverseStageDates : stageDates;
  const isReverseDelivered = isReverse && activeCurrentIndex >= 4;

  // Ensure index is within bounds
  const progressPct = Math.min(100, (activeCurrentIndex / (displayStages.length - 1)) * 100);

  // ── Items ↔ OrnaVerse specs (Shopify SKU = OrnaVerse item code) ──
  const specItems = order.specs?.items || [];
  const usedSpecIdx = new Set();
  const lineSpecs = productLineItems.map((item) => {
    const sku = String(item.sku || "").trim().toLowerCase();
    const title = String(item.title || "").trim().toLowerCase();
    let idx = specItems.findIndex((s, i) => !usedSpecIdx.has(i) && sku && String(s.itemCode || "").toLowerCase() === sku);
    if (idx < 0) idx = specItems.findIndex((s, i) => !usedSpecIdx.has(i) && title && String(s.itemName || "").toLowerCase() && title.includes(String(s.itemName).toLowerCase()));
    if (idx < 0 && specItems.length === productLineItems.length) idx = specItems.findIndex((s, i) => !usedSpecIdx.has(i));
    if (idx >= 0) usedSpecIdx.add(idx);
    return idx >= 0 ? specItems[idx] : null;
  });
  const unmatchedSpecs = specItems.filter((s, i) => !usedSpecIdx.has(i) && (s.ordered || s.delivered));
  const hasAnySpecs = lineSpecs.some(Boolean) || unmatchedSpecs.length > 0;
  const anyDelivered = specItems.some((s) => s.delivered);

  // ── Money ──
  const currency = order.totalPrice?.currencyCode || "INR";
  const money = (v) => formatCurrency(v, currency);
  const itemsGross = productLineItems.reduce((s, it) => s + parseFloat(it.price?.amount || it.price || 0) * (it.quantity || 1), 0);
  const totalDiscount = parseFloat(order.totalDiscounts || 0);
  const insuranceAmount = insuranceLineItem ? parseFloat(insuranceLineItem.price?.amount || insuranceLineItem.price || 0) : 0;
  const taxAmount = parseFloat(order.totalTax?.amount || order.totalTax || 0);
  const initialsOf = (t) => String(t || "").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "LJ";
  const addr = order.shippingAddress;

  const sectionCard = "bg-white rounded-2xl border border-zinc-100 shadow-[0_2px_12px_rgba(0,0,0,0.02)]";

  return (
    <div className="font-figtree space-y-5 md:space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-700">
      {/* ══════════ Status panel: where is my order? ══════════ */}
      <section className={`${sectionCard} overflow-hidden font-figtree`}>
        <div className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="min-w-0">
            <nav className="flex items-center gap-1.5 text-xs text-zinc-500" aria-label="Breadcrumb">
              <Link prefetch={false} href="/admin/orders" className="inline-flex items-center gap-1 hover:text-zinc-900 transition-colors">
                <ChevronLeft size={14} /> Your orders
              </Link>
              <span className="text-zinc-300">/</span>
              <span className="text-zinc-700 font-medium">Order #{order.orderNumber}</span>
            </nav>

            <h2 className={`font-figtree text-[22px] sm:text-[24px] font-semibold tracking-[-0.015em] leading-snug mt-2 ${isCancelled ? "text-red-700" : "text-zinc-900"}`}>
              {headline}
            </h2>

            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-zinc-500">
              {headlineDetail && (
                <span className="inline-flex items-center gap-1.5 text-zinc-700">
                  {isDelivered && !isReverse ? <CheckCircle2 size={14} className="text-emerald-600 shrink-0" /> : <Clock size={14} className="text-zinc-400 shrink-0" />}
                  {headlineDetail}
                </span>
              )}
              {headlineDetail && <span className="text-zinc-300" aria-hidden="true">·</span>}
              <span>Placed {fmtLong(order.processedAt)}</span>
              {order.invoice?.documentNo && !isCancelled && (
                <>
                  <span className="text-zinc-300" aria-hidden="true">·</span>
                  <span>Invoice {order.invoice.documentNo}</span>
                </>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-2 w-full sm:w-auto sm:justify-end shrink-0">
            {showInvoiceButton && (
              <button
                type="button"
                onClick={handleDownloadInvoice}
                disabled={downloadingInvoice}
                className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2 bg-primary hover:opacity-95 text-primary-foreground rounded-lg text-[13px] font-medium transition-opacity disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
              >
                {downloadingInvoice ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
                {downloadingInvoice ? "Preparing…" : "Invoice"}
              </button>
            )}
            {showTrackButton && (
              <a
                href={trackUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg text-[13px] font-medium transition-colors ${
                  showInvoiceButton
                    ? "bg-white border border-zinc-200 text-zinc-800 hover:bg-zinc-50"
                    : "bg-primary text-primary-foreground hover:opacity-95"
                }`}
              >
                <Truck size={14} /> {isReverse ? "Track return" : "Track"}
              </a>
            )}
            <a
              href="https://wa.me/+917304029488"
              target="_blank"
              rel="noopener noreferrer"
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg text-[13px] font-medium border border-zinc-200 text-zinc-700 hover:bg-zinc-50 transition-colors"
            >
              <HelpCircle size={14} /> Help
            </a>
          </div>
        </div>

        {isCancelled ? (
          <div className="mx-5 sm:mx-6 mb-5 sm:mb-6 bg-red-50/70 text-red-800 px-4 py-3 rounded-lg text-sm flex items-center gap-2.5">
            <AlertCircle size={16} className="shrink-0 text-red-500" />
            <span>
              {order.cancelReason
                ? `Reason: ${String(order.cancelReason).replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase())}. `
                : ""}
              Any payment made will be refunded to your original payment method.
            </span>
          </div>
        ) : isDgrpPaymentPending ? (
          <div className="px-5 sm:px-6 pb-5 sm:pb-6 border-t border-zinc-100 pt-4">
            <div className="rounded-lg bg-[#FAFAFA] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start sm:items-center gap-2.5 text-xs sm:text-[13px] text-zinc-700">
                <Coins size={15} className="text-primary shrink-0 mt-0.5 sm:mt-0" />
                <span>
                  Order tracking and dispatch will begin once your final DGRP payment is completed. Your order will be delivered within 20 days of your final payment.
                </span>
              </div>
              <Link
                prefetch={false}
                href={`/admin/digi-gold${dgrpPlanCode ? `?plan=${dgrpPlanCode}` : ""}`}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-white border border-zinc-200 text-zinc-800 hover:bg-zinc-50 text-xs font-medium shrink-0 whitespace-nowrap transition-colors"
              >
                <span>Pay / View Plan</span>
                <ArrowRight size={13} />
              </Link>
            </div>
          </div>
        ) : (
          <div className="px-5 sm:px-6 pb-5 sm:pb-6 border-t border-zinc-100 pt-5">
            {!isReverse && (
              <>
                {/* Mobile: single clean progress bar + current stage */}
                <div className="sm:hidden" aria-label={`Order progress: ${phases[phaseIndex].label}`}>
                  <div className="flex items-baseline justify-between gap-2 text-xs mb-2">
                    <span className="font-semibold text-zinc-900">{phases[phaseIndex].label}</span>
                    <span className="text-zinc-500 tabular-nums">
                      Step {phaseIndex + 1} of {phases.length}
                      {phases[phaseIndex].date ? ` · ${phases[phaseIndex].date}` : ""}
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-zinc-200 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-500 bg-emerald-600"
                      style={{ width: `${((phaseIndex + 1) / phases.length) * 100}%` }}
                    />
                  </div>
                </div>

                {/* Tablet / Desktop: 5-step horizontal bar */}
                <div className="hidden sm:grid sm:grid-cols-5 gap-4" aria-label={`Order progress: ${phases[phaseIndex].label}`}>
                  {phases.map((p, i) => {
                    const done = i <= phaseIndex;
                    const current = i === phaseIndex;
                    return (
                      <div key={p.label} className="min-w-0">
                        <div className={`h-[3px] rounded-full transition-colors ${done ? "bg-emerald-600" : "bg-zinc-200"}`} />
                        <p className={`mt-2.5 text-[13px] leading-tight truncate ${current ? "font-semibold text-zinc-900" : done ? "font-medium text-zinc-700" : "text-zinc-400"}`}>
                          {p.label}
                        </p>
                        <p className={`text-xs mt-0.5 truncate tabular-nums ${current ? "text-zinc-600" : "text-zinc-400"}`}>
                          {done ? (p.date || "") : (p.date ? `Est. ${p.date}` : "")}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            {(isReverse || showFullJourney) && (
              <div className={!isReverse ? "mt-5 pt-4 border-t border-zinc-100" : ""}>
                <ol>
                  {displayStages.map((stage, index) => {
                    const isCompleted = index <= activeCurrentIndex;
                    const isCurrent = index === activeCurrentIndex;
                    const isLast = index === displayStages.length - 1;
                    const isLineCompleted = index < activeCurrentIndex;
                    const stageDate = activeStageDates[index]
                      ? activeStageDates[index].toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })
                      : !isReverse && isCurrent && order.documentDate
                        ? new Date(order.documentDate).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })
                        : "";

                    return (
                      <li key={stage} className="flex items-stretch">
                        {/* Centered circle + vertical progress line (matches mobile app) */}
                        <div className="flex flex-col items-center w-5 shrink-0">
                          <span
                            className={`size-5 rounded-full flex items-center justify-center shrink-0 z-10 ${
                              isCompleted
                                ? isReverse
                                  ? "bg-amber-600"
                                  : "bg-emerald-600"
                                : "bg-zinc-200"
                            }`}
                          >
                            {isCompleted && <Check size={12} strokeWidth={2.75} className="text-white" />}
                          </span>
                          {!isLast && (
                            <span
                              aria-hidden="true"
                              className={`w-[2px] flex-1 min-h-4 ${
                                isLineCompleted
                                  ? isReverse
                                    ? "bg-amber-600"
                                    : "bg-emerald-600"
                                  : "bg-zinc-200"
                              }`}
                            />
                          )}
                        </div>

                        {/* Stage label, date, and current stage caption */}
                        <div className={`flex-1 min-w-0 ml-3.5 ${!isLast ? "pb-4" : ""}`}>
                          <div className="flex items-center justify-between gap-4 min-h-5 text-[13px]">
                            <span className={isCurrent ? "font-semibold text-zinc-900" : isCompleted ? "font-medium text-zinc-800" : "text-zinc-400"}>
                              {stage}
                            </span>
                            {isCompleted && stageDate && (
                              <span className={`text-xs tabular-nums shrink-0 ${isCurrent ? "text-zinc-700 font-medium" : "text-zinc-400"}`}>
                                {stageDate}
                              </span>
                            )}
                          </div>
                          {isCurrent && (
                            <p className="text-xs text-zinc-500 mt-0.5">
                              {isDelivered && !isReverse
                                ? "Order has been delivered."
                                : isReverse && activeCurrentIndex >= displayStages.length - 1
                                  ? "Return has been completed."
                                  : "Your order is currently in this stage."}
                            </p>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </div>
            )}

            {!isReverse && (
              <button
                type="button"
                onClick={() => setShowFullJourney((v) => !v)}
                aria-expanded={showFullJourney}
                className="mt-4 inline-flex items-center gap-1 text-xs font-medium text-zinc-500 hover:text-zinc-900 focus:outline-none transition-colors cursor-pointer"
              >
                <ChevronDown size={14} className={`transition-transform ${showFullJourney ? "rotate-180" : ""}`} />
                {showFullJourney ? "Hide tracking details" : "View tracking details"}
              </button>
            )}
          </div>
        )}
      </section>

      {/* ClickPost Courier & Delivery Tracking Details */}
      {!isDgrpPaymentPending && (clickpostData?.waybill || clickpostData?.clickpostUrl || clickpostData?.tracking) && (
        isReverse || currentStageIndex >= 6 || (clickpostData.tracking?.scans && clickpostData.tracking.scans.length > 0) ? (
          <div className="bg-white rounded-2xl border border-zinc-100 p-6 md:p-8 shadow-[0_2px_12px_rgba(0,0,0,0.02)]">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-zinc-100">
              <div className="flex items-center gap-3.5">
                <div className={`size-10 rounded-xl flex items-center justify-center shrink-0 ${isReverse ? "bg-amber-50 text-amber-700 border border-amber-200" : "bg-zinc-50 border border-zinc-100 text-zinc-700"}`}>
                  {isReverse ? <RefreshCcw size={18} /> : <Truck size={18} />}
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h4 className="text-sm font-semibold text-zinc-900">
                      {clickpostData.courierName || clickpostData.tracking?.courier_name || (isReverse ? "Sequel Reverse" : "Courier")} {isReverse ? "Reverse Tracking" : "Tracking"}
                    </h4>
                    {(clickpostData.tracking?.latest_status?.status || isReverse) && (
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold tracking-wide ${isReverse ? "bg-amber-100 text-amber-800 border border-amber-200" : "bg-zinc-100 text-zinc-700"}`}>
                        {clickpostData.tracking?.latest_status?.status || (isReverse ? "Reverse Pickup In Transit" : "In Transit")}
                      </span>
                    )}
                  </div>
                  {clickpostData.waybill && (
                    <div className="flex items-center gap-2 mt-0.5 text-xs text-zinc-500">
                      <span>AWB: <strong className="text-zinc-800 font-mono font-medium">{clickpostData.waybill}</strong></span>
                      <button
                        type="button"
                        onClick={() => handleCopyWaybill(clickpostData.waybill)}
                        className="text-zinc-400 hover:text-zinc-700 transition-colors p-0.5"
                        title="Copy AWB number"
                      >
                        {copied ? <Check size={12} className="text-emerald-600" /> : <Copy size={12} />}
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {clickpostData.clickpostUrl && (
                <a
                  href={clickpostData.clickpostUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 px-5 py-2 bg-primary hover:opacity-90 text-primary-foreground text-xs font-semibold rounded-full transition-all shadow-sm shrink-0"
                >
                  <span>{isReverse ? "Track on Sequel / ClickPost" : "Track Your Order"}</span>
                  <ExternalLink size={13} className="text-white/80" />
                </a>
              )}
            </div>

            {/* Live Scans Timeline if available */}
            {clickpostData.tracking?.scans && clickpostData.tracking.scans.length > 0 ? (
              <div className="mt-6 pt-1">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
                  <div className="flex items-center gap-3">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                      Latest Courier Activity
                    </p>
                    {clickpostData.tracking.scans.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setSortAscending((prev) => !prev)}
                        className="text-[11px] font-medium text-zinc-600 hover:text-zinc-900 bg-zinc-100 hover:bg-zinc-200/80 px-2.5 py-0.5 rounded-full transition-colors flex items-center gap-1.5"
                        title="Change chronological order"
                      >
                        <span>{sortAscending ? "Oldest First" : "Newest First"}</span>
                        <span className="text-[10px] text-zinc-400">⇅</span>
                      </button>
                    )}
                  </div>
                  {(() => {
                    const currentHub =
                      clickpostData.tracking?.scans?.find((s) => s.location && s.location !== "—" && s.location.trim() !== "")?.location ||
                      clickpostData.tracking?.current_location ||
                      null;

                    return currentHub ? (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-zinc-100 text-zinc-700 text-xs font-semibold w-fit">
                        <MapPin size={11} className="text-zinc-500 shrink-0" />
                        <span>Current Hub: <strong className="text-zinc-900 font-semibold">{currentHub}</strong></span>
                      </span>
                    ) : null;
                  })()}
                </div>

                <div className="space-y-0">
                  {(() => {
                    const rawScans = clickpostData.tracking.scans;
                    const displayScans = sortAscending ? [...rawScans].reverse() : rawScans;
                    const newestScanTimestamp = rawScans[0]?.timestamp;

                    return displayScans.map((scan, sIdx) => {
                      const scanTime = scan.timestamp ? new Date(scan.timestamp) : null;
                      const formattedDate = scanTime
                        ? `${scanTime.getDate()} ${scanTime.toLocaleDateString('en-IN', { month: 'short' })} ${scanTime.getFullYear()}, ${scanTime.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true }).toLowerCase()}`
                        : "";
                      const isLatest = scan.timestamp === newestScanTimestamp;
                      const isLast = sIdx === displayScans.length - 1;
                      const scanTitle = scan.status || scan.clickpost_status_description || "Checkpoint Update";
                      const hasLocation = scan.location && scan.location !== "—";
                      const hasDistinctRemark = scan.remark && scan.remark.trim().toLowerCase() !== scanTitle.trim().toLowerCase();

                      return (
                        <div key={sIdx} className="flex gap-4 group">
                          {/* Rail column: dot and vertical connecting line perfectly centered together */}
                          <div className="flex flex-col items-center shrink-0 w-4">
                            {/* Segment above dot */}
                            <div
                              className={`w-[2px] shrink-0 ${
                                sIdx === 0 ? "h-1 bg-transparent" : "h-1.5 bg-emerald-400"
                              }`}
                            />

                            {/* Dot */}
                            <div className="size-3.5 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0 z-10 shadow-xs" title="Completed Checkpoint">
                              <Check size={8} strokeWidth={3.5} />
                            </div>

                            {/* Segment below dot: stretches to bottom of row */}
                            <div
                              className={`w-[2px] flex-1 ${
                                isLast ? "bg-transparent" : "bg-emerald-400"
                              }`}
                            />
                          </div>

                          {/* Content column */}
                          <div className={`flex-1 min-w-0 ${isLast ? "pb-1" : "pb-6"}`}>
                            <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
                              <p className={`text-xs font-semibold ${isLatest ? "text-zinc-900" : "text-zinc-800"}`}>
                                {scanTitle}
                                {hasLocation ? ` — ${scan.location}` : ""}
                              </p>
                              {formattedDate && (
                                <span className="text-[11px] text-zinc-400 font-normal shrink-0">
                                  {formattedDate}
                                </span>
                              )}
                            </div>
                            {hasDistinctRemark && (
                              <p className="text-xs text-zinc-500 mt-0.5 leading-relaxed">
                                {scan.remark}
                              </p>
                            )}
                          </div>
                        </div>
                      );
                    });
                  })()}
                </div>
              </div>
            ) : (
              <div className="mt-3 pt-1 text-xs text-zinc-500">
                Shipment is registered with the courier. Click above to view live tracking milestones on ClickPost.
              </div>
            )}
          </div>
        ) : null
      )}

      {/* ══════════ Main: items (left) + order info (right, sticky) ══════════ */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_360px] gap-5 md:gap-6 items-start">
        <div className="space-y-5 md:space-y-6 min-w-0">
          {/* ── DGRP plan ── */}
          {isDgrpOrder && (
            <section className={`${sectionCard} overflow-hidden`}>
              <div className="px-5 sm:px-7 py-4 sm:py-5 border-b border-zinc-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#FAF7F5] text-primary border border-[#EDE3DA]">
                    <Coins size={18} className="text-primary" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-base sm:text-lg font-bold text-primary leading-tight">
                      DGRP Plan
                    </h3>
                    <p className="text-xs text-zinc-500 mt-0.5">
                      Protected under 10% Advance Double Gold Rate Protection.
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto shrink-0">
                  {dgrpPlanCode && (
                    <span className="font-mono text-[11px] font-semibold text-zinc-600 bg-zinc-50 border border-zinc-200 px-2.5 py-1 rounded-lg">
                      {dgrpPlanCode}
                    </span>
                  )}
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
                      dgrpStatus === "pre_closed"
                        ? "bg-purple-50 text-purple-700 border-purple-200"
                        : dgrpStatus === "completed"
                        ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                        : "bg-emerald-50 text-emerald-700 border-emerald-200"
                    }`}
                  >
                    <ShieldCheck size={12} />
                    {dgrpStatus === "pre_closed"
                      ? "Pre-Closed"
                      : dgrpStatus === "completed"
                      ? "Fully Paid"
                      : "Active Price Lock"}
                  </span>
                </div>
              </div>

              <div className="p-5 sm:p-7 space-y-5">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {dgrpLockedRate && (
                    <div className="rounded-xl bg-[#FAF7F5] p-3.5 border border-[#EDE3DA]">
                      <span className="block text-[10px] font-semibold uppercase tracking-wider text-zinc-500">Locked Gold Rate</span>
                      <span className="text-sm sm:text-base font-bold text-zinc-900 mt-1 block truncate tabular-nums">
                        ₹{Number(dgrpLockedRate).toLocaleString("en-IN")}/gm
                      </span>
                    </div>
                  )}
                  {dgrpAdvance && (
                    <div className="rounded-xl bg-[#FAF7F5] p-3.5 border border-[#EDE3DA]">
                      <span className="block text-[10px] font-semibold uppercase tracking-wider text-zinc-500">10% Advance Paid</span>
                      <span className="text-sm sm:text-base font-bold text-emerald-700 mt-1 block truncate tabular-nums">
                        ₹{Number(dgrpAdvance).toLocaleString("en-IN")}
                      </span>
                    </div>
                  )}
                  {dgrpMonthlyEmi && (
                    <div className="rounded-xl bg-[#FAF7F5] p-3.5 border border-[#EDE3DA]">
                      <span className="block text-[10px] font-semibold uppercase tracking-wider text-zinc-500">Monthly EMI</span>
                      <span className="text-sm sm:text-base font-bold text-zinc-900 mt-1 block truncate tabular-nums">
                        ₹{Number(dgrpMonthlyEmi).toLocaleString("en-IN")}/mo
                      </span>
                    </div>
                  )}
                  <div className="rounded-xl bg-[#FAF7F5] p-3.5 border border-[#EDE3DA]">
                    <span className="block text-[10px] font-semibold uppercase tracking-wider text-zinc-500">Tenure</span>
                    <span className="text-sm sm:text-base font-bold text-zinc-900 mt-1 block">{dgrpTenure} Months</span>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-4 border-t border-zinc-100">
                  <div className="flex items-center gap-2 text-xs text-zinc-600 font-medium">
                    <Calendar size={14} className="text-primary shrink-0" />
                    <span>
                      {dgrpNextIns?.due_date
                        ? `Next installment due: ${new Date(dgrpNextIns.due_date).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })} (₹${Number(dgrpNextIns.amount).toLocaleString("en-IN")})`
                        : "Track price lock benefits, pay monthly installments, or pre-close at the lowest rate."}
                    </span>
                  </div>
                  <Link
                    prefetch={false}
                    href={`/admin/digi-gold${dgrpPlanCode ? `?plan=${dgrpPlanCode}` : ""}`}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-primary hover:bg-[#463231] text-white text-xs font-semibold rounded-xl transition-colors shrink-0 cursor-pointer whitespace-nowrap"
                  >
                    <span>Manage in Double Gold</span>
                    <ArrowRight size={14} />
                  </Link>
                </div>
              </div>
            </section>
          )}

          {/* ── Items ── */}
          <section className={`${sectionCard} overflow-hidden`}>
            <div className="px-5 sm:px-7 py-4 sm:py-5 border-b border-zinc-100 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Package size={18} className="text-primary" />
                <h3 className="text-base sm:text-lg font-bold text-primary">Items</h3>
                <span className="text-xs font-semibold text-zinc-400">{productLineItems.length}</span>
              </div>
              {insuranceLineItem && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200/70 text-[11px] font-semibold text-emerald-800" title="Covered in transit and after delivery">
                  <ShieldCheck size={13} /> Insured
                </span>
              )}
            </div>
  
            <div className="divide-y divide-zinc-100">
              {productLineItems.map((item, index) => {
                const handle = item.handle || item.productHandle || item.product_handle || item.variant?.product?.handle;
                const variantId = (item.variantId || item.variant?.id || "").split("/").pop();
                const productUrl = handle ? `/products/${handle}${variantId ? `?variant=${variantId}` : ""}` : null;
  
                // BYJ Logic
                const rawProps = item.properties || item.customAttributes || [];
                const properties = Array.isArray(rawProps)
                  ? rawProps.reduce((acc, p) => ({ ...acc, [p.key || p.name]: p.value }), {})
                  : rawProps;
                const isBYJ = properties['_byj_preview'];
                const byjCharms = properties['_byj_charms_json'] ? JSON.parse(properties['_byj_charms_json']) : [];
                const rawImage = isBYJ
                  ? properties['_byj_preview']
                  : (item.image || item.variant?.image?.url || (/silver diamond pendant/i.test(item.title || "") ? "https://cdn.shopify.com/s/files/1/0739/8516/3482/files/silver-pendant.png?v=1794659009" : null));
                const displayImage = rawImage && !String(rawImage).includes("/images/product/1.jpg") ? (isBYJ ? rawImage : getOrderImage(rawImage)) : null;
  
                const unitPrice = parseFloat(item.price?.amount || item.price || 0);
                const qty = item.quantity || 1;
                const lineGross = unitPrice * qty;
                const lineDiscount = parseFloat(item.discount || 0);
                const linePaid = Math.max(0, lineGross - lineDiscount);
                const spec = lineSpecs[index];
                const specKey = `${index}`;
                const specOpen = Boolean(openSpecs[specKey]);
  
                return (
                  <div key={index} className="p-5 sm:p-7">
                    <div className="flex gap-4 sm:gap-5">
                      {displayImage ? (
                        <div className="size-20 sm:size-24 bg-[#FBF8F7] rounded-xl overflow-hidden shrink-0 border border-zinc-100">
                          <Image loader={shopifyLoader} src={displayImage} alt={item.title} width={96} height={96} className="object-contain w-full h-full p-1.5 mix-blend-multiply" />
                        </div>
                      ) : (
                        <div className="size-20 sm:size-24 rounded-xl shrink-0 bg-secondary border border-primary/10 flex items-center justify-center" aria-hidden="true">
                          <span className="font-figtree text-xl font-semibold text-primary">{initialsOf(item.title)}</span>
                        </div>
                      )}
  
                      <div className="flex-1 min-w-0">
                        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-1 sm:gap-4">
                          <div className="min-w-0">
                            {productUrl ? (
                              <Link prefetch={false} href={productUrl} className="font-semibold text-zinc-900 leading-snug hover:text-primary transition-colors">
                                {item.title}
                              </Link>
                            ) : (
                              <p className="font-semibold text-zinc-900 leading-snug">{item.title}</p>
                            )}
                            <p className="text-xs text-zinc-500 mt-0.5">
                              {[item.sku || spec?.itemCode, `Qty ${qty}`].filter(Boolean).join(" · ")}
                            </p>
                            {isDgrpLineItem(item, properties) && (
                              <span className="mt-1.5 inline-flex items-center gap-1 text-[10px] font-bold text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-md">
                                <ShieldCheck size={11} className="text-amber-700" />
                                DGRP Protected
                              </span>
                            )}
                          </div>
                          <div className="sm:text-right shrink-0">
                            <p className="text-base sm:text-lg font-bold text-primary tabular-nums">{money(linePaid)}</p>
                            {lineDiscount > 0.5 && (
                              <p className="text-xs text-zinc-400 tabular-nums">
                                <span className="line-through">{money(lineGross)}</span>
                                <span className="ml-1.5 text-emerald-700 font-semibold">−{money(lineDiscount)}</span>
                              </p>
                            )}
                          </div>
                        </div>
  
                        {spec && (
                          <div className="mt-3 space-y-2">
                            <SpecChips item={spec} />
                            <button
                              type="button"
                              onClick={() => setOpenSpecs((s) => ({ ...s, [specKey]: !s[specKey] }))}
                              aria-expanded={specOpen}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline underline-offset-4"
                            >
                              <ChevronDown size={14} className={`transition-transform ${specOpen ? "rotate-180" : ""}`} />
                              {spec.delivered ? (specOpen ? "Hide comparison" : "Compare ordered vs delivered") : (specOpen ? "Hide specifications" : "View ordered specifications")}
                            </button>
                          </div>
                        )}
  
                        {productUrl && (
                          <Link prefetch={false} href={productUrl} className="inline-flex sm:hidden items-center gap-1 mt-2 text-xs font-semibold text-zinc-500">
                            View product <ChevronLeft size={13} className="rotate-180" />
                          </Link>
                        )}
                      </div>
                    </div>
  
                    {spec && specOpen && (
                      <div className="mt-4 sm:ml-[116px]">
                        <SpecCompareTable item={spec} />
                      </div>
                    )}
  
                      {isBYJ && (
                        <div className="mt-4 bg-[#fef5f1] p-6 rounded-xl space-y-4 border border-[#e0d0ba]/30">
                          <div className="grid grid-cols-2 md:grid-cols-3 gap-4 border-b border-[#e0d0ba] pb-4">
                            <div>
                              <p className="text-[10px] font-bold uppercase tracking-widest text-[#5c4f3a] mb-1">Style</p>
                              <p className="text-sm font-medium text-zinc-800">{properties['Style']}</p>
                            </div>
                            <div>
                              <p className="text-[10px] font-bold uppercase tracking-widest text-[#5c4f3a] mb-1">Material</p>
                              <p className="text-sm font-medium text-zinc-800">{properties['Material']}</p>
                            </div>
                            <div>
                              <p className="text-[10px] font-bold uppercase tracking-widest text-[#5c4f3a] mb-1">Length</p>
                              <p className="text-sm font-medium text-zinc-800">{properties['Length']}</p>
                            </div>
                            {properties['_byj_preview'] && (
                              <div>
                                <p className="text-[10px] font-bold uppercase tracking-widest text-[#5c4f3a] mb-1">Preview Design</p>
                                <a href={properties['_byj_preview']} target="_blank" rel="noreferrer" className="text-sm font-medium text-blue-600 hover:underline">
                                  View Full Image
                                </a>
                              </div>
                            )}
                          </div>
                          <div>
                            <p className="text-[10px] font-bold uppercase tracking-widest text-[#5c4f3a] mb-3">Charms Selection</p>
                            <div className="space-y-3">
                              {byjCharms.map((charm, idx) => (
                                <div key={idx} className="flex justify-between items-center gap-4">
                                  <div className="flex gap-3 items-center">
                                    <div className="w-8 h-8 bg-white border border-[#e0d0ba]/50 rounded-lg overflow-hidden p-1 shadow-xs">
                                      <img src={charm.img} alt={charm.title} className="w-full h-full object-contain" />
                                    </div>
                                    <span className="text-sm font-medium text-zinc-800">{idx + 1}. {charm.title} {charm.qty > 1 ? `x ${charm.qty}` : ''}</span>
                                  </div>
                                  <span className="text-sm font-bold text-[#1c1810]">₹ {(parseFloat(charm.price * charm.qty / 100)).toLocaleString('en-IN', { maximumFractionDigits: 0 })}</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        </div>
                      )}
                  </div>
                );
              })}
  
              {unmatchedSpecs.map((spec, i) => {
                const key = `extra-${i}`;
                const open = Boolean(openSpecs[key]);
                return (
                  <div key={key} className="p-5 sm:p-7">
                    <p className="font-semibold text-zinc-900">{spec.itemName || "Item"}</p>
                    {spec.itemCode && <p className="text-xs text-zinc-500 mt-0.5">{spec.itemCode}</p>}
                    <div className="mt-3 space-y-2">
                      <SpecChips item={spec} />
                      <button
                        type="button"
                        onClick={() => setOpenSpecs((s) => ({ ...s, [key]: !s[key] }))}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline underline-offset-4"
                      >
                        <ChevronDown size={14} className={`transition-transform ${open ? "rotate-180" : ""}`} />
                        {open ? "Hide details" : "View details"}
                      </button>
                      {open && <SpecCompareTable item={spec} />}
                    </div>
                  </div>
                );
              })}
            </div>
  
            {hasAnySpecs && (
              <div className="px-5 sm:px-7 py-3.5 bg-[#FBF8F7] border-t border-zinc-100 flex items-start gap-2 text-xs text-zinc-600 leading-relaxed">
                <Info size={14} className="text-primary mt-0.5 shrink-0" />
                {anyDelivered
                  ? "Weights shown are as delivered. Each piece is handcrafted, so final weights can vary slightly from the design; your invoice is based on the delivered weight."
                  : "Weights shown are the specifications your jewellery is being made to. Delivered weights appear here once your order is invoiced."}
              </div>
            )}
          </section>

            {/* Payment + delivery */}
            <section className={`${sectionCard} grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-zinc-100`}>
              <div className="p-5 sm:p-6">
                <div className="flex items-center justify-between gap-3">
                  <h4 className="text-sm font-bold text-zinc-900 flex items-center gap-2"><CreditCard size={16} className="text-primary" /> Payment</h4>
                  <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${paymentStatus.tone}`}>{paymentStatus.label}</span>
                </div>
                {paymentMethodLabel && <p className="text-sm text-zinc-600 mt-2">Paid via {paymentMethodLabel}</p>}
              </div>
              <div className="p-5 sm:p-6">
                <h4 className="text-sm font-bold text-zinc-900 flex items-center gap-2"><MapPin size={16} className="text-primary" /> Delivery address</h4>
                {addr && addr.address1 ? (
                  <div className="mt-2 text-sm text-zinc-600 leading-relaxed">
                    <p className="font-semibold text-zinc-900">{[addr.firstName, addr.lastName].filter(Boolean).join(" ")}</p>
                    <p>{[addr.address1, addr.address2].filter(Boolean).join(", ")}</p>
                    <p>{[addr.city, addr.province, addr.zip].filter(Boolean).join(", ")}</p>
                    {addr.phone && <p className="text-xs text-zinc-400 mt-1">{addr.phone}</p>}
                  </div>
                ) : (
                  <p className="mt-2 text-sm text-zinc-400 italic">No delivery address on this order.</p>
                )}
              </div>
            </section>
        </div>

        {/* ── Order info (sticky) ── */}
        <aside className="space-y-5 md:space-y-6 lg:sticky lg:top-28">
          {/* Summary */}
          <section className={`${sectionCard} p-5 sm:p-6`}>
            <h3 className="text-base font-bold text-primary mb-4">Order summary</h3>
            <div className="space-y-2.5 text-sm">
              <div className="flex justify-between gap-3">
                <span className="text-zinc-500">Items ({productLineItems.reduce((s, it) => s + (it.quantity || 1), 0)})</span>
                <span className="text-zinc-900 font-semibold tabular-nums">{money(itemsGross)}</span>
              </div>
              {totalDiscount > 0 && (
                <div className="flex justify-between gap-3">
                  <span className="text-zinc-500">Discount</span>
                  <span className="text-emerald-700 font-semibold tabular-nums">−{money(totalDiscount)}</span>
                </div>
              )}
              {insuranceLineItem && (
                <div className="flex justify-between gap-3">
                  <span className="text-zinc-500">Insurance</span>
                  <span className="text-zinc-900 font-semibold tabular-nums">{insuranceAmount > 0 ? money(insuranceAmount) : "Free"}</span>
                </div>
              )}
              <div className="flex justify-between gap-3">
                <span className="text-zinc-500">Shipping</span>
                <span className="text-emerald-700 font-semibold">Free</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-zinc-500">GST</span>
                <span className="text-zinc-900 font-semibold tabular-nums">{taxAmount > 0 ? money(taxAmount) : "Included"}</span>
              </div>
              <div className="pt-3 mt-1 border-t border-zinc-100 flex justify-between items-baseline gap-3">
                <span className="font-bold text-primary">Total</span>
                <span className="text-2xl font-bold text-primary tabular-nums">{money(order.totalPrice?.amount || order.totalPrice)}</span>
              </div>
            </div>
          </section>

          {/* Returns + help */}
          <section className="bg-secondary/60 border border-primary/10 rounded-2xl p-5 sm:p-6 space-y-2.5">
            <h4 className="text-sm font-bold text-primary">Need help with this order?</h4>
            {!isCancelled && (
              isDgrpOrder ? (
                <p className="flex items-start gap-2 text-xs text-zinc-600 p-3 bg-white/60 rounded-xl border border-dashed border-zinc-200">
                  <RefreshCcw size={14} className="text-primary mt-0.5 shrink-0" />
                  <span>
                    <span className="font-semibold text-zinc-800">Exchange only (no refund):</span> After plan completion and delivery, DGRP orders are eligible for exchange only; money-back refunds do not apply. Chat with us on WhatsApp to request an exchange.
                  </span>
                </p>
              ) : canRequestReturn ? (
                <button
                  type="button"
                  onClick={handleReturnClick}
                  className="w-full flex items-center justify-between gap-3 p-3 bg-white rounded-xl border border-primary/15 hover:border-primary/35 transition-colors text-left group"
                >
                  <span className="flex items-center gap-2.5">
                    <RefreshCcw size={16} className="text-primary group-hover:rotate-180 transition-transform duration-500" />
                    <span>
                      <span className="block text-sm font-semibold text-zinc-900">Request a return</span>
                      {order.returnDeadline && <span className="block text-xs text-zinc-500">Open until {fmtLong(order.returnDeadline)}</span>}
                    </span>
                  </span>
                  <ChevronLeft className="rotate-180 size-4 text-zinc-400 shrink-0" />
                </button>
              ) : (
                <p className="flex items-start gap-2 text-xs text-zinc-600 p-3 bg-white/60 rounded-xl border border-dashed border-zinc-200">
                  <RefreshCcw size={14} className="text-zinc-400 mt-0.5 shrink-0" />
                  {isDelivered ? "The 15-day return window for this order has closed." : "Returns open once your order is delivered, for 15 days."}
                </p>
              )
            )}
            <a href="https://wa.me/+917304029488" target="_blank" rel="noopener noreferrer" className="w-full flex items-center justify-between p-3 bg-white rounded-xl border border-primary/15 hover:border-primary/35 transition-colors">
              <span className="text-sm font-semibold text-zinc-900">Chat on WhatsApp</span>
              <ChevronLeft className="rotate-180 size-4 text-zinc-400" />
            </a>
            <Link prefetch={false} href="/pages/shipping-policy" className="w-full flex items-center justify-between p-3 bg-white rounded-xl border border-primary/15 hover:border-primary/35 transition-colors">
              <span className="text-sm font-semibold text-zinc-900">Shipping and returns policy</span>
              <ChevronLeft className="rotate-180 size-4 text-zinc-400" />
            </Link>
          </section>
        </aside>
      </div>
    </div>
  );
}
