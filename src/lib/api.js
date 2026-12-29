import { fetchWithRetry } from "@/utils/helpers";
import { logout } from "@/redux/features/user/userSlice";
import { searchContent } from "@/lib/contentSearch";
import { toE164 } from "@/lib/phone";
import { getConvExpLog } from "@/lib/optiphoenix";

/* ================= GENERIC API FETCH ================= */

const BACKEND_URL = (process.env.NEXT_PUBLIC_BACKEND_URL && process.env.NEXT_PUBLIC_BACKEND_URL.trim() !== "") 
  ? process.env.NEXT_PUBLIC_BACKEND_URL 
  : "http://localhost:8080";

export const apiFetch = async (url, options = {}) => {
  // All /api calls now go to the external backend since the local app/api is removed
  // We ensure the URL is absolute to avoid hitting the Next.js server on port 3000
  let finalUrl = url;
  if (url.startsWith("/api") && !url.startsWith("/api/proxy/")) {
    let base = BACKEND_URL.endsWith("/") ? BACKEND_URL.slice(0, -1) : BACKEND_URL;
    if (typeof window !== "undefined" && window.location.protocol === "https:" && base.startsWith("http://") && !base.includes("localhost") && !base.includes("127.0.0.1")) {
      base = base.replace(/^http:\/\//i, "https://");
    }
    finalUrl = `${base}${url}`;
    
    // Debug log to confirm where requests are actually going
    if (typeof window !== "undefined" && process.env.NODE_ENV === "development") {
       console.log(`[apiFetch] Redirecting ${url} to ${finalUrl}`);
    }
  }

  let token = null;
  if (typeof window !== "undefined") {
    try {
      const persistRoot = localStorage.getItem("persist:root");
      if (persistRoot) {
        const rootState = JSON.parse(persistRoot);
        const userState = rootState.user ? JSON.parse(rootState.user) : null;
        if (userState?.accessToken) {
          token = `Bearer ${userState.accessToken}`;
        }
      }
    } catch (e) {
      console.warn("[apiFetch] Failed to retrieve token from localStorage:", e);
    }
  }

  try {
    const res = await fetch(finalUrl, {
      credentials: "include",
      ...options,
      headers: {
        ...(options.body && !(options.body instanceof FormData) ? { "Content-Type": "application/json" } : {}),
        ...(token ? { "Authorization": token } : {}),
        ...(options.headers || {}),
      },
    });

    if (res.status === 204 || res.status === 205) return null;

    const contentType = res.headers.get("content-type");
    let data;

    const rawText = await res.text();
    try {
      data = JSON.parse(rawText);
    } catch (e) {
      data = {
        error: !res.ok ? `Server error (${res.status})` : null,
        raw: rawText
      };
    }

    if (!res.ok) {
      // Handle Unauthorized (Session Expired)
      if (res.status === 401) {
        console.warn("[apiFetch] Unauthorized request. Triggering global logout.", finalUrl);
        if (typeof window !== "undefined") {
          const { store } = await import("@/redux/store");
          
          // Remove any claimed free gifts before logging out so they reset
          const cartItems = store.getState().cart?.items || [];
          const freeGifts = cartItems.filter(item => item.isFreeGift);
          if (freeGifts.length > 0) {
            try {
              const { removeMultipleFromCart } = await import("@/redux/features/cart/cartSlice");
              const lineIds = freeGifts.map(g => g.lineId || g.variantId);
              // Fire and forget so we don't block the logout
              store.dispatch(removeMultipleFromCart({ lineIds }));
            } catch (err) {
              console.error("Failed to remove free gifts on session expiry:", err);
            }
          }
          
          store.dispatch(logout({ isSessionExpired: true }));
        }
        
        const friendlyMsg = "Your session has expired. Please log in again.";
        console.warn(`[apiFetch Unauthorized] ${finalUrl}: ${data?.error || data?.message || `HTTP 401`}`);
        throw new Error(friendlyMsg);
      }

      // Improve error reporting
      const errorMsg = data?.error || data?.message || `HTTP ${res.status}`;
      
      // Downgrade "not found" errors to warnings to prevent console pollution
      if (res.status === 404 || errorMsg.toLowerCase().includes("not found")) {
        console.warn(`[apiFetch Resource Not Found] ${finalUrl}: ${errorMsg}`);
        return data || { error: errorMsg, status: res.status };
      } else if (res.status === 403) {
        console.warn(`[apiFetch Unauthorized] ${finalUrl}: ${errorMsg}`);
      } else if (!options.suppressErrorLog) {
        console.error(`[apiFetch Error] ${finalUrl}: ${errorMsg}`, data);
      }
      
      throw new Error(errorMsg);
    }

    return data;
  } catch (err) {
    if (err.name === "TypeError" && err.message === "Failed to fetch") {
      console.error(`[apiFetch Network Error] Could not connect to ${finalUrl}. Ensure the Fastify backend is running.`);
    }
    throw err;
  }
};
/* ================= AUTH HELPERS ================= */

/* ================= SEND OTP ================= */

export const sendOtpApi = (mobile) =>
  apiFetch("/api/auth/send-otp", {
    method: "POST",
    body: JSON.stringify({ mobile: toE164(mobile) || mobile }),
  });

/* ================= VERIFY OTP ================= */

// Proof from verify-otp that a new customer's number was confirmed; registerCustomer sends it back.
let phoneProof = null; // { mobile, token }

// `extra` carries optional flags such as { rewardSource: "scratch_card" },
// which makes the backend return the customer's signup reward with the login.
export const verifyOtpApi = async (mobile, otp, sessionId = null, extra = {}) => {
  const sourcePage = typeof window !== 'undefined' ? window.location.pathname : '/';
  const finalSessionId = sessionId || (typeof window !== 'undefined' ? localStorage.getItem("cart_session_id") : null);
  const e164 = toE164(mobile) || mobile;
  const data = await apiFetch("/api/auth/verify-otp", {
    method: "POST",
    body: JSON.stringify({ ...extra, mobile: e164, otp, canCompleteProfile: true, sessionId: finalSessionId, sourcePage, conv_exp_log: getConvExpLog() }),
  });
  phoneProof = data?.phoneToken ? { mobile: e164, token: data.phoneToken } : null;
  return data;
};

// Finishes a login that verify-otp answered with PROFILE_REQUIRED (store account
// without an email). Resolves to the same LOGIN response verify-otp gives.
export const completeProfileApi = ({ sessionId, ...payload }) =>
  apiFetch("/api/auth/complete-profile", {
    method: "POST",
    suppressErrorLog: true,
    body: JSON.stringify({
      ...payload,
      mobile: toE164(payload.mobile) || payload.mobile,
      sessionId: sessionId || (typeof window !== "undefined" ? localStorage.getItem("cart_session_id") : null),
      sourcePage: typeof window !== "undefined" ? window.location.pathname : "/",
      conv_exp_log: getConvExpLog(),
    }),
  });

/* ================= POPUP VIEW TRACKING ================= */

// Fire-and-forget (sendBeacon survives page unload) — seconds the scratch card was on screen.
export const trackScratchCardView = (sessionId, seconds = 1, extra = {}) => {
  if (typeof window === "undefined" || !sessionId || seconds < 1) return;
  const base = BACKEND_URL.endsWith("/") ? BACKEND_URL.slice(0, -1) : BACKEND_URL;
  const body = JSON.stringify({
    event: "scratch_card_view",
    sessionId,
    page: window.location.pathname,
    metadata: { ...extra, durationSeconds: Math.max(1, seconds) },
  });
  try {
    if (navigator.sendBeacon) {
      navigator.sendBeacon(`${base}/api/track`, new Blob([body], { type: "application/json" }));
    } else {
      fetch(`${base}/api/track`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
        keepalive: true,
      }).catch(() => {});
    }
  } catch {}
};

