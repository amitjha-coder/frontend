import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";
import { apiFetch } from "./api";

export function cn(...inputs) {
  return twMerge(clsx(inputs));
}

export function setCookie(name, value, days) {
  let expires = "";
  if (days) {
    const date = new Date();
    date.setTime(date.getTime() + days * 24 * 60 * 60 * 1000);
    expires = "; expires=" + date.toUTCString();
  }
  document.cookie =
    name + "=" + (JSON.stringify(value) || "") + expires + "; path=/";
}

export function getCookie(name) {
  if (typeof document === "undefined") return null;
  const nameEQ = name + "=";
  const ca = document.cookie.split(";");
  for (let i = 0; i < ca.length; i++) {
    let c = ca[i];
    while (c.charAt(0) === " ") c = c.substring(1, c.length);
    if (c.indexOf(nameEQ) === 0) {
      const val = decodeURIComponent(c.substring(nameEQ.length, c.length));
      try {
        return JSON.parse(val);
      } catch (e) {
        return val;
      }
    }
  }
  return null;
}

export async function uploadToShopify(file, customFilename = null) {
  try {
    const finalFilename = customFilename || file.name;
    // 1. Get staged target
    const { stagedTarget } = await apiFetch("/api/shopify/upload/staged", {
      method: "POST",
      body: JSON.stringify({
        filename: finalFilename,
        mimeType: file.type,
      }),
    });

    // 2. Upload to Shopify's URL
    const formData = new FormData();
    stagedTarget.parameters.forEach((param) => {
      formData.append(param.name, param.value);
    });
    formData.append("file", file);

    const uploadRes = await fetch(stagedTarget.url, {
      method: "POST",
      body: formData,
    });

    if (!uploadRes.ok) {
      throw new Error("Failed to upload file to Shopify storage");
    }

    // 3. Register file in Shopify
    const result = await apiFetch("/api/shopify/upload/register", {
      method: "POST",
      body: JSON.stringify({
        resourceUrl: stagedTarget.resourceUrl,
        mimeType: file.type,
        filename: finalFilename,
      }),
    });

    if (!result.success) {
      throw new Error(result.error || "Failed to register file in Shopify");
    }

    return result.url;
  } catch (error) {
    console.error("Upload to Shopify error:", error);
    throw error;
  }
}

export function getValidSrc(src, fallback = "/images/product/1.jpg") {
  if (typeof src === "string" && src.trim() !== "") return src;
  if (src && typeof src === "object" && src.url) return src.url;
  return fallback;
}

// Generic stand-ins that some sources hand back in place of a real product shot.
const PLACEHOLDER_IMAGE_PATHS = ["/images/product/1.jpg"];

// Order/return thumbnails must show the actual item or nothing — a generic
// placeholder reads as "this is what you bought", which is worse than no image.
// Returns null when there's nothing real to show, so callers can skip the block.
export function getOrderImage(src) {
  let url = "";
  if (typeof src === "string") url = src.trim();
  else if (src && typeof src === "object" && src.url) url = String(src.url).trim();

  if (!url) return null;
  if (PLACEHOLDER_IMAGE_PATHS.some((path) => url === path || url.endsWith(path))) return null;
  return url;
}

/* ------------------------------------------------------------------
   Dispatch / delivery estimate
   ------------------------------------------------------------------
   DISPATCH_DEFAULTS mirrors DISPATCH_DEFAULTS in lucira-backend/routes/settings.js
   and DEFAULTS on the dashboard's dispatch-settings page — the shape the
   GET/POST /api/settings/dispatch endpoint speaks. The dashboard writes the
   config, the storefront reads it through the useDispatchInfo hook and renders
   it with formatDispatchMessage(). Keeping the defaults identical in all three
   places means the line still renders sensibly when the endpoint is
   unreachable, and that the dashboard's preview matches what shoppers see. */
