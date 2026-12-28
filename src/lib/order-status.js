/**
 * Utility for resolving order milestone statuses consistently across
 * the customer orders list (/admin/orders) and order details (/admin/orders/[id]).
 */

export const STAGES = [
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

export function parseFlexibleDate(val) {
  if (!val) return null;
  if (val instanceof Date) return isNaN(val.getTime()) ? null : val;
  const s = String(val).trim();
  if (s.includes("/")) {
    const parts = s.split("/");
    if (parts.length === 3) {
      // Handles DD/MM/YYYY
      const d = new Date(`${parts[2]}-${parts[1]}-${parts[0]}`);
      if (!isNaN(d.getTime())) return d;
    }
  }
  // Normalize "YYYY-MM-DD HH:MM:SS" (ClickPost timestamps) for iOS Safari compatibility
  const normalized = /^\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}(:\d{2})?$/.test(s) ? s.replace(/\s+/, "T") : s;
  const d = new Date(normalized);
  return isNaN(d.getTime()) ? null : d;
}

export function extractTargetDispatchDate(order) {
  if (!order) return null;
  if (order.targetDispatchDate) {
    const d = parseFlexibleDate(order.targetDispatchDate);
    if (d) return d;
  }
  if (order.mtoDispatchDate) {
    const d = parseFlexibleDate(order.mtoDispatchDate);
    if (d) return d;
  }

  let mtoDispatchDate = null;
  let inStockDispatchDate = null;

  const rawItems = order.lineItems || order.line_items || [];
  const items = Array.isArray(rawItems)
    ? rawItems
    : (rawItems.edges ? rawItems.edges.map(e => e.node) : []);

  for (const item of items) {
    const rawProps = item.properties || item.customAttributes || [];
    const props = Array.isArray(rawProps)
      ? rawProps.reduce((acc, p) => ({ ...acc, [p.key || p.name]: p.value }), {})
      : rawProps;

    let shipDateStr = item.shippingDate || null;
    if (!shipDateStr && props && typeof props === "object") {
      for (const [k, v] of Object.entries(props)) {
        const normK = k.toLowerCase().replace(/[^a-z]/g, "");
        if (normK.includes("shippingdate") || normK.includes("dispatchdate")) {
          shipDateStr = v;
          break;
        }
      }
    }

    if (shipDateStr) {
      const parsed = parseFlexibleDate(shipDateStr);
      if (parsed) {
        const title = (item.title || item.name || "").toLowerCase();
        const sku = (item.sku || "").toLowerCase();
        const isIns = item.isInsurance || title.includes("insurance") || sku.includes("ins");
        if (isIns) {
          if (!inStockDispatchDate || parsed > inStockDispatchDate) inStockDispatchDate = parsed;
        } else {
          if (!mtoDispatchDate || parsed > mtoDispatchDate) mtoDispatchDate = parsed;
        }
      }
    }
  }

  return mtoDispatchDate || inStockDispatchDate || null;
}

/**
 * True only when the order itself is cancelled in Shopify.
 * Avoids false positives when a backend payload explicitly has `cancelledAt: null`
 * but a stale/mismatched ERP or ClickPost AWB status string says "Cancelled".
 */
export function isOrderCancelled(order) {
  if (!order) return false;
  if (order.cancelledAt || order.canceledAt || order.cancelled_at || order.cancelReason || order.cancel_reason) {
    return true;
  }
  if ("cancelledAt" in order || "canceledAt" in order || "cancelled_at" in order) {
    return false;
  }
  const fStatus = String(order.fulfillmentStatus || order.fulfillment_status || "").toUpperCase();
  if (fStatus === "CANCELLED" || fStatus === "CANCELED") return true;
  const s = String(order.status || "").trim().toUpperCase();
  return s === "CANCELLED" || s === "CANCELED";
}

