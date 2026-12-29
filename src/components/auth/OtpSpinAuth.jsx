"use client";

import React, { useState, useEffect, useRef, useMemo } from "react";
import { useRouter, usePathname } from "next/navigation";
import { useDispatch, useSelector } from "react-redux";
import { toast } from "react-toastify";
import { motion, useAnimation, AnimatePresence } from "framer-motion";
import {
  apiFetch,
  sendOtpApi,
  verifyOtpApi,
  registerCustomer,
  checkCustomerApi,
  fetchOrnaverseCustomer,
  createOrnaverseCustomer,
  saveSpinPrize,
  trackSpinWheelView,
} from "@/lib/api";
import { login, setAvatar } from "@/redux/features/user/userSlice";
import { mergeGuestWishlist } from "@/redux/features/wishlist/wishlistSlice";
import { mergeCart, getSessionId } from "@/redux/features/cart/cartSlice";
import { pushLogin, pushSignup } from "@/lib/gtm";
import { toE164, cleanPhoneInput } from "@/lib/phone";
import { isScratchSignupOn, trackSignupSuccess } from "@/lib/signupExperiment";
import { getCachedScratchConfig, loadScratchConfig, resolveScratchTheme } from "@/lib/scratchCardConfig";
import { AddEmailStep } from "@/components/auth/AddEmailStep";
import { useMediaQuery } from "@/hooks/useMediaQuery";

const SPIN_PRIZES = [
  { label: "₹1,500 OFF", value: "1500_off", chance: 33.33 },
  { label: "₹1,000 OFF", value: "1000_off", chance: 33.33 },
  { label: "₹750 OFF", value: "750_off", chance: 33.34 },
  { label: "Diamond Pendant", value: "diamond_pendant", chance: 0 },
  { label: "₹5,000 OFF", value: "5000_off", chance: 0 },
  { label: "₹10,000 OFF", value: "10000_off", chance: 0 },
];

const WHEEL_SEGMENTS = [
  { value: "diamond_pendant", label: "Diamond Pendant", centerAngle: 0 },
  { value: "1500_off", label: "₹1,500 OFF", centerAngle: 60 },
  { value: "10000_off", label: "₹10,000 OFF", centerAngle: 120 },
  { value: "1000_off", label: "₹1,000 OFF", centerAngle: 180 },
  { value: "5000_off", label: "₹5,000 OFF", centerAngle: 240 },
  { value: "750_off", label: "₹750 OFF", centerAngle: 300 },
];

const COUPON_MAP = {
  "750_off": "GRAND750",
  "1000_off": "GRAND1000",
  "1500_off": "GRAND1500",
};

const NITRO_ORG_ID = process.env.NEXT_PUBLIC_NITRO_ORG_ID;

// Single "Full Name" field is split into firstName/lastName so the rest of the
// signup flow (registerCustomer, Ornaverse, GTM) is untouched. When a middle/
// father's name is present it stays with the first name — only the last word
// becomes the last name, e.g. "Rohan Kumar Sharma" -> "Rohan Kumar" / "Sharma".
function splitFullName(value) {
  const parts = String(value ?? "").trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return { firstName: parts[0] || "", lastName: "" };
  const lastName = parts.pop();
  return { firstName: parts.join(" "), lastName };
}

// User Profile Enrichment: tell Nitro this user consented (first-party) and
// hand over the PII from a fresh pop-up submission so Nitro can stitch it to
// its event stream and act as a one-click login next time. Best-effort only.
function nitroEnrich({ email, phone, name, isConsented }) {
  if (typeof window === "undefined" || typeof window.nitro?.identify !== "function") return;
  if (!phone) return;
  try {
    window.nitro.identify(
      email || "",
      phone,
      name || "",
      { source: "popup", org_token: NITRO_ORG_ID, is_consented: !!isConsented },
      function () {
        try {
          if (isConsented) window.nitro.pushEvent("is_consented", { phone });
          window.nitro.pushEvent("otp_verified", { phone });
        } catch (_) {}
      }
    );
  } catch (_) {}
}

// The OTP is done: /register reads this and goes straight to name + email.
function rememberVerifiedSignup(mobile) {
  try {
    sessionStorage.setItem("lucira_signup_prefill", mobile);
    sessionStorage.setItem("lucira_signup_verified_at", String(Date.now()));
  } catch {}
}