// Fire-and-forget (sendBeacon survives page unload) — seconds the spin wheel / login popup was on screen.
export const trackSpinWheelView = (sessionId, seconds = 1, source = "popup") => {
  if (typeof window === "undefined" || !sessionId || seconds < 1) return;
  const base = BACKEND_URL.endsWith("/") ? BACKEND_URL.slice(0, -1) : BACKEND_URL;
  const body = JSON.stringify({
    event: "spin_wheel_view",
    sessionId,
    page: window.location.pathname,
    metadata: { durationSeconds: Math.max(1, seconds), source },
  });
  try {
    if (navigator.sendBeacon) {
      navigator.sendBeacon(`${base}/api/track`, new Blob([body], { type: "application/json" }));
    } else {
      fetch(`${base}/api/track`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
        keepalive: true,
      }).catch(() => {});
    }
  } catch {}
};

// Fire-and-forget (sendBeacon survives page unload) — seconds the ATC / Cart / Auth popup was on screen.
export const trackAuthModalView = (sessionId, source = "atc_login", seconds = 1) => {
  if (typeof window === "undefined" || !sessionId || seconds < 1) return;
  const base = BACKEND_URL.endsWith("/") ? BACKEND_URL.slice(0, -1) : BACKEND_URL;
  const cleanSource = (source || "atc_login").toLowerCase().trim();
  const eventName = cleanSource.endsWith("_view") ? cleanSource : `${cleanSource}_view`;
  const body = JSON.stringify({
    event: eventName,
    sessionId,
    page: window.location.pathname,
    metadata: { durationSeconds: Math.max(1, seconds), source: cleanSource },
  });
  try {
    if (navigator.sendBeacon) {
      navigator.sendBeacon(`${base}/api/track`, new Blob([body], { type: "application/json" }));
    } else {
      fetch(`${base}/api/track`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
        keepalive: true,
      }).catch(() => {});
    }
  } catch {}
};