export const DISPATCH_DEFAULTS = {
  enabled: true,
  timezone: "Asia/Kolkata",
  // A dispatch date that lands on a Sunday is bumped to Monday when true.
  excludeSundays: true,
  inStock: {
    label: "In Stock",
    // Orders before this time dispatch after `beforeCutoffDays`, orders after
    // it dispatch after `afterCutoffDays`. Both counted from today.
    cutoffHour: 12,
    cutoffMinute: 0,
    beforeCutoffDays: 0,
    afterCutoffDays: 1,
    template: "Estimated dispatch by {date}",
    dateFormat: "MMM D, YYYY",
    timerEnabled: true,
    timerTemplate: "Order dispatches within {countdown} hrs",
  },
  madeToOrder: {
    label: "Made to order",
    // Product `lead_time` metafield overrides leadDays when present; bufferDays (3) is always added.
    leadDays: 12,
    bufferDays: 3,
    template: "Estimated dispatch by {date}",
    dateFormat: "MMM D, YYYY",
    timerEnabled: false,
    timerTemplate: "",
  },
};

// "Sept" rather than "Sep" — matches the dashboard's own preview strings.
const DISPATCH_MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sept", "Oct", "Nov", "Dec"];
const DISPATCH_MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

const dispatchInt = (value, min, max, fallback) => {
  const n = parseInt(value, 10);
  if (Number.isNaN(n)) return fallback;
  return Math.min(max, Math.max(min, n));
};

const dispatchStr = (value, fallback) => {
  const s = String(value ?? "").trim();
  return s || fallback;
};

/* The same clamping the backend applies on write, repeated here because the
   config also reaches this file from a stale cache and from older saves that
   predate a field — a missing or junk number must never leak "NaN" into copy. */
export function mergeDispatchConfig(stored) {
  const s = stored || {};
  const inS = s.inStock || {};
  const mto = s.madeToOrder || {};
  return {
    enabled: typeof s.enabled === "boolean" ? s.enabled : DISPATCH_DEFAULTS.enabled,
    timezone: dispatchStr(s.timezone, DISPATCH_DEFAULTS.timezone),
    excludeSundays: true,
    inStock: {
      label: dispatchStr(inS.label, DISPATCH_DEFAULTS.inStock.label),
      cutoffHour: dispatchInt(inS.cutoffHour, 0, 23, DISPATCH_DEFAULTS.inStock.cutoffHour),
      cutoffMinute: dispatchInt(inS.cutoffMinute, 0, 59, DISPATCH_DEFAULTS.inStock.cutoffMinute),
      beforeCutoffDays: dispatchInt(inS.beforeCutoffDays, 0, 60, DISPATCH_DEFAULTS.inStock.beforeCutoffDays),
      afterCutoffDays: dispatchInt(inS.afterCutoffDays, 0, 60, DISPATCH_DEFAULTS.inStock.afterCutoffDays),
      template: dispatchStr(inS.template, DISPATCH_DEFAULTS.inStock.template),
      dateFormat: dispatchStr(inS.dateFormat, DISPATCH_DEFAULTS.inStock.dateFormat),
      timerEnabled: typeof inS.timerEnabled === "boolean" ? inS.timerEnabled : DISPATCH_DEFAULTS.inStock.timerEnabled,
      timerTemplate: dispatchStr(inS.timerTemplate, DISPATCH_DEFAULTS.inStock.timerTemplate),
    },
    madeToOrder: {
      label: dispatchStr(mto.label, DISPATCH_DEFAULTS.madeToOrder.label),
      leadDays: dispatchInt(mto.leadDays, 0, 365, DISPATCH_DEFAULTS.madeToOrder.leadDays),
      bufferDays: dispatchInt(mto.bufferDays, 0, 90, DISPATCH_DEFAULTS.madeToOrder.bufferDays),
      template: dispatchStr(mto.template, DISPATCH_DEFAULTS.madeToOrder.template),
      dateFormat: dispatchStr(mto.dateFormat, DISPATCH_DEFAULTS.madeToOrder.dateFormat),
      timerEnabled: typeof mto.timerEnabled === "boolean" ? mto.timerEnabled : DISPATCH_DEFAULTS.madeToOrder.timerEnabled,
      timerTemplate: dispatchStr(mto.timerTemplate, DISPATCH_DEFAULTS.madeToOrder.timerTemplate),
    },
  };
}

/* Wall-clock parts of `date` in an IANA timezone. Cutoffs belong to the store,
   not the shopper, so everything downstream works off these numbers rather than
   the browser's own clock. An unusable timezone name falls back to local time
   instead of blanking the line. */