export function OtpSpinAuth({ 
  onSuccess, 
  onClose, 
  initialMobile = "", 
  initialStep = "login", 
  onStepChange,
  forceShowWheel = false,
  overrideHeading = "",
  overrideSubtext = "",
  overrideButtonText = "",
  showCloseButton = true,
  isPopup = false,
  hideRegisterLink = false,
  // Set only for the auto popup (signup A/B test); null = no test tracking.
  experimentVariant = null,
  experimentDevice = null,
}) {
  const router = useRouter();
  // A/B success metric: one promoClick per successful popup login/sign-up.
  const trackSuccess = (isNewUser, rewardValue) =>
    trackSignupSuccess({ variant: experimentVariant, isNewUser, rewardValue });
  // Tags the Shopify customer with the popup variant they signed up through.
  const experimentTags = experimentVariant
    ? { tags: `signup_${experimentVariant}, signup_popup_${experimentDevice || "mobile"}` }
    : {};
  const isMobile = useMediaQuery("(max-width: 768px)");
  // Dashboard signup settings: while the scratch card is on for this device,
  // this form shows no wheel and uses the live theme's copy; signup itself is
  // the dashboard scratch card (AuthDialog / the /register page). Decided after
  // mount so the server render (which can't see the settings) never differs.
  const [dashboardSignup, setDashboardSignup] = useState({ scratch: false, copy: null });
  useEffect(() => {
    let alive = true;
    const decide = () =>
      alive &&
      setDashboardSignup({
        scratch: isScratchSignupOn(isMobile ? "mobile" : "desktop"),
        copy: resolveScratchTheme(getCachedScratchConfig()).copy,
      });
    decide();
    loadScratchConfig().then(decide);
    return () => {
      alive = false;
    };
  }, [isMobile]);
  const pathname = usePathname();
  const dispatch = useDispatch();
  const controls = useAnimation();
  const authRedirectPath = useSelector((state) => state.user.authRedirectPath);
  const redirectTargetRef = useRef(null);

  useEffect(() => {
    // Priority: Redux > localStorage > Current Path
    const storedPath = localStorage.getItem("auth_redirect_path");
    if (authRedirectPath) {
      redirectTargetRef.current = authRedirectPath;
    } else if (storedPath) {
      redirectTargetRef.current = storedPath;
    }
  }, [authRedirectPath]);

  const [step, setStep] = useState(initialStep); // login, otp, register, success
  const [mobile, setMobile] = useState(initialMobile);
  const [mobileError, setMobileError] = useState("");
  const [otpError, setOtpError] = useState("");

  const handleStepChange = (newStep, extra = {}) => {
    // The number travels with "register" so a parent that swaps in the
    // dashboard scratch card for signup (AuthDialog) can pre-fill it.
    if (onStepChange) onStepChange(newStep, { mobile, ...extra });
    else setStep(newStep);
  };

  useEffect(() => {
    setStep(initialStep);
  }, [initialStep]);

  useEffect(() => {
    if (initialMobile) setMobile(initialMobile);
  }, [initialMobile]);

  const [otp, setOtp] = useState(["", "", "", ""]);
  const [fullName, setFullName] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [timer, setTimer] = useState(0);
  const [wonPrize, setWonPrize] = useState(null);
  const [isSpinning, setIsSpinning] = useState(false);
  const [consent, setConsent] = useState(true);
  const [pendingRegister, setPendingRegister] = useState(false);
  const [isMobileVerified, setIsMobileVerified] = useState(false);
  const [couponCopied, setCouponCopied] = useState(false);

  const isSchemeFlow = pathname?.startsWith("/schemes") || 
                       (typeof window !== "undefined" && localStorage.getItem("auth_redirect_path")?.startsWith("/schemes"));

  const [profile, setProfile] = useState(null); // PROFILE_REQUIRED answer, for the email step
  const otpRefs = [useRef(), useRef(), useRef(), useRef()];
  const mobileRef = useRef();
  const firstNameRef = useRef();
  const timerRef = useRef();

  useEffect(() => {
    if (timer > 0) {
      timerRef.current = setTimeout(() => setTimer(timer - 1), 1000);
    }
    return () => clearTimeout(timerRef.current);
  }, [timer]);

  // Reset verification if mobile changes
  useEffect(() => {
    setIsMobileVerified(false);
  }, [mobile]);

  // Focus management for different steps
  useEffect(() => {
    if (step === "otp") {
      const timerId = setTimeout(() => {
        otpRefs[0]?.current?.focus();
      }, 100);
      return () => clearTimeout(timerId);
    }
  }, [step]);

  // Track popup / modal view and on-screen duration for Spin the Wheel & Login
  useEffect(() => {
    const start = Date.now();
    let sent = false;
    const sid = getSessionId();

    const flush = () => {
      if (sent) return;
      sent = true;
      const duration = Math.max(1, Math.round((Date.now() - start) / 1000));
      trackSpinWheelView(sid, duration, isPopup ? "auto_popup" : "modal");
    };

    window.addEventListener("pagehide", flush);
    return () => {
      flush();
      window.removeEventListener("pagehide", flush);
    };
  }, [isPopup]);


  const loginSuccess = async (data, isSignup = false, skipRedirect = false, ornaUser = null) => {
    // 1. Identify where we need to go
    const reduxPath = authRedirectPath;
    const localPath = typeof window !== "undefined" ? localStorage.getItem("auth_redirect_path") : null;
    const refPath = redirectTargetRef.current;
    
    // Prioritize intended checkout path over everything else. `hideRegisterLink` is a
    // pathname-based UI cosmetic (hide the register link while on /checkout/cart) and
    // must NOT drive navigation — otherwise any login on that page (Saving Zone coupon
    // unlock, move-to-wishlist, etc.) gets swept into the checkout flow along with the
    // actual "Proceed to Checkout" button. Only an explicitly-set redirect path counts.
    let target = "/";
    if (refPath === "/checkout/shipping" || reduxPath === "/checkout/shipping" || localPath === "/checkout/shipping") {
      target = "/checkout/shipping";
    } else {
      target = refPath || reduxPath || localPath || pathname || "/";
    }

    if (typeof window !== "undefined") {
      localStorage.removeItem("auth_redirect_path"); // Clean up
    }

    const user = data.user || data.customer;
    const userId = user?.id;
    const canonicalPhone = toE164(mobile || user?.mobile || user?.phone);

    if (isSignup) {
      pushSignup({
        id: userId,
        mobile: canonicalPhone || mobile,
        phone: canonicalPhone || mobile,
        email: user?.email,
        name: user?.first_name ? `${user.first_name} ${user.last_name || ""}`.trim() : (canonicalPhone || mobile || "")
      });
    } else {
      pushLogin({
        id: userId,
        mobile: canonicalPhone || mobile,
        phone: canonicalPhone || mobile,
        email: user?.email,
        name: user?.first_name ? `${user.first_name} ${user.last_name || ""}`.trim() : (canonicalPhone || mobile || "")
      });
    }
    
    dispatch(
      login({
        user: {
          id: userId,
          mobile: canonicalPhone || mobile,
          phone: canonicalPhone || mobile,
          email: user?.email,
          first_name: user?.first_name,
          last_name: user?.last_name,
          party_id: ornaUser?.party_id || null,
          name:
            user?.first_name
              ? `${user.first_name} ${user.last_name || ""}`.trim()
              : (canonicalPhone || mobile || ""),
        },
        accessToken: data.accessToken,
      })
    );

    // Nitro enrichment: push the verified PII + first-party consent so Nitro can
    // stitch it and enable one-click login on the next visit. Best-effort.
    nitroEnrich({
      email: email || user?.email || "",
      phone: mobile,
      name:
        [user?.first_name || firstName, user?.last_name || lastName]
          .filter(Boolean)
          .join(" ")
          .trim(),
      isConsented: consent,
    });

    try {
      const avData = await apiFetch("/api/customer/profile/avatar");
      if (avData.avatar) dispatch(setAvatar(avData.avatar));
    } catch (err) {}

    try {
      await dispatch(mergeCart({ userId })).unwrap();
    } catch (err) {
      console.error("Cart merge failed:", err);
    }
    
    try {
      await dispatch(mergeGuestWishlist()).unwrap();
    } catch (err) {
      console.error("Wishlist merge failed:", err);
    }

    if (!skipRedirect) {
      toast.success(isSignup ? "Account created successfully" : "Login Successful");
      
      // Small delay to let Redux state settle
      setTimeout(() => {
        // Navigate
        if (onSuccess) {
          onSuccess(target);
        } else {
          router.push(target);
        }

        // Hard fallback for checkout flow
        if (target === "/checkout/shipping") {
           setTimeout(() => {
             if (window.location.pathname !== "/checkout/shipping") {
                console.log("[LoginSuccess] SPA navigation slow/failed, using window.location");
                window.location.assign("/checkout/shipping");
             }
           }, 1200);
        }
      }, 100);
    }
  };

  // Persist the wheel reward on the customer's Shopify record so it is visible
  // in Admin and usable by marketing. Best-effort: never block the success UI.
  const persistPrize = async (regData, prize) => {
    if (!prize?.value) return;
    const user = regData?.user || regData?.customer || {};
    try {
      await saveSpinPrize({
        customerId: user.id || user.customerId || "",
        email: email || user.email || "",
        mobile,
        prize: prize.value,
      });
    } catch (err) {
      console.warn("[OtpSpinAuth] Failed to store spin prize metafield:", err.message);
    }
  };

  const handleSendOtp = async () => {
    if (mobile.length !== 10) {
      setMobileError("Please enter a valid 10-digit mobile number");
      return;
    }
    if (!/^[6-9]/.test(mobile)) {
      setMobileError("Please enter a valid Indian mobile number starting with 6, 7, 8 or 9");
      return;
    }
    setMobileError("");
    setLoading(true);
    try {
      await sendOtpApi(mobile);
      toast.success("OTP Sent");
      handleStepChange("otp");
      setTimer(30);
    } catch (err) {
      setMobileError(err.message || "Failed to send OTP");
    } finally {
      setLoading(false);
    }
  };

  // Existing customer: straight after the OTP, or after the add-email step.
  const finishLogin = async (data) => {
    // 🔍 Ornaverse: Check customer (ONLY during Scheme flow)
    let ornaUser = null;
    if (isSchemeFlow) {
      try {
        const ornaData = await fetchOrnaverseCustomer(mobile);
        ornaUser = ornaData?.Entities?.[0];
      } catch (error) {
        console.error("[Ornaverse] Fetch error:", error);
      }
    }
    trackSuccess(false);
    await loginSuccess(data, false, false, ornaUser);
  };

  const handleVerifyOtp = async (overrideOtp) => {
    if (loading) return;
    const otpValue = typeof overrideOtp === "string" ? overrideOtp : otp.join("");
    if (otpValue.length !== 4) return toast.error("Enter 4-digit OTP");
    setLoading(true);
    try {
      const sessionId = getSessionId();
      const data = await verifyOtpApi(mobile, otpValue, sessionId, { rewardSource: "spin_wheel" });
      if (data.status === "REGISTER_REQUIRED" || data.status === "REGISTER" || data.type === "register") {
        if (hideRegisterLink) {
          // Auto register with mobile number (Cart Flow)
          try {
            const regData = await registerCustomer({ mobile, sessionId, rewardSource: "spin_wheel" });
            if (regData.status === "REGISTER_SUCCESS" || regData.status === "SUCCESS" || regData.type === "success") {
              await loginSuccess(regData, true);
            } else {
              toast.error("Auto-registration failed. Please contact support.");
            }
          } catch (regErr) {
            toast.error(regErr.message || "Auto-registration failed");
          }
        } else if (pendingRegister) {
          setIsMobileVerified(true);
          // Verification success, now complete the pending registration
          
          // 🔍 Ornaverse: Create customer during registration (ONLY during Scheme flow)
          let ornaUser = null;
          if (isSchemeFlow) {
            try {
              const checkOrna = await fetchOrnaverseCustomer(mobile);
              ornaUser = checkOrna?.Entities?.[0];

              if (!ornaUser?.party_id) {
                const createOrna = await createOrnaverseCustomer({
                  first_name: firstName,
                  last_name: lastName,
                  phone: mobile,
                  email: email,
                });
                ornaUser = { party_id: createOrna?.EntityId };
              }
            } catch (error) {
              console.error("[Ornaverse] Registration link error:", error);
            }
          }

          const regData = await registerCustomer({
            firstName,
            lastName,
            email,
            mobile,
            sessionId,
            rewardSource: "spin_wheel",
            wonPrize: wonPrize?.value,
            prizeLabel: wonPrize?.label,
            ...experimentTags,
          });

          if (regData.status === "REGISTER_SUCCESS" || regData.status === "SUCCESS" || regData.type === "success") {
            trackSuccess(true, wonPrize?.value);
            // Switch to the coupon screen BEFORE logging in: the `login` dispatch
            // flips Redux to authenticated, and the auth pages / global modal tear
            // this component down the moment that happens.
            handleStepChange("success");
            setPendingRegister(false);
            // skipRedirect: hold the popup open on the coupon screen instead of
            // navigating away. "CONTINUE SHOPPING" there performs the redirect.
            await loginSuccess(regData, true, true, ornaUser);
            await persistPrize(regData, wonPrize);
          }
        } else if (!isPopup && dashboardSignup.scratch) {
          // Standalone /login page: a new customer signs up on /register, the
          // dashboard scratch card (in the popup AuthDialog swaps it in).
          rememberVerifiedSignup(mobile);
          router.push(`/register${window.location.search}`);
        } else {
          setIsMobileVerified(true);
          handleStepChange("register", { verified: true });
        }
      } else if (data.status === "PROFILE_REQUIRED") {
        setProfile(data);
        handleStepChange("email");
      } else if (data.status === "LOGIN" || data.type === "success") {
        await finishLogin(data);
      }
    } catch (err) {
      toast.error(err.message || "Invalid OTP");
    } finally {
      setLoading(false);
    }
  };

  const handleOtpChange = (index, value) => {
    // Handle paste or autofill of the entire 4-digit code
    if (value.length === 4 && /^\d+$/.test(value)) {
      const newOtp = value.split("");
      setOtp(newOtp);
      setTimeout(() => handleVerifyOtp(value), 50);
      return;
    }

    if (!/^\d*$/.test(value)) return;
    const newOtp = [...otp];
    newOtp[index] = value.slice(-1);
    setOtp(newOtp);

    if (value && index < 3) {
      otpRefs[index + 1].current.focus();
    }
    
    // Auto-verify if 4 digits are entered manually
    if (index === 3 && value) {
      const finalOtp = [...newOtp];
      finalOtp[3] = value.slice(-1);
      if (finalOtp.every(d => d !== "")) {
        setTimeout(() => {
           const otpVal = finalOtp.join("");
           if (otpVal.length === 4) {
             handleVerifyOtp(otpVal); 
           }
        }, 50);
      }
    }
  };

  const handleKeyDown = (index, e) => {
    if (e.key === "Backspace" && !otp[index] && index > 0) {
      otpRefs[index - 1].current.focus();
    }
  };

  const getWeightedPrize = () => {
    const totalChance = SPIN_PRIZES.reduce((sum, p) => sum + p.chance, 0);
    let random = Math.random() * totalChance;
    for (const prize of SPIN_PRIZES) {
      if (random < prize.chance) return prize;
      random -= prize.chance;
    }
    return SPIN_PRIZES[0];
  };

  const handleSpinAndRegister = async () => {
    if (!firstName || !email || !mobile) return toast.error("Please fill all fields");

    // Only check customer if mobile is not verified
    if (!isMobileVerified) {
      setLoading(true);
      try {
        const { exists } = await checkCustomerApi({ email, mobile });
        if (exists) {
          toast.info("You are already a customer! Please verify OTP to login.");
          await sendOtpApi(mobile);
          setPendingRegister(false);
          handleStepChange("otp");
          setTimer(30);
          setLoading(false);
          return;
        }
      } catch (err) {
        setLoading(false);
        return toast.error("Failed to verify customer status.");
      }
      setLoading(false);
    }

    if (mobile.length !== 10) {
      return toast.error("Please enter a valid 10-digit mobile number");
    }
    setIsSpinning(true);
    const prize = getWeightedPrize();
    setWonPrize(prize);

    const segment = WHEEL_SEGMENTS.find((s) => s.value === prize.value) || WHEEL_SEGMENTS[0];
    const extraSpins = 360 * 5;
    const targetRotation = -segment.centerAngle;
    const finalRotation = -(extraSpins + Math.abs(targetRotation));

    // Snappier speed on mobile (2.5s) with smooth iOS-friendly easing
    const spinDuration = typeof window !== "undefined" && window.innerWidth < 768 ? 2.5 : 3.0;

    await controls.start({
      rotate: finalRotation,
      z: 0,
      transition: { duration: spinDuration, ease: [0.2, 0.8, 0.2, 1] },
    });


    // After spin animation
    setTimeout(async () => {
      const sessionId = getSessionId();
      if (isMobileVerified) {
        try {
          setLoading(true);

          // 🔍 Ornaverse: Create customer during registration (ONLY during Scheme flow)
          let ornaUser = null;
          if (isSchemeFlow) {
            try {
              const checkOrna = await fetchOrnaverseCustomer(mobile);
              ornaUser = checkOrna?.Entities?.[0];

              if (!ornaUser?.party_id) {
                const createOrna = await createOrnaverseCustomer({
                  first_name: firstName,
                  last_name: lastName,
                  phone: mobile,
                  email: email,
                });
                ornaUser = { party_id: createOrna?.EntityId };
              }
            } catch (error) {
              console.error("[Ornaverse] Registration link error:", error);
            }
          }

          const regData = await registerCustomer({
            firstName,
            lastName,
            email,
            mobile,
            sessionId,
            rewardSource: "spin_wheel",
            wonPrize: prize?.value,
            prizeLabel: prize?.label,
            ...experimentTags,
          });
          if (regData.status === "REGISTER_SUCCESS" || regData.status === "SUCCESS" || regData.type === "success") {
            trackSuccess(true, prize?.value);
            // See note above: the coupon screen has to be in place before `login`
            // is dispatched, otherwise the parent unmounts us first.
            handleStepChange("success");
            setPendingRegister(false);
            // skipRedirect: hold the popup open on the coupon screen instead of
            // navigating away. "CONTINUE SHOPPING" there performs the redirect.
            await loginSuccess(regData, true, true, ornaUser);
            await persistPrize(regData, prize);
          }
        } catch (err) {
          toast.error(err.message || "Registration failed");
          setIsSpinning(false);
        } finally {
          setLoading(false);
        }
      } else {
        try {
          setLoading(true);
          await sendOtpApi(mobile);
          toast.success("OTP Sent for verification");
          setPendingRegister(true);
          handleStepChange("otp");
          setTimer(30);
        } catch (err) {
          toast.error(err.message || "Failed to send OTP");
          setIsSpinning(false);
        } finally {
          setLoading(false);
        }
      }
    }, 500);
  };

  const couponCode = COUPON_MAP[wonPrize?.value];

  const copyCoupon = async () => {
    if (!couponCode) return;
    try {
      await navigator.clipboard.writeText(couponCode);
    } catch (err) {
      // Clipboard API is unavailable on insecure origins / older browsers
      const el = document.createElement("textarea");
      el.value = couponCode;
      el.style.position = "fixed";
      el.style.opacity = "0";
      document.body.appendChild(el);
      el.select();
      document.execCommand("copy");
      document.body.removeChild(el);
    }
    setCouponCopied(true);
    toast.success("Coupon copied!");
    setTimeout(() => setCouponCopied(false), 2000);
  };

  // Wheel is desktop-only; mobile signup uses 100% Scratch Card (unless QA forced spin_wheel)
  // The desktop wheel only shows when the dashboard has the desktop scratch card off.
  const showWheel =
    ((!isMobile && !dashboardSignup.scratch) || experimentVariant === "spin_wheel") && (step === "register" || forceShowWheel);

  // Custom animation for mobile
  const isMobileView = isMobile;

  return (
    <div 
      className={`relative flex flex-col items-center w-full mx-auto overflow-hidden transition-all duration-300 bg-[#FFFEFC] 
      ${showWheel 
        ? "md:flex-row md:items-stretch md:w-[800px] md:max-w-[800px] md:min-h-[500px]" 
        : "md:flex-row md:items-stretch md:w-[800px] md:max-w-[800px] md:h-[500px]"}
      ${(isPopup || !showWheel) ? "md:shadow-[0_0_10px_rgba(0,0,0,0.3)] md:rounded-sm" : "md:rounded-sm"}
      max-md:shadow-none max-md:rounded-none max-md:max-w-full
      ${isMobileView && !isPopup ? "animate-[slideInBottom_0.35s_cubic-bezier(0.25,0.46,0.45,0.94)_forwards]" : ""}`}
      style={{
        animation: isMobileView && !isPopup ? "slideInBottom 0.35s cubic-bezier(0.25, 0.46, 0.45, 0.94) forwards" : "none"
      }}
    >
      <style>{`
        @keyframes slideInBottom {
          from { transform: translate3d(0, 110%, 0); }
          to   { transform: translate3d(0, 0, 0); }
        }
      `}</style>
      
      {showCloseButton && (
        /* 44x44 square hit area (Apple HIG minimum) around a 28px visual circle.
           The old 28px rounded button sat over the wheel wrapper, whose own tap
           handler focuses the name field, so a slightly-off tap on a phone opened
           the keyboard instead of closing. No backdrop-filter: iOS Safari
           hit-tests it unreliably over the composited wheel layers. */
        <button
          type="button"
          className="absolute top-3 right-3 z-30 w-11 h-11 p-0 bg-transparent text-black cursor-pointer border-none flex items-center justify-center"
          style={{ touchAction: "manipulation", WebkitTapHighlightColor: "transparent" }}
          onClick={() => {
            // Dismissing the coupon screen still leaves the user logged in, so
            // refresh to pick up server-rendered logged-in state.
            if (step === "success") router.refresh();
            (onClose || onSuccess)?.();
          }}
          aria-label="Close"
        >
          <span className="pointer-events-none flex items-center justify-center w-7 h-7 rounded-full bg-white/70">
            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
          </span>
        </button>
      )}

      {/* Background/Side Image Container */}
      {showWheel ? (
        <div 
          className={`flex flex-col items-center justify-center relative w-full h-[220px] md:h-auto overflow-hidden bg-center bg-cover bg-no-repeat md:w-[50%] md:self-stretch`}
          style={{ 
            backgroundImage: 'url("https://cdn.shopify.com/s/files/1/0739/8516/3482/files/BG_1_1.png?v=1770198650")',
            WebkitTransform: "translateZ(0)",
            transform: "translateZ(0)",
            WebkitMaskImage: "-webkit-radial-gradient(white, black)",
          }}
        >
          <div 
            className={`relative w-[90%] h-[290px] md:w-[350px] md:h-[350px] max-md:absolute max-md:top-[-75px] max-md:left-1/2 max-md:-translate-x-1/2 ${(step === "login" || step === "otp" || step === "register") ? "cursor-pointer" : ""}`}
            style={{
              WebkitBackfaceVisibility: "hidden",
              backfaceVisibility: "hidden",
              WebkitPerspective: 1000,
              perspective: 1000,
            }}
            onClick={() => {
              if (step === "login") mobileRef.current?.focus();
              else if (step === "otp") otpRefs[0]?.current?.focus();
              else if (step === "register") firstNameRef.current?.focus();
            }}
          >
            <motion.img
              src="https://cdn.shopify.com/s/files/1/0739/8516/3482/files/Below_Banner_Trust_Icon_Strip_1_1.png?v=1770784760"
              alt="Spin the Wheel"
              className="w-full h-full object-contain absolute inset-0 m-auto z-[1]"
              style={{
                transformOrigin: "50% 50%",
                WebkitTransformOrigin: "50% 50%",
                willChange: "transform",
                WebkitBackfaceVisibility: "hidden",
                backfaceVisibility: "hidden",
                WebkitTransform: "translate3d(0, 0, 0)",
                transform: "translate3d(0, 0, 0)",
              }}
              animate={controls}
              initial={{ rotate: 0, z: 0 }}
            />
            <img
              src="https://cdn.shopify.com/s/files/1/0739/8516/3482/files/Spin_The_Wheel_Spinner_1.png?v=1769229971"
              alt="Spin CTA"
              className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-10 pointer-events-none h-auto w-[115%] max-w-none"
              style={{
                WebkitBackfaceVisibility: "hidden",
                backfaceVisibility: "hidden",
              }}
            />
          </div>
        </div>
      ) : (
        (step === "login" || step === "otp" || step === "email" || step === "success") && (
          <div 
            className={`w-full h-[175px] md:h-auto bg-center bg-cover bg-no-repeat md:w-[50%] md:self-stretch`}
            style={{ 
              backgroundImage: isMobileView 
                ? 'url("https://luciraonline.myshopify.com/cdn/shop/files/Jan-Popup-Mobile_jpg.jpg?v=1770010490")' 
                : 'url("https://luciraonline.myshopify.com/cdn/shop/files/Jan-Popup-Desktop-New_2.jpg?v=1769844544")' 
            }}
          />
        )
      )}

      <div className={`flex flex-col w-full p-5 md:p-8 md:justify-center md:w-[50%] md:self-stretch`}>
        {step !== "register" && (
          <div className="text-center mb-4">
            <img
              src="https://cdn.shopify.com/s/files/1/0739/8516/3482/files/logo.svg"
              width="120"
              height="49"
              alt="lucira jewelry logo"
              className="mx-auto max-w-[100px]"
            />
          </div>
        )}

        {step === "login" && (
          <>
            <p className="mb-[14px] text-center text-[14px] leading-tight font-normal text-[#030000] mx-auto mt-[14px] cursor-pointer whitespace-nowrap" onClick={() => mobileRef.current?.focus()}>{overrideHeading || "Login to access your rewards & exclusive benefits"}</p>
            <div className={`flex items-center h-[45px] px-4 rounded-sm bg-white transition-colors ${mobileError ? "border border-red-500" : "border border-[#e2e2e2]"}`}>
              <span className="text-sm md:text-base font-normal mr-2.5 pr-3 border-r border-[#d0d0d0]">+91</span>
              <input
                ref={mobileRef}
                type="tel"
                placeholder="Enter Phone Number"
                maxLength="10"
                className="w-full h-full text-sm md:text-base border-none outline-none font-normal bg-transparent tracking-[0.3px]"
                value={mobile}
                onChange={(e) => {
                  setMobile(cleanPhoneInput(e.target.value));
                  if (mobileError) setMobileError("");
                }}
              />
            </div>
            <div className="my-3 max-w-full hidden">
              <label className="flex items-start gap-2 text-xs leading-tight cursor-pointer text-[#000]">
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                  className="mt-0.5 accent-[#5a413f]"
                />
                <span>
                  I accept that I have read & understood Privacy Policy and T&Cs.
                </span>
              </label>
            </div>
            {mobileError && (
              <p className="text-[12px] font-medium text-red-500 text-left font-figtree mt-2 mb-1 animate-in fade-in duration-150">
                {mobileError}
              </p>
            )}
            <button 
              className="text-white h-[45px] w-full font-normal text-sm md:text-base cursor-pointer transition-opacity uppercase tracking-[0.3px] border-none mt-2 bg-[#5a413f] rounded-lg disabled:opacity-50" 
              onClick={handleSendOtp} 
              disabled={loading}
            >
              {loading ? "SENDING..." : (overrideButtonText || "REQUEST OTP")}
            </button>
            <div className="flex items-center justify-center gap-2 text-sm md:text-base text-black mt-3">
              <svg width="20" height="20" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg" className="shrink-0">
                <path d="M16.6668 10.8333C16.6668 15 13.7502 17.0833 10.2835 18.2916C10.102 18.3531 9.90478 18.3502 9.72516 18.2833C6.25016 17.0833 3.3335 15 3.3335 10.8333V4.99997C3.3335 4.77895 3.42129 4.56699 3.57757 4.41071C3.73385 4.25443 3.94582 4.16663 4.16683 4.16663C5.8335 4.16663 7.91683 3.16663 9.36683 1.89997C9.54337 1.74913 9.76796 1.66626 10.0002 1.66626C10.2324 1.66626 10.4569 1.74913 10.6335 1.89997C12.0918 3.17497 14.1668 4.16663 15.8335 4.16663C16.0545 4.16663 16.2665 4.25443 16.4228 4.41071C16.579 4.56699 16.6668 4.77895 16.6668 4.99997V10.8333Z" stroke="#008000" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"></path>
                <path d="M7.5 9.99992L9.16667 11.6666L12.5 8.33325" stroke="#008000" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"></path>
              </svg>
              <span>100% Secured & Spam Free</span>
            </div>
            {!hideRegisterLink && (
              <p className="text-center text-sm md:text-base mt-2.5 text-[#5B5B5B]">
                New user? <span className="cursor-pointer font-bold underline text-[#5a413f]" onClick={() => (!isPopup && dashboardSignup.scratch ? router.push(`/register${window.location.search}`) : handleStepChange("register"))}>Register</span>
              </p>
            )}
          </>
        )}

        {step === "otp" && (
          <>
            <p className="mb-2 text-center text-lg md:text-xl leading-tight font-medium text-black uppercase mx-auto mt-0">VERIFY OTP</p>
            <div className="flex items-center justify-center gap-1.5 mb-5">
              <p className="text-sm md:text-base font-medium text-[#5B5B5B] text-center tracking-wider leading-relaxed capitalize max-w-[100%] m-0">{`Sent To +91 ${mobile}`}</p>
              <button
                onClick={() => {
                  setOtp(["", "", "", ""]);
                  if (pendingRegister) {
                    handleStepChange("register");
                    setTimeout(() => firstNameRef.current?.focus(), 50);
                  } else {
                    handleStepChange("login");
                    setTimeout(() => mobileRef.current?.focus(), 50);
                  }
                }}
                className="text-[#5a413f] hover:text-[#3d2c2a] transition-colors bg-transparent border-none cursor-pointer flex items-center p-1"
                title="Edit phone number"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"></path>
                </svg>
              </button>
            </div>
            <div className="flex justify-center gap-2 mt-2 mb-2">
              {otp.map((digit, i) => (
                <input
                  key={i}
                  ref={otpRefs[i]}
                  autoFocus={i === 0}
                  type="tel"
                  inputMode="numeric"
                  autoComplete="off"
                  maxLength="1"
                  className="w-[20%] h-[50px] text-center text-base md:text-lg border rounded-md border-[#ddd] focus:border-black outline-none font-extrabold"
                  value={digit}
                  onChange={(e) => handleOtpChange(i, e.target.value)}
                  onKeyDown={(e) => handleKeyDown(i, e)}
                />
              ))}
            </div>
            <button 
              className="text-white h-[45px] w-full font-normal text-sm md:text-base cursor-pointer transition-opacity uppercase tracking-[0.3px] border-none mt-3 bg-[#5a413f] rounded-lg disabled:opacity-50" 
              onClick={() => handleVerifyOtp()} 
              disabled={loading}
            >
              {loading ? "VERIFYING..." : pendingRegister ? "VERIFY OTP & CLAIM" : "VERIFY OTP"}
            </button>
            <p className="text-center mt-2.5 text-sm md:text-base text-[#5B5B5B]">
              {timer > 0 ? (
                `Resend OTP in 00:${timer < 10 ? `0${timer}` : timer}`
              ) : (
                <span className="cursor-pointer underline font-bold text-[#b77766]" onClick={handleSendOtp}>
                  Resend OTP
                </span>
              )}
            </p>
          </>
        )}

        {step === "email" && (
          <AddEmailStep
            profile={profile}
            mobile={mobile}
            rewardSource="spin_wheel"
            onDone={finishLogin}
            titleClassName="text-center text-lg md:text-xl leading-tight font-medium text-black"
            textClassName="mt-1.5 mb-4 text-center text-sm md:text-base leading-snug text-[#5B5B5B]"
            inputClassName="w-full h-[45px] px-4 text-sm md:text-base border border-[#e2e2e2] rounded-sm outline-none focus:border-black bg-white placeholder-[#666]"
            buttonClassName="mt-3 text-white h-[45px] w-full font-normal text-sm md:text-base cursor-pointer transition-opacity uppercase tracking-[0.3px] border-none bg-[#5a413f] rounded-lg disabled:opacity-50"
          />
        )}

        {step === "register" && (
          <div className="overflow-hidden">
            <p className="mb-2 text-center text-lg md:text-xl leading-tight font-medium text-black uppercase mx-auto mt-0 cursor-pointer" onClick={() => firstNameRef.current?.focus()}>
              {showWheel || !dashboardSignup.copy ? "REGISTER & UNLOCK YOUR REWARDS" : dashboardSignup.copy.detailsTitle}
            </p>
            <p className="text-sm md:text-base font-medium text-[#5B5B5B] text-center mb-[18px] tracking-wider leading-relaxed max-w-[100%] mx-auto cursor-pointer" onClick={() => firstNameRef.current?.focus()}>
              {showWheel ? "Get ₹500 Assured + Spin the Wheel for More!" : dashboardSignup.copy?.detailsSubtitle || "Create your account to unlock your rewards"}
            </p>
            <div className="space-y-4">
              <div className="flex flex-col mb-[8px]">
                <input
                  ref={firstNameRef}
                  type="text"
                  placeholder="Full Name *"
                  className="w-full h-[45px] px-4 text-sm md:text-base border border-[#e2e2e2] rounded-sm outline-none bg-white placeholder-[#666]"
                  value={fullName}
                  onChange={(e) => {
                    const value = e.target.value;
                    setFullName(value);
                    const { firstName: fn, lastName: ln } = splitFullName(value);
                    setFirstName(fn);
                    setLastName(ln);
                  }}
                />
              </div>
              <div className="flex flex-col mb-[8px]">
                <input
                  type="email"
                  placeholder="Email Address *"
                  className="w-full h-[45px] px-4 text-sm md:text-base border border-[#e2e2e2] rounded-sm outline-none bg-white placeholder-[#666]"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>

              <div className="flex flex-col mb-[14px]">
                <div className="flex items-center border border-[#e2e2e2] h-[45px] px-4 rounded-sm bg-white">
                  <span className="text-sm md:text-base font-normal mr-2.5 pr-3 border-r border-[#d0d0d0]">+91</span>
                  <input
                    type="tel"
                    placeholder="Phone Number *"
                    maxLength="10"
                    className="w-full h-full text-sm md:text-base border-none outline-none font-normal bg-transparent tracking-[0.3px] disabled:opacity-50 placeholder-[#666]"
                    value={mobile}
                    onChange={(e) => setMobile(cleanPhoneInput(e.target.value))}
                    disabled={isMobileVerified && mobile.length === 10}
                  />
                </div>
              </div>

              <div className="my-3 max-w-full">
                <label className="flex items-start gap-2 text-xs leading-tight cursor-pointer text-[#000]">
                  <input
                    type="checkbox"
                    checked={consent}
                    onChange={(e) => setConsent(e.target.checked)}
                    className="mt-0.5 accent-[#5a413f]"
                  />
                  <span>
                    I accept that I have read & understood Privacy Policy and T&Cs.
                  </span>
                </label>
              </div>

              <button
                className="text-white h-[45px] w-full font-normal text-sm md:text-base cursor-pointer transition-opacity uppercase tracking-[0.3px] border-none mt-0 mb-[4px] bg-[#5a413f] rounded-lg disabled:opacity-50"
                onClick={handleSpinAndRegister}
                disabled={isSpinning || loading}
              >
                {isSpinning
                  ? showWheel ? "SPINNING..." : "CREATING ACCOUNT..."
                  : showWheel ? "SPIN & CREATE ACCOUNT" : (dashboardSignup.copy?.createAccountCta || "Create Account").toUpperCase()}
              </button>
              <div className="flex items-center justify-center gap-2 text-[12px] text-black mt-[8px]">
                <svg width="20" height="20" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg" className="shrink-0">
                  <path d="M16.6668 10.8333C16.6668 15 13.7502 17.0833 10.2835 18.2916C10.102 18.3531 9.90478 18.3502 9.72516 18.2833C6.25016 17.0833 3.3335 15 3.3335 10.8333V4.99997C3.3335 4.77895 3.42129 4.56699 3.57757 4.41071C3.73385 4.25443 3.94582 4.16663 4.16683 4.16663C5.8335 4.16663 7.91683 3.16663 9.36683 1.89997C9.54337 1.74913 9.76796 1.66626 10.0002 1.66626C10.2324 1.66626 10.4569 1.74913 10.6335 1.89997C12.0918 3.17497 14.1668 4.16663 15.8335 4.16663C16.0545 4.16663 16.2665 4.25443 16.4228 4.41071C16.579 4.56699 16.6668 4.77895 16.6668 4.99997V10.8333Z" stroke="#008000" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"></path>
                  <path d="M7.5 9.99992L9.16667 11.6666L12.5 8.33325" stroke="#008000" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"></path>
                </svg>
                <span>100% Secured & Spam Free</span>
              </div>
            </div>
          </div>
        )}

        {step === "success" && (
          <div className="text-center">
            <div className="mx-auto mb-3 w-14 h-14 rounded-full bg-green-50 border border-green-200 flex items-center justify-center">
              <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="#16a34a" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M20 6 9 17l-5-5" />
              </svg>
            </div>
            <p className="mb-2 text-center text-lg md:text-xl leading-tight font-medium text-black uppercase mx-auto mt-0 max-w-[245px]">Your Account has been created Successfully</p>
            {wonPrize?.label && (
              <p className="text-sm md:text-base font-semibold text-[#5a413f] text-center mt-2">
                🎉 You won {wonPrize.label}
              </p>
            )}
            {couponCode && (
              <>
                <p className="text-xs font-medium text-[#5B5B5B] text-center mb-3 tracking-wider leading-relaxed capitalize max-w-[280px] mx-auto mt-3">
                  Your reward is ready, Apply this on checkout
                </p>
                <div className="flex items-center justify-between gap-2 mx-auto my-3 p-2 pl-5 rounded-lg border border-dashed border-green-600 bg-green-50 max-w-[205px] font-semibold text-black">
                  <span className="text-sm md:text-base tracking-wider">{couponCode}</span>
                  <button
                    className="border-none bg-transparent cursor-pointer p-1 flex items-center text-[#16a34a]"
                    onClick={copyCoupon}
                    aria-label={couponCopied ? "Coupon code copied" : "Copy coupon code"}
                    title={couponCopied ? "Copied!" : "Copy code"}
                  >
                    {couponCopied ? (
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M20 6 9 17l-5-5" />
                      </svg>
                    ) : (
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#5a413f" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                        <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                      </svg>
                    )}
                  </button>
                </div>
                {couponCopied && (
                  <p className="text-xs font-medium text-green-600 -mt-1 mb-1">Code copied to clipboard</p>
                )}
                <p className="text-xs font-medium text-[#5B5B5B] text-center mt-1">Coupon Valid for Next 7 Days</p>
              </>
            )}
            <p className="text-[10px] text-zinc-500 font-medium text-center mt-3 mb-0">*T&C Applicable</p>
            <button 
              className="text-white h-[45px] w-full font-normal text-sm md:text-base cursor-pointer transition-opacity uppercase tracking-[0.3px] border-none mt-4 bg-[#5a413f] rounded-lg" 
              onClick={() => {
                const target = redirectTargetRef.current || localStorage.getItem("auth_redirect_path") || pathname || "/";
                localStorage.removeItem("auth_redirect_path");
                if (onSuccess) onSuccess(target);
                else router.push(target);
                router.refresh();
              }}
            >
              CONTINUE SHOPPING
            </button>
          </div>
        )}

        {step === "register" && (
          <p className="text-center text-sm md:text-base mt-2.5 text-[#5B5B5B] mb-1">
            Already have an account?{" "}
            <span
              className="cursor-pointer font-bold underline text-[#5a413f]"
              onClick={() => handleStepChange("login")}
            >
              Login
            </span>
          </p>
        )}

      </div>
    </div>
  );
}