/* ================= SIGNUP REWARD LOOKUP ================= */

// Scratch-card popup, before OTP: { exists, firstName, reward: { label, amount, status } | null }.
// Never contains the coupon code — that only comes back from verify/register.
export const rewardLookupApi = (mobile) =>
  apiFetch("/api/auth/reward-lookup", {
    method: "POST",
    body: JSON.stringify({ mobile: toE164(mobile) || mobile }),
  });

/* ================= REGISTER ================= */

export const checkCustomerApi = (payload) =>
  apiFetch("/api/auth/check-customer", {
    method: "POST",
    body: JSON.stringify({ 
      ...payload, 
      mobile: toE164(payload.mobile) || payload.mobile 
    }),
  });

export const registerCustomer = (payload) => {
  const sourcePage = typeof window !== 'undefined' ? window.location.pathname : '/';
  const sid = payload.sessionId || (typeof window !== 'undefined' ? localStorage.getItem("cart_session_id") : null);
  const e164 = toE164(payload.mobile) || payload.mobile;
  return apiFetch("/api/auth/register", {
    method: "POST",
    body: JSON.stringify({ 
      ...payload, 
      sessionId: sid,
      mobile: e164,
      ...(phoneProof?.mobile === e164 ? { phoneToken: phoneProof.token } : {}),
      sourcePage,
      conv_exp_log: getConvExpLog()
    }),
  });
};

/* ================= SPIN THE WHEEL PRIZE ================= */

// Stores the wheel reward on the Shopify customer record
// (metafield custom.win_prize_spin_the_sheel). This hits the Next.js route
// directly — not apiFetch — because the write needs the Admin token, which
// only exists server-side in this app.
export const saveSpinPrize = async ({ customerId, email, mobile, prize }) => {
  const res = await fetch("/api/customer/spin-prize", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ customerId, email, mobile, prize }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
  return data;
};