function isDeliveredText(val) {
  const s = String(val || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  if (!s) return false;
  if (/undeliver|notdeliver|deliveryfail|faileddeliver|deliveryattempt|attempteddeliver|outfordeliver|rto/.test(s)) return false;
  return s === "delivered" || s.startsWith("delivered") || s.startsWith("shipmentdelivered") || s.includes("successfullydelivered");
}

/**
 * Computes dynamic milestone timeline dates and returns the current active stage.
 */
export function getOrderMilestoneStatus(order, clickpostData = null) {
  if (!order) return "Processing";

  if (isOrderCancelled(order)) return "Cancelled";

  const fStatus = (order.fulfillmentStatus || order.fulfillment_status || "").toUpperCase();
  const rawStatus = (order.reason_status_description || order.status || "").toLowerCase();
  const normalizedStatus = rawStatus.replace(/[^a-z0-9]/g, "");
  const normalizedOrderStatus = String(order.status || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  // ERP's original milestone text — older records had "Ready To Invoice"
  // collapsed into status "Dispatch", so it decides Invoice vs Dispatch first.
  const normalizedErpStatus = String(order.erpStatus || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const isShipText = (s) => s.includes("readytoship") || s.includes("dispatch") || s.includes("shipped") || s.includes("packed");
  const isInvoiceText = (s) => s.includes("invoice") && !isShipText(s);
  const erpSaysInvoiceOnly = isInvoiceText(normalizedErpStatus);
  const statusSaysDispatch = isShipText(normalizedErpStatus) || (!erpSaysInvoiceOnly && isShipText(normalizedStatus));
  const statusSaysInvoice = Boolean(order.invoice?.available) || erpSaysInvoiceOnly || isInvoiceText(normalizedStatus);

  const isReverse = Boolean(
    clickpostData?.isReverse ||
    clickpostData?.is_rvp ||
    clickpostData?.tracking?.additional?.is_rvp ||
    order?.isReverse ||
    order?.customStatus?.is_rvp ||
    normalizedStatus.includes('rvp') ||
    normalizedStatus.includes('reverse')
  );

  const cpBucket = clickpostData?.tracking?.status_bucket ?? 
                   clickpostData?.tracking?.latest_status?.clickpost_status_bucket ?? 
                   order.customStatus?.clickpost_status_bucket;
  const cpDesc = (
    clickpostData?.tracking?.status_description || 
    clickpostData?.tracking?.latest_status?.clickpost_status_description || 
    clickpostData?.tracking?.latest_status?.status || 
    order.customStatus?.clickpost_status_description || 
    ""
  ).toLowerCase().replace(/[^a-z0-9]/g, "");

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

  if (isReverse) {
    if (cpBucketNum === 6 || cpDesc.includes("returned") || cpDesc.includes("closed") || cpDesc.includes("completed") || isDeliveredText(cpDesc)) {
      return "Returned";
    }
    if (cpBucketNum === 3 || cpBucketNum === 2 || cpDesc.includes("pickedup") || cpDesc.includes("transit") || cpDesc.includes("reachedhub") || cpDesc.includes("departed")) {
      return "Picked up";
    }
    if (cpDesc.includes("outforpickup") || cpDesc.includes("scheduled") || cpDesc.includes("accepted")) {
      return "Out For Pickup";
    }
    return "Pickup Requested";
  }

  // From Dispatch onwards, courier orders track In Transit / Out For Delivery / Delivered via ClickPost
  // (or explicit Shopify shipment_status = delivered). Plain Shopify "FULFILLED" only means Delivered
  // for non-courier orders (e.g. in-store / POS pickup with no waybill or ClickPost tracking).
  if (
    fStatus === "DELIVERED" ||
    (fStatus === "FULFILLED" && !hasCourierTracking) ||
    hasDeliveredFulfillment ||
    cpBucketNum === 6 ||
    isDeliveredText(cpDesc) ||
    isDeliveredText(normalizedOrderStatus) ||
    isDeliveredText(normalizedStatus)
  ) {
    return "Delivered";
  }

  // Actual delivery / transit / dispatch milestones take precedence over calendar estimates
  if (cpBucketNum === 4 || cpDesc.includes("outfordelivery") || hasOutForDeliveryFulfillment || normalizedOrderStatus.includes("outfordelivery") || normalizedStatus.includes("outfordelivery")) {
    return "Out For Delivery";
  }
  if (cpBucketNum === 3 || cpDesc.includes("intransit") || cpDesc.includes("transit") || cpDesc.includes("reachedhub") || cpDesc.includes("departed") || hasInTransitFulfillment || normalizedOrderStatus.includes("transit") || normalizedStatus.includes("transit")) {
    return "In Transit";
  }
  if (cpBucketNum === 2 || cpDesc.includes("pickedup") || cpDesc.includes("dispatched") || statusSaysDispatch || fStatus === "SHIPPED" || fStatus === "FULFILLED" || hasFulfillmentWaybill) {
    return "Dispatch";
  }
  if (statusSaysInvoice) {
    // Invoiced orders reach Dispatch as soon as the dispatch date arrives
    // (dispatch is never dated before the invoice — same rule as the detail page).
    const invoiceDate = parseFlexibleDate(order.invoice?.documentDate || order.documentDate);
    const target = extractTargetDispatchDate(order);
    const dueDate = invoiceDate && (!target || target < invoiceDate) ? invoiceDate : target;
    if (dueDate) {
      const dueDayStart = new Date(dueDate.getFullYear(), dueDate.getMonth(), dueDate.getDate()).getTime();
      if (Date.now() >= dueDayStart) return "Dispatch";
    }
    return "Invoice";
  }

  const placedDate = order.processedAt || order.processed_at || order.date || Date.now();
  const placed = new Date(placedDate);
  const placedDay = new Date(placed.getFullYear(), placed.getMonth(), placed.getDate());
  const now = new Date();
  const nowTime = now.getTime();

  const targetDispatchDate = extractTargetDispatchDate(order);

  let dispatchDay = targetDispatchDate && !isNaN(targetDispatchDate.getTime())
    ? new Date(targetDispatchDate.getFullYear(), targetDispatchDate.getMonth(), targetDispatchDate.getDate())
    : new Date(placedDay.getTime() + 10 * 86400000);

  if (dispatchDay < placedDay) dispatchDay = placedDay;

  const isBeforeDispatchDate = Boolean(targetDispatchDate && nowTime < dispatchDay.getTime());

  if (isBeforeDispatchDate) {
    const diffDays = Math.round((dispatchDay.getTime() - placedDay.getTime()) / 86400000);

    if (diffDays <= 0 || diffDays === 1) {
      return "Processing";
    }

    if (diffDays <= 3) {
      const mid1 = new Date(placedDay.getTime() + 1 * 86400000);
      if (nowTime >= mid1.getTime()) {
        return "Manufacturing";
      }
      return "Processing";
    }

    // MTO / Extended timeline (4+ days):
    // Day 1: Processing (1 day after confirmed)
    // Day 2: Manufacturing (1 day after processing)
    // Dispatch - 2 days: Quality Control
    // Dispatch - 1 day: Certification
    const d1 = new Date(placedDay.getTime() + 1 * 86400000);
    const d2 = new Date(d1.getTime() + 1 * 86400000);
    const d3 = new Date(dispatchDay.getTime() - 2 * 86400000);
    const d4 = new Date(dispatchDay.getTime() - 1 * 86400000);

    const finalD1 = d1 > dispatchDay ? dispatchDay : d1;
    const finalD2 = d2 < finalD1 ? finalD1 : (d2 > dispatchDay ? dispatchDay : d2);
    const finalD3 = d3 < finalD2 ? finalD2 : (d3 > dispatchDay ? dispatchDay : d3);
    const finalD4 = d4 < finalD3 ? finalD3 : (d4 > dispatchDay ? dispatchDay : d4);

    if (normalizedStatus.includes("certif") || normalizedStatus.includes("hallmark") || nowTime >= finalD4.getTime()) {
      return "Certification";
    }
    if (normalizedStatus.includes("quality") || normalizedStatus.includes("qc") || nowTime >= finalD3.getTime()) {
      return "Quality Control";
    }
    if (normalizedStatus.includes("manufactur") || normalizedStatus.includes("production") || normalizedStatus.includes("making") || nowTime >= finalD2.getTime()) {
      return "Manufacturing";
    }
    if (normalizedStatus.includes("process") || normalizedStatus.includes("pogenerated") || normalizedStatus.includes("inprogress") || nowTime >= finalD1.getTime()) {
      return "Processing";
    }
    return "Order Confirmed";
  }

  // On or after dispatch date:
  if (cpBucket === 4 || cpDesc.includes("outfordelivery") || normalizedStatus.includes("outfordelivery")) {
    return "Out For Delivery";
  }
  if (cpBucket === 3 || cpDesc.includes("intransit") || cpDesc.includes("transit") || cpDesc.includes("reachedhub") || cpDesc.includes("departed") || normalizedStatus.includes("transit")) {
    return "In Transit";
  }
  if (cpBucket === 2 || cpDesc.includes("pickedup") || cpDesc.includes("dispatched") || statusSaysDispatch || fStatus === "SHIPPED") {
    return "Dispatch";
  }

  if (order.status && !["FULFILLED", "UNFULFILLED", "PARTIAL", "CANCELLED", "CANCELED"].includes(String(order.status).trim().toUpperCase())) {
    return order.status;
  }

  return "Dispatch";
}
