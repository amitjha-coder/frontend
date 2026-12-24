"use client";

import React, { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useDispatch } from "react-redux";
import { toast } from "react-toastify";
import { Edit2, Loader2, CheckCircle2, X } from "lucide-react";
import {
  sendOtpApi,
  verifyOtpApi,
  registerCustomer,
  apiFetch
} from "@/lib/api";
import { login, setAvatar } from "@/redux/features/user/userSlice";
import { mergeGuestWishlist } from "@/redux/features/wishlist/wishlistSlice";
import { mergeCart, getSessionId } from "@/redux/features/cart/cartSlice";
import { pushLogin, pushSignup } from "@/lib/gtm";
import { toE164, cleanPhoneInput } from "@/lib/phone";
import { Button } from "@/components/ui/button";
import { AddEmailStep } from "@/components/auth/AddEmailStep";

const NITRO_ORG_ID = process.env.NEXT_PUBLIC_NITRO_ORG_ID;

// Single "Full Name" field is split into firstName/lastName
function splitFullName(value) {
  const parts = String(value ?? "").trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return { firstName: parts[0] || "", lastName: "" };
  const lastName = parts.pop();
  return { firstName: parts.join(" "), lastName };
}

function nitroEnrich({ email, phone, name, isConsented }) {
  if (typeof window === "undefined" || typeof window.nitro?.identify !== "function") return;
  if (!phone) return;
  try {
    window.nitro.identify(
      email || "",
      phone,
      name || "",
      { source: "checkout", org_token: NITRO_ORG_ID, is_consented: !!isConsented },
      function () {
        try {
          if (isConsented) window.nitro.pushEvent("is_consented", { phone });
          window.nitro.pushEvent("otp_verified", { phone });
        } catch (_) { }
      }
    );
  } catch (_) { }
}