// Reads back the wheel reward stored on the customer's Shopify record so
// /admin can surface it. Same reasoning as saveSpinPrize — hits the Next.js
// route directly since the read needs the Admin token.
export const fetchRewardCoupon = async ({ customerId, email, mobile }) => {
  const res = await fetch("/api/customer/reward-coupon", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ customerId, email, mobile }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
  return data;
};

// Background sync of the Convert.com experiment log (localStorage
// conv_zoho_exp_log) to the customer's OptiPhoenix metafield. Plain fetch, not
// apiFetch: a failed analytics sync must never trigger apiFetch's 401 logout.
export const saveOptiPhoenixLog = async (log, accessToken) => {
  let base = BACKEND_URL.replace(/\/$/, "");
  if (window.location.protocol === "https:" && base.startsWith("http://") && !base.includes("localhost") && !base.includes("127.0.0.1")) {
    base = base.replace(/^http:\/\//i, "https://");
  }
  const res = await fetch(`${base}/api/customer/optiphoenix`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Authorization": `Bearer ${accessToken}` },
    body: JSON.stringify({ log }),
  });
  return res.ok;
};

// Downloads the OrnaVerse invoice PDF ("New Invoice Format") for an order.
// Plain fetch, not apiFetch: the response is a binary PDF, not JSON.
// Returns { blob, filename }; throws with the backend's message on failure.
export const downloadOrderInvoice = async (orderId, accessToken) => {
  let base = BACKEND_URL.replace(/\/$/, "");
  if (window.location.protocol === "https:" && base.startsWith("http://") && !base.includes("localhost") && !base.includes("127.0.0.1")) {
    base = base.replace(/^http:\/\//i, "https://");
  }
  const res = await fetch(`${base}/api/customer/orders/${encodeURIComponent(orderId)}/invoice`, {
    headers: accessToken ? { "Authorization": `Bearer ${accessToken}` } : {},
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data?.error || `Could not download the invoice (HTTP ${res.status})`);
  }
  const disposition = res.headers.get("content-disposition") || "";
  const filename = disposition.match(/filename="?([^";]+)"?/i)?.[1] || `Lucira-Invoice-${orderId}.pdf`;
  return { blob: await res.blob(), filename };
};

// Store credits available to this customer in OrnaVerse (credit notes, exchange/buyback credit,
// advances, scheme balances). Returns { linked, total, credits }.
export const fetchCustomerCredits = (accessToken) =>
  apiFetch("/api/customer/credits", {
    headers: accessToken ? { "Authorization": `Bearer ${accessToken}` } : {}
  });

// PDF of one credit's OrnaVerse document (credit note, receipt…). Returns { blob, filename }.
export const downloadCreditDocument = async (creditId, accessToken) => {
  let base = BACKEND_URL.replace(/\/$/, "");
  if (window.location.protocol === "https:" && base.startsWith("http://") && !base.includes("localhost") && !base.includes("127.0.0.1")) {
    base = base.replace(/^http:\/\//i, "https://");
  }
  const res = await fetch(`${base}/api/customer/credits/${encodeURIComponent(creditId)}/pdf`, {
    headers: accessToken ? { "Authorization": `Bearer ${accessToken}` } : {},
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data?.error || `Could not download the document (HTTP ${res.status})`);
  }
  const disposition = res.headers.get("content-disposition") || "";
  const filename = disposition.match(/filename="?([^";]+)"?/i)?.[1] || `Lucira-Credit-${creditId}.pdf`;
  return { blob: await res.blob(), filename };
};

export const fetchCustomerProfile = (accessToken) =>
  apiFetch("/api/customer/profile", {
    headers: accessToken ? { "Authorization": `Bearer ${accessToken}` } : {}
  });

export const fetchCustomerOrders = (accessToken) =>
  apiFetch("/api/customer/orders", {
    headers: accessToken ? { "Authorization": `Bearer ${accessToken}` } : {}
  });

export const fetchCustomerDashboardStats = (accessToken) =>
  apiFetch("/api/customer/dashboard-stats", {
    headers: accessToken ? { "Authorization": `Bearer ${accessToken}` } : {}
  });

