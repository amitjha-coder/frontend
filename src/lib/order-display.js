/**
 * Customer-facing presentation of an order's milestone status, shared by the
 * orders list (/admin/orders) and order details (/admin/orders/[id]) so both
 * speak the same language.
 *
 * The detailed 10-step timeline (Order Confirmed … Delivered) is collapsed into
 * five phases a customer actually cares about.
 */

export const PHASES = ["Confirmed", "Crafting", "Invoiced", "On its way", "Delivered"];

const STATUS_TO_PHASE = {
  "order confirmed": 0,
  "processing": 1,
  "in progress": 1,
  "manufacturing": 1,
  "quality control": 1,
  "certification": 1,
  "invoice": 2,
  "dispatch": 3,
  "in transit": 3,
  "out for delivery": 3,
  "delivered": 4,
};

/** Phase index 0–4 for a detailed status, or null for cancelled/reverse states. */
export function phaseForStatus(status) {
  const key = String(status || "").trim().toLowerCase();
  return key in STATUS_TO_PHASE ? STATUS_TO_PHASE[key] : null;
}

/** Status-chip tone, from the brand palette (cocoa/blush/rose) plus semantic green/red. */
export function toneForStatus(status, { hasReturn = false } = {}) {
  const key = String(status || "").trim().toLowerCase();
  if (hasReturn) return "return";
  if (key === "cancelled" || key === "canceled") return "cancelled";
  if (key === "delivered") return "delivered";
  if (key === "invoice") return "invoiced";
  if (["dispatch", "in transit", "out for delivery"].includes(key)) return "shipping";
  return "active";
}

export const TONE_CLASSES = {
  active: "bg-secondary text-primary border-primary/10",
  invoiced: "bg-accent/10 text-[#8A4F42] border-accent/20",
  shipping: "bg-primary/[0.06] text-primary border-primary/15",
  delivered: "bg-emerald-50 text-emerald-800 border-emerald-200/70",
  cancelled: "bg-red-50 text-red-800 border-red-200/70",
  return: "bg-amber-50 text-amber-900 border-amber-200/70",
};

const fmtDay = (d) =>
  d ? new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : "";

/** Friendly label for a Shopify return status (REQUESTED, OPEN, CLOSED, DECLINED…). */
export function returnStatusLabel(status) {
  const s = String(status || "").toUpperCase();
  if (s === "REQUESTED") return "Return requested";
  if (s === "OPEN") return "Return in progress";
  if (s === "CLOSED") return "Return completed";
  if (s === "DECLINED") return "Return declined";
  if (s === "CANCELED" || s === "CANCELLED") return "Return cancelled";
  return "Return in progress";
}

/**
 * One short line telling the customer what's happening / what's next.
 * @param {{status:string, returnDeadline?:string, deliveredAt?:string, cancelledAt?:string}} order
 * @param {{ existingReturn?: object }} [ctx]
 */
export function nextStepText(order, { existingReturn } = {}) {
  if (existingReturn) return returnStatusLabel(existingReturn.status);
  const key = String(order?.status || "").trim().toLowerCase();
  if (key === "cancelled" || key === "canceled") {
    return order.cancelledAt ? `Cancelled on ${fmtDay(order.cancelledAt)}` : "This order was cancelled";
  }
  if (key === "delivered") {
    const deadline = order.returnDeadline ? new Date(order.returnDeadline) : null;
    if (deadline && deadline >= new Date()) return `Returns open until ${fmtDay(deadline)}`;
    return order.deliveredAt ? `Delivered on ${fmtDay(order.deliveredAt)}` : "Delivered";
  }
  if (key === "out for delivery") return "Out for delivery today";
  if (key === "in transit") return "On its way to you";
  if (key === "dispatch") return "Handed over for dispatch";
  if (key === "invoice") return "Invoice ready · dispatching soon";
  if (key === "order confirmed") return "Order confirmed";
  return "Your jewellery is being crafted";
}

/** True when the return window is still open (server re-checks on submit). */
export function isReturnWindowOpen(order) {
  if (!order?.returnDeadline) return String(order?.status || "").toLowerCase() === "delivered";
  return new Date(order.returnDeadline) >= new Date();
}