export function CheckoutAuthForm({ 
  onSuccess, 
  initialMobile = "", 
  initialStep = "login",
  title = "Checkout Securely",
  subtitle = "Login / Signup to proceed checkout",
  buttonText = "CONTINUE",
  onClose,
  // Add-to-cart login gate: keep the account's saved cart and just merge into it,
  // instead of clearing it like the checkout login does.
  keepSavedCart = false,
  // Reward attribution for the OTP/register API calls (e.g. "atc_login",
  // "cart_login", "shipping_login"); falls back to a path-based guess.
  rewardSource = null,
  // "atc": add-to-cart gate design (product thumbnail next to the heading,
  // filled phone field, centred terms, title-case buttons, compact OTP and
  // register steps). Checkout and cart logins leave it unset.
  variant,
  productImage = null,
}) {
  const isAtc = variant === "atc";
  const router = useRouter();
  const dispatch = useDispatch();

  const [step, setStep] = useState(initialStep); // login, otp, email, register
  const [profile, setProfile] = useState(null); // PROFILE_REQUIRED answer, for the email step
  const [mobile, setMobile] = useState(initialMobile);
  const [mobileError, setMobileError] = useState("");
  const [otpError, setOtpError] = useState("");

  const [otp, setOtp] = useState(["", "", "", ""]);
  const [fullName, setFullName] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [timer, setTimer] = useState(0);
  const [isKeyboardOpen, setIsKeyboardOpen] = useState(false);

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

  // Detect iOS Safari keyboard open for bottom padding
  useEffect(() => {
    if (typeof window === "undefined" || !window.visualViewport) return;
    const handleResize = () => {
      // If visual viewport is significantly smaller than innerHeight, keyboard is likely open
      setIsKeyboardOpen(window.visualViewport.height < window.innerHeight - 100);
    };
    window.visualViewport.addEventListener('resize', handleResize);
    window.visualViewport.addEventListener('scroll', handleResize);
    return () => {
      window.visualViewport.removeEventListener('resize', handleResize);
      window.visualViewport.removeEventListener('scroll', handleResize);
    };
  }, []);

  // Focus management
  useEffect(() => {
    if (step === "otp") {
      const timerId = setTimeout(() => {
        otpRefs[0]?.current?.focus();
      }, 100);
      return () => clearTimeout(timerId);
    } else if (step === "login") {
      const timerId = setTimeout(() => {
        mobileRef.current?.focus();
      }, 100);
      return () => clearTimeout(timerId);
    } else if (step === "register") {
      const timerId = setTimeout(() => {
        firstNameRef.current?.focus();
      }, 100);
      return () => clearTimeout(timerId);
    }
  }, [step]);

  const loginSuccess = async (data, isSignup = false) => {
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
          name: user?.first_name
            ? `${user.first_name} ${user.last_name || ""}`.trim()
            : (canonicalPhone || mobile || ""),
        },
        accessToken: data.accessToken,
      })
    );

    nitroEnrich({
      email: email || user?.email || "",
      phone: canonicalPhone || mobile,
      name: [user?.first_name || firstName, user?.last_name || lastName].filter(Boolean).join(" ").trim(),
      isConsented: true,
    });

    try {
      const avData = await apiFetch("/api/customer/profile/avatar");
      if (avData.avatar) dispatch(setAvatar(avData.avatar));
    } catch (err) { }

    if (!keepSavedCart) {
      try {
        const { store } = await import("@/redux/store");
        const guestItems = store.getState().cart?.items || [];
        const guestVariantIds = guestItems.map(i => i.variantId);
        
        // Pass the new access token explicitly to avoid localStorage race conditions
        const authHeader = { Authorization: `Bearer ${data.accessToken}` };
        const backendCart = await apiFetch(`/api/cart/get?userId=${userId}`, { headers: authHeader });
        const itemsToRemove = backendCart?.items || [];
        const sessionId = getSessionId();
        
        if (itemsToRemove.length > 0) {
          await Promise.all(itemsToRemove.map(item => 
            apiFetch("/api/cart/remove", {
              method: "POST",
              headers: authHeader,
              body: JSON.stringify({ userId, sessionId, variantId: item.variantId })
            }).catch((err) => console.error("Backend remove failed:", err))
          ));
        }
      } catch (err) {
        console.warn("Could not clear old cart items:", err);
      }
    }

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

    if (onSuccess) onSuccess();
  };

  const handleSendOtp = async () => {
    if (mobile.length !== 10) {
      setMobileError("Please enter a valid 10-digit mobile number");
      return;
    }
    if (!/^[6-9]/.test(mobile)) {
      setMobileError("Please enter a valid Indian mobile number");
      return;
    }

    setMobileError("");
    setLoading(true);
    try {
      await sendOtpApi(mobile);
      toast.success("OTP Sent");
      setStep("otp");
      setTimer(118); // 01:58 as in figma (approx 120s)
    } catch (err) {
      setMobileError(err.message || "Failed to send OTP");
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (overrideOtp) => {
    if (loading) return;
    const otpValue = typeof overrideOtp === "string" ? overrideOtp : otp.join("");
    if (otpValue.length !== 4) {
      setOtpError("Enter 4-digit OTP");
      return;
    }

    setOtpError("");
    setLoading(true);
    try {
      const activeSource = rewardSource || (typeof window !== "undefined" && window.location.pathname.includes("/checkout") ? "shipping_login" : typeof window !== "undefined" && window.location.pathname.includes("/cart") ? "cart_login" : "atc_login");
      const sid = getSessionId();
      const data = await verifyOtpApi(mobile, otpValue, sid, { rewardSource: activeSource });

      if (data.status === "REGISTER_REQUIRED" || data.status === "REGISTER" || data.type === "register") {
        setStep("register");
      } else if (data.status === "PROFILE_REQUIRED") {
        setProfile({ ...data, rewardSource: activeSource });
        setStep("email");
      } else if (data.status === "LOGIN" || data.type === "success") {
        await loginSuccess(data, false);
      }
    } catch (err) {
      setOtpError(err.message || "Invalid OTP");
    } finally {
      setLoading(false);
    }
  };

  const handleOtpChange = (index, value) => {
    if (otpError) setOtpError("");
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

    if (index === 3 && value) {
      const finalOtp = [...newOtp];
      finalOtp[3] = value.slice(-1);
      if (finalOtp.every(d => d !== "")) {
        setTimeout(() => handleVerifyOtp(finalOtp.join("")), 50);
      }
    }
  };

  const handleKeyDown = (index, e) => {
    if (e.key === "Backspace" && !otp[index] && index > 0) {
      otpRefs[index - 1].current.focus();
    }
  };

  const handleRegister = async () => {
    if (!firstName || !email || !mobile) return toast.error("Please fill all fields");
    setLoading(true);
    try {
      const activeSource = rewardSource || (typeof window !== "undefined" && window.location.pathname.includes("/checkout") ? "shipping_login" : typeof window !== "undefined" && window.location.pathname.includes("/cart") ? "cart_login" : "atc_login");
      const sid = getSessionId();
      const regData = await registerCustomer({
        firstName,
        lastName,
        email,
        mobile,
        sessionId: sid,
        rewardSource: activeSource,
      });
      if (regData.status === "REGISTER_SUCCESS" || regData.status === "SUCCESS" || regData.type === "success") {
        await loginSuccess(regData, true);
      }
    } catch (err) {
      toast.error(err.message || "Registration failed");
    } finally {
      setLoading(false);
    }
  };

  // Format timer for display (e.g. 01:58)
  const formatTimer = () => {
    const mins = Math.floor(timer / 60);
    const secs = timer % 60;
    return `${mins < 10 ? '0' : ''}${mins}:${secs < 10 ? '0' : ''}${secs}`;
  };

  return (
    <div className={`relative w-full flex flex-col bg-white h-auto transition-all duration-300 ${isAtc ? "pt-0 md:p-[18px]" : "pt-0 md:pt-8 md:p-8"} ${isKeyboardOpen ? 'pb-[80px] md:pb-0' : 'pb-0'}`}>
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          className={`absolute z-20 p-1.5 rounded-full transition-colors cursor-pointer border-none bg-transparent ${
            isAtc
              ? "top-2 right-2 md:top-[14px] md:right-[14px] text-zinc-900 hover:bg-zinc-100"
              : "top-2 right-2 md:top-4 md:right-4 text-zinc-400 hover:text-black hover:bg-zinc-100"
          }`}
          aria-label="Close"
        >
          <X className={isAtc ? "w-4 h-4 md:w-3.5 md:h-3.5" : "w-4 h-4 md:w-5 md:h-5"} strokeWidth={isAtc ? 2.25 : 2} />
        </button>
      )}

      {step === "login" && isAtc && (
        <div className="flex flex-col font-figtree">
          <div className={`flex items-start gap-3 ${onClose ? "pr-7" : ""}`}>
            {productImage && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={productImage}
                alt=""
                width={56}
                height={56}
                className="w-14 h-14 md:w-12 md:h-12 shrink-0 rounded-lg md:rounded-md object-contain bg-[#F7F7F7] md:bg-white"
              />
            )}
            <div className="min-w-0">
              {title && (
                <h2 className="text-[16px] md:text-[15px] font-semibold text-zinc-900 leading-[1.3]">
                  {title}
                </h2>
              )}
              {subtitle ? (
                <p className="text-[12px] md:text-[11px] text-zinc-500 mt-1 md:mt-0.5 leading-[1.45]">
                  {subtitle}
                </p>
              ) : null}
            </div>
          </div>

          <div
            className={`mt-4 md:mt-3 flex items-center rounded-md md:rounded-[4px] h-[46px] md:h-[36px] px-3.5 md:px-2.5 bg-[#F7F7F7] transition-colors ${
              mobileError ? "border border-red-500" : "border border-zinc-200"
            }`}
          >
            <span className="text-[14px] md:text-[12px] font-medium text-zinc-900 mr-2.5 pr-2.5 md:mr-2 md:pr-2 border-r border-zinc-400 leading-none">+91</span>
            <input
              ref={mobileRef}
              type="tel"
              inputMode="numeric"
              autoComplete="tel-national"
              placeholder="Enter Mobile Number"
              aria-label="Mobile number"
              maxLength="10"
              className="w-full h-full text-[14px] md:text-[12px] font-medium text-zinc-900 border-none outline-none bg-transparent placeholder:font-normal placeholder:text-zinc-400"
              value={mobile}
              onChange={(e) => {
                setMobile(cleanPhoneInput(e.target.value));
                if (mobileError) setMobileError("");
              }}
              onKeyDown={(e) => e.key === "Enter" && handleSendOtp()}
            />
          </div>

          {mobileError && (
            <p className="text-[12px] font-medium text-red-500 mt-1.5 animate-in fade-in duration-150">
              {mobileError}
            </p>
          )}

          <p className="mt-3 md:mt-2.5 text-[10.5px] md:text-[9.5px] text-zinc-600 text-center leading-[1.5]">
            By proceeding you accept Lucira&apos;s <Link href="/pages/exclusive-promotions-page" target="_blank" rel="noopener noreferrer" className="font-semibold text-zinc-900 underline underline-offset-2">Terms & Conditions</Link> & <Link href="/pages/privacy-policy" target="_blank" rel="noopener noreferrer" className="font-semibold text-zinc-900 underline underline-offset-2">Privacy Policy</Link>
          </p>

          <Button
            onClick={handleSendOtp}
            disabled={loading}
            className={
              buttonText === "CONTINUE"
                ? "mt-3 md:mt-2.5 w-full h-[44px] bg-[#523A36] hover:bg-[#422D2A] text-white font-figtree font-semibold uppercase tracking-wider text-[12.5px] sm:text-[13px] rounded-[6px] transition-colors cursor-pointer flex items-center justify-center gap-2 shadow-xs"
                : "mt-3 md:mt-2.5 w-full bg-[#5A413F] hover:bg-[#4A312F] text-white h-[46px] md:h-[36px] rounded-md md:rounded-[4px] normal-case font-semibold md:font-medium text-[15px] md:text-[13px] tracking-normal leading-none"
            }
          >
            {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : (buttonText || "Save My Selection")}
          </Button>
        </div>
      )}

      {step === "login" && !isAtc && (
        <div className="flex flex-col space-y-4">
          <div>
            {title && (
              <h2 
                className="text-[16px] md:text-[22px] lg:text-[1.4rem] font-semibold md:font-bold lg:font-semibold text-zinc-900 leading-[140%] md:leading-none max-md:font-figtree"
                style={{
                  fontSize: "1.2rem",
                  marginBottom: "6px",
                }}
              >
                {title}
              </h2>
            )}
            {subtitle ? (
              <p className="text-[12px] md:text-[13px] lg:text-[1rem] text-zinc-500 mt-1 md:mt-2 lg:mt-0 font-normal md:font-medium leading-[140%] md:leading-normal max-md:font-figtree">
                {subtitle}
              </p>
            ) : null}
          </div>

          <div
            className={`flex items-center rounded-[4px] h-[50px] px-4 transition-colors ${
              mobileError ? "border border-red-500" : "border border-zinc-200"
            }`}
          >
            <span className="text-[15px] font-medium mr-3 pr-3 border-r border-zinc-400 md:border-zinc-200 text-zinc-700">+91</span>
            <input
              ref={mobileRef}
              type="tel"
              placeholder="Enter Mobile Number *"
              maxLength="10"
              className="w-full h-full text-[14px] md:text-[15px] lg:text-[1rem] font-medium border-none outline-none bg-transparent placeholder:font-normal placeholder:text-zinc-400 max-md:font-figtree max-md:leading-[140%] max-md:text-zinc-700 md:text-zinc-900"
              value={mobile}
              onChange={(e) => {
                setMobile(cleanPhoneInput(e.target.value));
                if (mobileError) setMobileError("");
              }}
              onKeyDown={(e) => e.key === "Enter" && handleSendOtp()}
            />
          </div>

          <p className="text-[10px] md:text-[11px] lg:text-[0.8rem] font-light md:font-medium max-md:font-figtree text-left leading-[1.6] mb-[12px] text-black max-[380px]:max-w-[285px]">
            By proceeding you accept Lucira&apos;s <Link href="/pages/exclusive-promotions-page" target="_blank" rel="noopener noreferrer" className="font-medium md:font-bold underline cursor-pointer text-zinc-700">Terms & Conditions</Link> & <Link href="/pages/privacy-policy" target="_blank" rel="noopener noreferrer" className="font-medium md:font-bold underline cursor-pointer text-zinc-700">Privacy Policy</Link>
          </p>

          {mobileError && (
            <p className="text-[12px] font-medium text-red-500 text-left font-figtree -mt-1 mb-1 animate-in fade-in duration-150">
              {mobileError}
            </p>
          )}

          <Button
            onClick={handleSendOtp}
            disabled={loading}
            className={
              buttonText === "CONTINUE"
                ? "w-full h-[44px] bg-[#523A36] hover:bg-[#422D2A] text-white font-figtree font-semibold uppercase tracking-wider text-[12.5px] sm:text-[13px] rounded-[6px] transition-colors cursor-pointer flex items-center justify-center gap-2 shadow-xs mt-2"
                : "w-full bg-[#5A413F] hover:bg-[#4A312F] text-white h-[45px] rounded-[4px] uppercase font-semibold md:font-bold tracking-wide mt-2 leading-none max-md:font-figtree lg:text-[1rem]"
            }
          >
            {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : (buttonText || "CONTINUE")}
          </Button>
        </div>
      )}

      {step === "otp" && (
        <div className={`flex flex-col ${isAtc ? "space-y-3 font-figtree" : "space-y-4"}`}>
          <div className={`flex items-center gap-2 ${isAtc ? (onClose ? "pr-7" : "") : "lg:mb-2"}`}>
            <h2 className={isAtc ? "text-[17px] md:text-[15px] font-semibold text-zinc-900 leading-none" : "text-[18px] md:text-[20px] lg:text-[1.4rem] font-bold lg:font-semibold text-zinc-900 leading-none"}>+91 {mobile}</h2>
            <button onClick={() => setStep("login")} className="text-zinc-600 hover:text-black">
              <Edit2 className="w-[14px] h-[14px]" />
            </button>
          </div>
          <p className={isAtc ? "text-[12px] md:text-[11px] text-zinc-500 leading-none" : "text-[13px] lg:text-[1rem] lg:mt-0 text-zinc-500 font-medium leading-none"}>Enter OTP sent to given Number</p>

          <div className={isAtc ? "flex justify-between gap-2.5 pt-1 w-full" : "flex justify-between gap-3 mt-4 mb-2 px-1 w-full"}>
            {otp.map((digit, i) => (
              <input
                key={i}
                ref={otpRefs[i]}
                type="tel"
                inputMode="numeric"
                autoComplete="off"
                maxLength="1"
                className={`min-w-0 flex-1 text-center border ${isAtc ? "w-0 h-[46px] md:h-[38px] text-[18px] md:text-[16px]" : "aspect-[1.4] max-h-[60px] text-[22px]"} ${
                  otpError ? "border-red-500" : "border-zinc-200"
                } rounded-[4px] focus:border-black outline-none font-semibold bg-white text-zinc-800 transition-colors`}
                value={digit}
                onChange={(e) => handleOtpChange(i, e.target.value)}
                onKeyDown={(e) => handleKeyDown(i, e)}
              />
            ))}
          </div>

          <p className={`text-center ${isAtc ? "text-[11px]" : "text-[12px]"} text-zinc-500 font-medium`}>
            {timer > 0 ? (
              <>Resend OTP in <span className="font-bold text-zinc-800">{formatTimer()}</span></>
            ) : (
              <span className="cursor-pointer font-bold text-zinc-800 underline hover:text-black" onClick={handleSendOtp}>
                Resend OTP
              </span>
            )}
          </p>

          {otpError && (
            <p className="text-[12px] font-medium text-red-500 text-center font-figtree mb-1 animate-in fade-in duration-150">
              {otpError}
            </p>
          )}

          <Button
            onClick={() => handleVerifyOtp()}
            disabled={loading}
            className={isAtc
              ? "w-full bg-[#5A413F] hover:bg-[#4A312F] text-white h-[46px] md:h-[36px] rounded-md md:rounded-[4px] normal-case font-semibold md:font-medium text-[15px] md:text-[13px] tracking-normal leading-none"
              : "w-full bg-[#5A413F] hover:bg-[#4A312F] text-white h-[45px] rounded-[4px] uppercase font-bold tracking-wide mt-2 lg:text-[1rem]"}
          >
            {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : (isAtc ? "Verify" : "VERIFY")}
          </Button>
        </div>
      )}

      {step === "email" && (
        <AddEmailStep
          profile={profile}
          mobile={mobile}
          rewardSource={profile?.rewardSource}
          onDone={(data) => loginSuccess(data, false)}
          className="flex flex-col font-figtree"
          titleClassName={isAtc ? "text-[16px] md:text-[15px] font-semibold text-black leading-[1.3] pr-7" : "text-[18px] md:text-[20px] lg:text-[1.4rem] font-semibold text-black leading-[1.3] pr-7"}
          textClassName={isAtc ? "text-[12px] md:text-[11px] text-zinc-500 leading-[1.45] mt-1 mb-3" : "text-[13px] lg:text-[1rem] text-zinc-500 leading-[1.45] mt-1.5 mb-4"}
          inputClassName={isAtc ? "w-full h-[46px] md:h-[36px] px-3.5 md:px-2.5 text-[14px] md:text-[12px] font-medium border border-zinc-200 rounded-md md:rounded-[4px] outline-none focus:border-black bg-[#F7F7F7] placeholder:text-zinc-400 placeholder:font-normal" : "w-full h-[45px] px-4 text-[14px] font-medium border border-zinc-200 rounded-[4px] outline-none focus:border-black bg-white placeholder:text-zinc-400 placeholder:font-normal"}
          buttonClassName={`w-full bg-[#5A413F] hover:bg-[#4A312F] text-white cursor-pointer disabled:opacity-50 transition-colors font-semibold leading-none ${isAtc ? "mt-3 h-[46px] md:h-[36px] rounded-md md:rounded-[4px] text-[15px] md:text-[13px]" : "mt-4 h-[45px] rounded-[4px] uppercase tracking-wide text-[14px] lg:text-[1rem]"}`}
        />
      )}

      {step === "register" && (
        <div className={`flex flex-col ${isAtc ? "space-y-3 font-figtree" : "space-y-4"}`}>
          <div className={`flex items-center gap-2 text-[#00A63E] ${isAtc ? (onClose ? "pr-7" : "") : "mb-[6px] md:mb-0 lg:mb-2"}`}>
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg" className="shrink-0">
              <g clipPath="url(#clip0_3214_261)">
                <path d="M18.1678 8.33357C18.5484 10.2013 18.2772 12.1431 17.3994 13.8351C16.5216 15.527 15.0902 16.8669 13.3441 17.6313C11.5979 18.3957 9.64252 18.5384 7.80391 18.0355C5.9653 17.5327 4.35465 16.4147 3.24056 14.8681C2.12646 13.3214 1.57626 11.4396 1.68171 9.53639C1.78717 7.63318 2.54189 5.82364 3.82004 4.40954C5.09818 2.99545 6.82248 2.06226 8.70538 1.76561C10.5883 1.46897 12.516 1.82679 14.167 2.7794M7.50033 9.1669L10.0003 11.6669L18.3337 3.33357" stroke="#00A63E" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
              </g>
              <defs>
                <clipPath id="clip0_3214_261">
                  <rect width="20" height="20" fill="white"/>
                </clipPath>
              </defs>
            </svg>
            <h2 className={isAtc ? "text-[16px] md:text-[15px] font-semibold leading-none text-black" : "text-[16px] md:text-[20px] lg:text-[1.4rem] font-semibold md:font-bold lg:font-semibold leading-[140%] md:leading-none text-black max-md:font-figtree"}>Verified Successfully</h2>
          </div>
          <p className={isAtc ? "text-[12px] md:text-[11px] text-zinc-500 leading-none" : "text-[12px] md:text-[13px] lg:text-[1rem] lg:mt-0 text-zinc-800 font-normal md:font-medium leading-[140%] md:leading-normal mb-2 md:mb-0 lg:mb-2 max-md:font-figtree"}>Welcome to Lucira Jewelry</p>

          <div className={isAtc ? "space-y-2.5 pt-1" : "space-y-3 mt-2 mb-1 md:mb-0"}>
            <input
              ref={firstNameRef}
              type="text"
              placeholder="Enter Your Full Name *"
              className={isAtc ? "w-full h-[46px] md:h-[36px] px-3.5 md:px-2.5 text-[14px] md:text-[12px] font-medium border border-zinc-200 rounded-md md:rounded-[4px] outline-none bg-[#F7F7F7] placeholder:text-zinc-400 placeholder:font-normal" : "w-full h-[45px] px-4 text-[14px] font-medium border border-zinc-200 rounded-[4px] outline-none bg-white placeholder:text-zinc-400 placeholder:font-normal max-md:font-figtree max-md:leading-[140%]"}
              value={fullName}
              onChange={(e) => {
                const value = e.target.value;
                setFullName(value);
                const { firstName: fn, lastName: ln } = splitFullName(value);
                setFirstName(fn);
                setLastName(ln);
              }}
            />

            <input
              type="email"
              placeholder="Enter Your Mail Id *"
              className={isAtc ? "w-full h-[46px] md:h-[36px] px-3.5 md:px-2.5 text-[14px] md:text-[12px] font-medium border border-zinc-200 rounded-md md:rounded-[4px] outline-none bg-[#F7F7F7] placeholder:text-zinc-400 placeholder:font-normal" : "w-full h-[45px] px-4 text-[14px] font-medium border border-zinc-200 rounded-[4px] outline-none bg-white placeholder:text-zinc-400 placeholder:font-normal max-md:font-figtree max-md:leading-[140%]"}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleRegister()}
            />
          </div>

          <Button
            onClick={handleRegister}
            disabled={loading}
            className={isAtc
              ? "w-full bg-[#5A413F] hover:bg-[#4A312F] text-white h-[46px] md:h-[36px] rounded-md md:rounded-[4px] normal-case font-semibold md:font-medium text-[15px] md:text-[13px] tracking-normal leading-none"
              : "w-full bg-[#5A413F] hover:bg-[#4A312F] text-white h-[45px] rounded-[4px] uppercase font-semibold md:font-bold tracking-wide mt-4 leading-none max-md:font-figtree lg:text-[1rem]"}
          >
            {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : (isAtc ? "Save My Selection" : "VERIFY")}
          </Button>
        </div>
      )}

    </div>
  );
}