// The birthday / anniversary coupons this customer can use today — open from
// 7 days before the date they saved in My Account → Rewards, for 14 days.
// Empty for everyone outside that window; the backend decides, never the client.
export const fetchOccasionCoupons = (accessToken) => {
  if (!accessToken || accessToken.startsWith('simulated_')) return Promise.resolve({ coupons: [] });
  return apiFetch("/api/customer/occasion-coupons", {
    headers: { "Authorization": `Bearer ${accessToken}` },
    suppressErrorLog: true,
  });
};

export const fetchCustomerAddresses = (accessToken) => {
  if (!accessToken || accessToken.startsWith('simulated_')) return Promise.resolve({ addresses: [], customer: null, defaultAddressId: null });
  return apiFetch("/api/customer/addresses", {
    headers: { "Authorization": `Bearer ${accessToken}` }
  });
};

// Latest address Nitro holds for the signed-in customer's OTP-verified number, or null.
export const fetchNitroAddress = async (accessToken) => {
  const data = await apiFetch("/api/nitro/address", {
    headers: { "Authorization": `Bearer ${accessToken}` },
    suppressErrorLog: true,
  });
  return data?.address || null;
};

export const createCustomerAddress = ({ address, makeDefault = false }, accessToken) =>
  apiFetch("/api/customer/addresses", {
    method: "POST",
    headers: accessToken ? { "Authorization": `Bearer ${accessToken}` } : {},
    body: JSON.stringify({ address, makeDefault }),
  });

export const updateCustomerAddress = ({ addressId, address, makeDefault = false }, accessToken) =>
  apiFetch("/api/customer/addresses", {
    method: "PATCH",
    headers: accessToken ? { "Authorization": `Bearer ${accessToken}` } : {},
    body: JSON.stringify({ addressId, address, makeDefault, mode: "update" }),
  });

export const selectDefaultCustomerAddress = (addressId, accessToken) =>
  apiFetch("/api/customer/addresses", {
    method: "PATCH",
    headers: accessToken ? { "Authorization": `Bearer ${accessToken}` } : {},
    body: JSON.stringify({ addressId, mode: "default" }),
  });

export const deleteCustomerAddress = (addressId, accessToken) =>
  apiFetch(`/api/customer/addresses?addressId=${encodeURIComponent(addressId)}`, {
    method: "DELETE",
    headers: accessToken ? { "Authorization": `Bearer ${accessToken}` } : {},
  });

export const fetchWishlistApi = (userId = "", sessionId = "") => {
  const q = new URLSearchParams();
  if (userId) q.set("userId", userId);
  if (sessionId) q.set("sessionId", sessionId);
  const path = q.toString() ? `/api/wishlist?${q.toString()}` : "/api/wishlist";
  return apiFetch(path);
};

export const addWishlistApi = (payload, userId = "", sessionId = "") => {
  const q = new URLSearchParams();
  if (userId) q.set("userId", userId);
  if (sessionId) q.set("sessionId", sessionId);
  const path = q.toString() ? `/api/wishlist?${q.toString()}` : "/api/wishlist";
  return apiFetch(path, {
    method: "POST",
    body: JSON.stringify({ product: payload, userId, sessionId }),
  });
};

export const syncWishlistApi = (items, userId = "", sessionId = "") => {
  const q = new URLSearchParams();
  if (userId) q.set("userId", userId);
  if (sessionId) q.set("sessionId", sessionId);
  const path = q.toString() ? `/api/wishlist?${q.toString()}` : "/api/wishlist";
  return apiFetch(path, {
    method: "POST",
    body: JSON.stringify({ items, userId, sessionId }),
  });
};

export const removeWishlistApi = (productId, variantId = "", userId = "", sessionId = "") => {
  const q = new URLSearchParams();
  q.set("productId", productId);
  if (variantId) q.set("variantId", variantId);
  if (userId) q.set("userId", userId);
  if (sessionId) q.set("sessionId", sessionId);
  return apiFetch(`/api/wishlist?${q.toString()}`, {
    method: "DELETE",
  });
};