function dispatchZonedParts(date, timezone) {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).formatToParts(date);

    const bag = {};
    for (const { type, value } of parts) bag[type] = value;
    return {
      year: Number(bag.year),
      month: Number(bag.month) - 1,
      day: Number(bag.day),
      // Some engines report midnight as hour 24.
      hour: Number(bag.hour) % 24,
      minute: Number(bag.minute),
      second: Number(bag.second),
    };
  } catch (e) {
    return {
      year: date.getFullYear(),
      month: date.getMonth(),
      day: date.getDate(),
      hour: date.getHours(),
      minute: date.getMinutes(),
      second: date.getSeconds(),
    };
  }
}

/* Calendar-only arithmetic, anchored at UTC midnight so neither a DST shift nor
   the browser's offset can move the day. */
function dispatchAddDays(parts, days, excludeSundays) {
  const d = new Date(Date.UTC(parts.year, parts.month, parts.day));
  if (excludeSundays && d.getUTCDay() === 0) {
    d.setUTCDate(d.getUTCDate() + 1);
  }
  d.setUTCDate(d.getUTCDate() + Math.max(0, Math.trunc(days) || 0));
  if (excludeSundays && d.getUTCDay() === 0) {
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return d;
}

function formatDispatchDate(date, format) {
  const y = date.getUTCFullYear();
  const m = date.getUTCMonth();
  const day = date.getUTCDate();
  switch (format) {
    case "MMMM D, YYYY": return `${DISPATCH_MONTHS_LONG[m]} ${day}, ${y}`;
    case "D MMM YYYY": return `${day} ${DISPATCH_MONTHS_SHORT[m]} ${y}`;
    case "DD/MM/YYYY": return `${String(day).padStart(2, "0")}/${String(m + 1).padStart(2, "0")}/${y}`;
    default: return `${DISPATCH_MONTHS_SHORT[m]} ${day}, ${y}`;
  }
}

function fillDispatchTokens(template, tokens) {
  return String(template || "").replace(/\{(\w+)\}/g, (_, key) => (key in tokens ? tokens[key] : `{${key}}`));
}

const pad2 = (n) => String(n).padStart(2, "0");

/* True only when the dashboard's countdown could actually tick — lets
   useDispatchInfo skip the 1s interval entirely when no timer is configured. */
export function dispatchConfigHasTimer(config) {
  const cfg = mergeDispatchConfig(config);
  if (!cfg.enabled) return false;
  const inStockTimer =
    cfg.inStock.timerEnabled &&
    Boolean(cfg.inStock.timerTemplate) &&
    cfg.inStock.beforeCutoffDays !== cfg.inStock.afterCutoffDays;
  const mtoTimer = cfg.madeToOrder.timerEnabled && Boolean(cfg.madeToOrder.timerTemplate);
  return inStockTimer || mtoTimer;
}

/**
 * The single source of truth for the dispatch line on the PDP, cart, checkout
 * summary and shipping page.
 *
 * @param config      the /api/settings/dispatch payload; a partial one is fine
 * @param inStock     true for the in-stock branch, false for made-to-order
 * @param leadTime    the product's `lead_time` metafield — made-to-order only,
 *                    falls back to config.madeToOrder.leadDays when absent
 * @param now         injectable clock (useDispatchInfo passes its ticking value)
 * @param allowTimer  false forces the plain-date wording; the first render uses
 *                    this so a ticking countdown can't cause a hydration mismatch
 *
 * @returns { enabled, label, date, dateText, text, sentence, showTimer, countdown, secondsToCutoff }
 *          `text` is the wording alone, `sentence` prefixes it with the label.
 */
export function formatDispatchMessage(config, options = {}) {
  const { inStock = true, leadTime, now = new Date(), allowTimer = true } = options;
  const cfg = mergeDispatchConfig(config);
  const section = inStock ? cfg.inStock : cfg.madeToOrder;
  const parts = dispatchZonedParts(now, cfg.timezone);

  // Seconds left until the next in-stock cutoff, and whether today's has passed.
  const cutoffSeconds = cfg.inStock.cutoffHour * 3600 + cfg.inStock.cutoffMinute * 60;
  const nowSeconds = parts.hour * 3600 + parts.minute * 60 + parts.second;
  let secondsToCutoff = cutoffSeconds - nowSeconds;
  let cutoffDayOffset = 0;
  if (secondsToCutoff <= 0) {
    secondsToCutoff += 86400;
    cutoffDayOffset = 1;
  }

  let showTimer = false;
  let dispatchDate;
  let secondsToDispatch = 0;

  // Enforce excluding Sundays since the courier partner does not work
  const excludeSundays = true;

  if (inStock) {
    showTimer =
      allowTimer &&
      cfg.inStock.timerEnabled &&
      Boolean(cfg.inStock.timerTemplate) &&
      cfg.inStock.beforeCutoffDays !== cfg.inStock.afterCutoffDays;
      
    // Determine the base day offset based on whether the cutoff has passed
    const baseOffset = cutoffDayOffset === 0 ? cfg.inStock.beforeCutoffDays : cfg.inStock.afterCutoffDays;
    
    // Calculate the actual dispatch date, bumping Sundays to Monday
    dispatchDate = dispatchAddDays(parts, baseOffset, excludeSundays);

    // Calculate time remaining until the 7:30 PM dispatch on the actual dispatchDate
    const todayUTC = Date.UTC(parts.year, parts.month, parts.day);
    const targetUTC = dispatchDate.getTime();
    const actualDaysOffset = Math.round((targetUTC - todayUTC) / 86400000);

    const dispatchHourSeconds = (19 * 3600) + (30 * 60); // 19:30:00 (7:30 PM)
    secondsToDispatch = (actualDaysOffset * 86400) + dispatchHourSeconds - nowSeconds;
    if (secondsToDispatch < 0) secondsToDispatch = 0;
  } else {
    const parsedLead = parseInt(leadTime, 10);
    const hasCustomLead = !Number.isNaN(parsedLead) && parsedLead > 0;
    const bufferDays = cfg.madeToOrder.bufferDays > 0 ? cfg.madeToOrder.bufferDays : 3;
    const totalDays = hasCustomLead
      ? parsedLead + bufferDays
      : cfg.madeToOrder.leadDays + cfg.madeToOrder.bufferDays;
    dispatchDate = dispatchAddDays(parts, totalDays, excludeSundays);
    showTimer = allowTimer && cfg.madeToOrder.timerEnabled && Boolean(cfg.madeToOrder.timerTemplate);
  }

  const countdown = `${pad2(Math.floor(secondsToDispatch / 3600))}:${pad2(Math.floor((secondsToDispatch % 3600) / 60))}:${pad2(secondsToDispatch % 60)}`;

  const dateText = formatDispatchDate(dispatchDate, section.dateFormat);
  const tokens = { date: dateText, countdown, label: section.label };
  let text = fillDispatchTokens(showTimer ? section.timerTemplate : section.template, tokens);

  let textPre = "";
  let textBoldDay = "";
  let textBoldTime = "";
  let headline = "";
  let pdpHeadline = "";
  let cartHeadline = "";
  let tooltipText = "";
  let supportingText = "";
  let isWeekend = false;
  let daysDiff = 0;

  if (inStock) {
    const todayUTC = Date.UTC(parts.year, parts.month, parts.day);
    const targetUTC = dispatchDate.getTime();
    daysDiff = Math.round((targetUTC - todayUTC) / 86400000);

    const daysOfWeek = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
    const dispatchDayName = daysOfWeek[dispatchDate.getUTCDay()];
    
    let relativeDay = "";
    if (daysDiff === 0) relativeDay = "today";
    else if (daysDiff === 1) relativeDay = "tomorrow";
    else relativeDay = `on ${dispatchDayName}`;

    textPre = "Orders will be dispatched ";
    textBoldDay = relativeDay;
    textBoldTime = "7:30 PM.";

    const dayOfWeek = new Date(todayUTC).getUTCDay();
    isWeekend = dayOfWeek === 0 || (dayOfWeek === 6 && cutoffDayOffset === 1);

    if (daysDiff === 0) {
      headline = "Ready to Dispatch Today";
      pdpHeadline = "In stock. Ready to Dispatch Today";
      cartHeadline = "Ready to Dispatch Today";
      tooltipText = "Your order will be dispatched today by 7:30 PM";
      supportingText = tooltipText;
      text = "Ready to Dispatch Today";
    } else if (daysDiff === 1) {
      headline = "Ready to Dispatch Tomorrow";
      pdpHeadline = "In stock. Ready to Dispatch Tomorrow";
      cartHeadline = "Ready to Dispatch Tomorrow";
      tooltipText = "Your order will be dispatched tomorrow by 7:30 PM";
      supportingText = tooltipText;
      text = "Ready to Dispatch Tomorrow";
    } else {
      headline = `Dispatches on ${dispatchDayName}`;
      pdpHeadline = `In Stock • Dispatches on ${dispatchDayName}`;
      cartHeadline = `In Stock • Dispatches on ${dispatchDayName}`;
      tooltipText = `Your order will be dispatched on ${dispatchDayName} by 7:30 PM`;
      supportingText = tooltipText;
      text = `In Stock • Dispatches on ${dispatchDayName}`;
    }
  }

  return {
    enabled: cfg.enabled,
    label: section.label,
    date: dispatchDate,
    dateText,
    text,
    sentence: text ? (inStock ? text : `${section.label}. ${text}`) : section.label,
    showTimer,
    countdown,
    secondsToCutoff,
    textPre,
    textBoldDay,
    textBoldTime,
    headline,
    pdpHeadline,
    cartHeadline,
    tooltipText,
    supportingText,
    isWeekend,
  };
}

/**
 * Legacy string form, kept for callers that only need a sentence. Always the
 * plain-date wording — a frozen string can't tick, so it never renders the
 * countdown template. Prefer useDispatchInfo() / formatDispatchMessage().
 */
export function getEstimatedDispatchDate(isInStock, leadTime = 12, config = null) {
  const info = formatDispatchMessage(config, {
    inStock: Boolean(isInStock),
    leadTime,
    allowTimer: false,
  });
  return info.enabled ? info.text : "";
}

/**
 * The `_Shipping Date` value that lands on the Shopify order, as DD/MM/YYYY —
 * a data field, so the dashboard's dateFormat deliberately doesn't apply.
 *
 * Call it as late as possible: the answer changes the moment the in-stock
 * cutoff passes, so a value stamped at add-to-cart is wrong for any shopper
 * who pays after noon (or on a later day). The payment page re-stamps every
 * line right before the order is created for exactly that reason.
 */
export function getShippingDateValue(config, options = {}) {
  const { date } = formatDispatchMessage(config, { ...options, allowTimer: false });
  return formatDispatchDate(date, "DD/MM/YYYY");
}

function addDeliveryDaysUtc(baseDate, days, excludeSundays = true) {
  const d = new Date(Date.UTC(baseDate.getUTCFullYear(), baseDate.getUTCMonth(), baseDate.getUTCDate()));
  const steps = Math.max(0, Math.trunc(days) || 0);
  for (let i = 0; i < steps; i++) {
    d.setUTCDate(d.getUTCDate() + 1);
    if (excludeSundays && d.getUTCDay() === 0) {
      d.setUTCDate(d.getUTCDate() + 1);
    }
  }
  return d;
}

function formatFullMonthDay(date) {
  return `${DISPATCH_MONTHS_LONG[date.getUTCMonth()]} ${date.getUTCDate()}`;
}

/**
 * Combines Lucira's dispatch date (from formatDispatchMessage) with ClickPost's
 * predicted transit SLA (minDays..maxDays) to produce a customer-facing delivery estimate.
 * Returns null whenever ClickPost EDD is unavailable so callers fall back cleanly.
 */
export function formatDeliveryEstimate(dispatchInfo, edd) {
  if (!dispatchInfo?.date || !edd?.eddAvailable) return null;
  const minDays = Number(edd.minDays);
  const maxDays = Number(edd.maxDays);
  if (!Number.isFinite(minDays) || !Number.isFinite(maxDays) || maxDays <= 0) return null;

  const maxDate = addDeliveryDaysUtc(dispatchInfo.date, Math.max(minDays, maxDays), true);
  // Only the latest day is shown, so the promise is one clear date.
  const dateLabel = formatFullMonthDay(maxDate);

  const dispatchSummary = dispatchInfo.tooltipText || dispatchInfo.text || "";
  return {
    maxDate,
    dateLabel,
    headline: `Delivery by ${dateLabel}`,
    shortText: `Estimated delivery by ${dateLabel}`,
    tooltipText: dispatchSummary
      ? `${dispatchSummary}. Estimated delivery by ${dateLabel}${edd.city ? ` in ${edd.city}` : ""}.`
      : `Estimated delivery by ${dateLabel}${edd.city ? ` in ${edd.city}` : ""}.`,
  };
}

/** Title-case a city string returned by the pincode master ("MUMBAI" -> "Mumbai"). */
export function formatPincodeCity(raw) {
  const s = String(raw || "").trim();
  if (!s) return "";
  return s
    .toLowerCase()
    .split(/\s+/)
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : ""))
    .join(" ");
}