export const fetchCheckoutAddressSelection = (accessToken) =>
  apiFetch("/api/checkout/address-selection", {
    headers: accessToken ? { "Authorization": `Bearer ${accessToken}` } : {}
  });

export const saveCheckoutAddressSelection = ({ billingAddressMode, billingAddressId = "" }, accessToken) =>
  apiFetch("/api/checkout/address-selection", {
    method: "PATCH",
    headers: accessToken ? { "Authorization": `Bearer ${accessToken}` } : {},
    body: JSON.stringify({ billingAddressMode, billingAddressId }),
  });

export const createRazorpayOrder = (payload, accessToken) =>
  apiFetch("/api/payment/razorpay/order", {
    method: "POST",
    headers: accessToken ? { "Authorization": `Bearer ${accessToken}` } : {},
    body: JSON.stringify(payload),
  });

export const completeRazorpayPayment = (payload, accessToken) =>
  apiFetch("/api/payment/razorpay/complete", {
    method: "POST",
    headers: accessToken ? { "Authorization": `Bearer ${accessToken}` } : {},
    body: JSON.stringify(payload),
  });

export const createPhonePeOrder = (payload, accessToken) =>
  apiFetch("/api/payment/phonepe/order", {
    method: "POST",
    headers: accessToken ? { "Authorization": `Bearer ${accessToken}` } : {},
    body: JSON.stringify(payload),
  });

export const verifyPhonePePayment = (payload, accessToken) =>
  apiFetch("/api/payment/phonepe/verify", {
    method: "POST",
    headers: accessToken ? { "Authorization": `Bearer ${accessToken}` } : {},
    body: JSON.stringify(payload),
  });

/* ================= ATTACH CART ================= */

export const attachCartApi = ({ cartId }, accessToken) =>
  apiFetch("/api/cart/attach", {
    method: "POST",
    headers: accessToken ? { "Authorization": `Bearer ${accessToken}` } : {},
    body: JSON.stringify({ cartId }),
  });

/* ================= CREATE CART ================= */

export const createCartApi = () =>
  apiFetch("/api/cart/create", {
    method: "POST",
    body: JSON.stringify({}),
  });

/* ================= SEARCH RESULTS ================= */

export const fetchSearchResults = async (query) => {
  if (!query) return { results: [] };
  try {
    // Products/collections come from the backend; blog articles and pages are not
    // indexed there, so they are fetched from Shopify in parallel.
    const [data, content] = await Promise.all([
      apiFetch(`/api/products/search?q=${encodeURIComponent(query)}&limit=3&lite=true`),
      searchContent(query, 4),
    ]);
    const formatPrice = (num) => {
      if (!num && num !== 0) return '';
      return '₹' + new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(Math.round(Number(num)));
    };
    // Map products → results shape expected by SearchPopup
    const productResults = (data.products || []).filter(p => !p.tags?.some(t => t?.toLowerCase() === 'hidden')).map(p => ({
      id: p.shopifyId || p.id,
      title: p.title,
      url: p.type === 'page' ? `/pages/${p.handle}` : p.type === 'article' ? `/blogs/${p.handle}` : `/products/${p.handle}`,
      image: p.image || p.variants?.[0]?.image || '',
      price: p.type === 'page' || p.type === 'article' ? '' : formatPrice(p.price_breakup?.total || p.price),
      isCollection: false,
    }));
    const collectionResults = (data.matchedCollections || data.collections || []).filter(c => !c.title.toLowerCase().includes('byj') && !c.handle.toLowerCase().includes('byj')).map(c => ({
      id: c.shopifyId || c.id || c._id,
      title: c.title,
      url: `/collections/${c.handle}`,
      image: c.image || '',
      isCollection: true,
    }));
    const contentResults = (content || []).map(c => ({
      id: c.id,
      title: c.title,
      url: c.url,
      image: c.image || '',
      price: '',
      isCollection: false,
      isContent: true,
      contentType: c.type === 'article' ? 'Blog' : 'Page',
    }));
    return { results: [...collectionResults, ...productResults, ...contentResults] };
  } catch (err) {
    console.error('[fetchSearchResults] Error:', err);
    return { results: [] };
  }
};

export const trackProductSearchClick = async (productId) => {
  if (!productId) return;
  try {
    await apiFetch("/api/products/search/track", {
      method: "POST",
      body: JSON.stringify({ productId }),
    });
  } catch (err) {
    // console.error("Failed to track click", err); // Suppress 404 errors for unimplemented legacy endpoint
  }
};


/* ================= SEARCH ENHANCEMENTS ================= */

export const fetchAnalyticsSearch = () =>
  apiFetch("/api/products/analytics-search");

export const fetchHomeComponent = (componentName) =>
  apiFetch(`/api/products/home-component/${encodeURIComponent(componentName)}`);


/* ================= COLLECTION PRODUCTS ================= */

export const fetchCollectionProducts = async (params) => {
  const q = new URLSearchParams();
  q.set("handle", params.handle);
  q.set("limit", params.limit || 20);
  if (params.cursor) q.set("cursor", params.cursor);
  if (params.sort) q.set("sort", params.sort);
  if (params.filters !== undefined) {
    q.set("filters", params.filters);
  }
  return apiFetch(`/api/collection?${q.toString()}`);
};

/* ================= COLLECTION FILTERS ================= */

export const fetchCollectionFilters = async (handle) => {
  if (!handle) return { filters: {} };
  return apiFetch(`/api/collection/filters?handle=${handle}`);
};

/* ================= PRODUCT MEDIA ================= */

export const fetchProductMedia = async (handle) => {
  if (!handle) throw new Error("Handle required");
  return apiFetch(`/api/products/media?handle=${handle}`);
};

/* ================= VARIANT PRICING ================= */

export const fetchVariantPricing = async (variantId, productId = "") => {
  if (!variantId) throw new Error("Variant ID required");
  const url = `/api/products/pricing?variantId=${variantId}${productId ? `&productId=${productId}` : ""}`;
  return apiFetch(url);
};

/* ================= PRODUCT REVIEWS ================= */

export const fetchProductReviews = async (productId) => {
  if (!productId) throw new Error("Product ID required");
  return apiFetch(`/api/reviews?productId=${productId}`);
};

/* ================= LOCAL RATES ================= */

export const fetchLocalRates = () => apiFetch("/api/local-rates");

/* ================= ORNAVERSE SCHEMES ================= */

export const fetchOrnaverseCustomer = (param, email = null) => {
  const body = (typeof param === "object" && param !== null)
    ? param
    : { mobile: param, ...(email ? { email } : {}) };
  return apiFetch("/api/schemes/customer/get", {
    method: "POST",
    body: JSON.stringify(body),
  });
};

export const updateOrnaverseCustomer = (payload) =>
  apiFetch("/api/schemes/customer/update", {
    method: "POST",
    body: JSON.stringify(payload),
  });

export const createOrnaverseCustomer = (payload) =>
  apiFetch("/api/schemes/customer/create", {
    method: "POST",
    body: JSON.stringify(payload),
  });

export const createOrnaverseEnrollment = (payload) =>
  apiFetch("/api/schemes/enrollments/create", {
    method: "POST",
    body: JSON.stringify(payload),
  });

export const fetchOrnaverseEnrollments = (partyId) =>
  apiFetch(`/api/schemes/enrollments?party_id=${partyId}`);

export const createOrnaverseReceipt = (payload) =>
  apiFetch("/api/schemes/receipt/create", {
    method: "POST",
    body: JSON.stringify(payload),
  });

// Paying one scheme installment (My Account → Schemes). Month, amount and owner are decided by the backend.
export const fetchSchemeInstallmentStatus = (enrollmentId) =>
  apiFetch(`/api/schemes/installment/status?enrollment_id=${encodeURIComponent(enrollmentId)}`, { suppressErrorLog: true });

export const createSchemeInstallmentOrder = (payload) =>
  apiFetch("/api/schemes/installment/create-order", {
    method: "POST",
    suppressErrorLog: true,
    body: JSON.stringify(payload),
  });

export const verifySchemeInstallment = (payload) =>
  apiFetch("/api/schemes/installment/verify", {
    method: "POST",
    suppressErrorLog: true,
    body: JSON.stringify(payload),
  });

export const fetchSchemeOfferSettings = () => apiFetch("/api/settings/scheme-offer");

// Dispatch/delivery-estimate config written by the dashboard's Dispatch Settings
// page. Read through useDispatchInfo() rather than called directly — the hook
// caches it store-wide so the PDP, cart and shipping page share one request.
export const fetchDispatchSettings = () => apiFetch("/api/settings/dispatch");

export const createSchemeRazorpayPlan = (amount, tenure) =>
  apiFetch("/api/schemes/razorpay/plan", {
    method: "POST",
    body: JSON.stringify({ amount, tenure }),
  });

/* ================= DGRP APIS ================= */

export const fetchDgrpConfig = () => apiFetch("/api/dgrp/config");

export const createDgrpAdvanceOrder = (payload) =>
  apiFetch("/api/dgrp/create-advance-order", {
    method: "POST",
    body: JSON.stringify(payload),
  });

export const verifyDgrpAdvancePayment = (payload) =>
  apiFetch("/api/dgrp/verify-advance-payment", {
    method: "POST",
    body: JSON.stringify(payload),
  });

export const fetchUserDgrpPlans = (params = {}) => {
  const query = new URLSearchParams(params).toString();
  return apiFetch(`/api/dgrp/user-plans${query ? `?${query}` : ""}`);
};

export const createDgrpInstallmentOrder = (payload) =>
  apiFetch("/api/dgrp/installment/create-order", {
    method: "POST",
    body: JSON.stringify(payload),
  });

export const verifyDgrpInstallmentPayment = (payload) =>
  apiFetch("/api/dgrp/installment/verify", {
    method: "POST",
    body: JSON.stringify(payload),
  });

export const calculateDgrpPreclose = (planId) =>
  apiFetch("/api/dgrp/preclose/calculate", {
    method: "POST",
    body: JSON.stringify({ plan_id: planId }),
  });

export const createDgrpPrecloseOrder = (planId) =>
  apiFetch("/api/dgrp/preclose/create-order", {
    method: "POST",
    body: JSON.stringify({ plan_id: planId }),
  });

export const verifyDgrpPreclosePayment = (payload) =>
  apiFetch("/api/dgrp/preclose/verify", {
    method: "POST",
    body: JSON.stringify(payload),
  });

export const fetchOffersPageSettings = () => apiFetch("/api/settings/offers-page");

/* ================= EVENT EXHIBITION APIS ================= */

export const checkExhibitionCustomerApi = (mobile) =>
  apiFetch("/api/exhibition/check", {
    method: "POST",
    body: JSON.stringify({ mobile: toE164(mobile) || mobile }),
  });

export const sendExhibitionOtpApi = (mobile, extra = {}) =>
  apiFetch("/api/exhibition/send-otp", {
    method: "POST",
    body: JSON.stringify({
      mobile: toE164(mobile) || mobile,
      ...extra,
    }),
  });

export const verifyExhibitionOtpApi = (mobile, otp) =>
  apiFetch("/api/exhibition/verify-otp", {
    method: "POST",
    body: JSON.stringify({ mobile: toE164(mobile) || mobile, otp }),
  });

export const claimExhibitionRewardApi = (payload) =>
  apiFetch("/api/exhibition/claim", {
    method: "POST",
    body: JSON.stringify({
      ...payload,
      mobile: toE164(payload.mobile) || payload.mobile,
    }),
  });
