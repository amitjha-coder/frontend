"use client";

import { useState, useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Sheet } from "react-modal-sheet";
import { AnimatePresence } from "framer-motion";
import { X } from "lucide-react";
import { OtpSpinAuth } from "./OtpSpinAuth";
import { ScratchCardAuth } from "./scratch/ScratchCardAuth";
import { isScratchSignupOn, VARIANT_SCRATCH, VARIANT_SPIN } from "@/lib/signupExperiment";
import { CheckoutAuthForm } from "@/components/checkout/CheckoutAuthForm";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { runPendingLoginAction, clearPendingLoginAction } from "@/hooks/useAtcLoginGate";
import { trackAuthModalView } from "@/lib/api";
import { getSessionId } from "@/redux/features/cart/cartSlice";

import { useSelector } from "react-redux";

export function AuthDialog({ 
  open, 
  onOpenChange, 
  onSuccess, 
  initialStep = "login",
  forceShowWheel = false,
  overrideHeading = "",
  overrideSubtext = "",
  overrideButtonText = "",
  useCheckoutAuth = false,
  // Signup popup A/B test (AutoAuthPopup only): "spin_wheel" | "scratch_card".
  experimentVariant = null,
  experimentDevice = null,
}) {
  const liveIsMobile = useMediaQuery("(max-width: 768px)");
  // The auto signup popup (the only caller passing experimentDevice) picks
  // mobile/desktop once, when it opens. Keep that layout for its whole life so
  // rotating a phone or resizing the window can't swap the scratch card for the
  // spin wheel mid-OTP. Every other caller still follows the live viewport.
  const isMobile = experimentDevice ? experimentDevice === "mobile" : liveIsMobile;
  const router = useRouter();
  const pathname = usePathname();
  const [currentStep, setCurrentStep] = useState(initialStep);
  const liveRedirectPath = useSelector((state) => state.user.authRedirectPath);
  const liveOverrides = useSelector((state) => state.user.authModalOverrides);

  // closeAuthModal wipes the overrides the moment the modal is told to close,
  // while the dialog/sheet is still animating out. Reading them live would flip
  // the closing modal to the default title, or to the spin-wheel form entirely.
  // Hold on to what it was opened with until it opens again.
  const [heldAuthConfig, setHeldAuthConfig] = useState({ overrides: liveOverrides, redirectPath: liveRedirectPath });
  if (open && (heldAuthConfig.overrides !== liveOverrides || heldAuthConfig.redirectPath !== liveRedirectPath)) {
    setHeldAuthConfig({ overrides: liveOverrides, redirectPath: liveRedirectPath });
  }
  const authModalOverrides = open ? liveOverrides : heldAuthConfig.overrides;
  const authRedirectPath = open ? liveRedirectPath : heldAuthConfig.redirectPath;

  const hideRegisterLink = authRedirectPath === "/checkout/shipping" || pathname === "/checkout/cart";
  // Add-to-cart login gate (useAtcLoginGate) gets its own design.
  const isAtc = authModalOverrides?.variant === "atc";
  const atcImage = authModalOverrides?.productImage || null;

  const isCartOrCheckout = 
    useCheckoutAuth || 
    authModalOverrides?.useCheckoutAuth ||
    pathname === "/checkout/cart" || 
    pathname?.startsWith("/checkout") ||
    authRedirectPath === "/checkout/shipping" ||
    authRedirectPath === "/checkout/cart";

  const [prevOpen, setPrevOpen] = useState(open);
  const [prevInitialStep, setPrevInitialStep] = useState(initialStep);
  if (open !== prevOpen || initialStep !== prevInitialStep) {
    setPrevOpen(open);
    setPrevInitialStep(initialStep);
    if (open) {
      setCurrentStep(initialStep);
    }
  }

  // Registering dispatches `login`, which flips isAuthModalOpen to false in Redux
  // and would yank the modal away before the reward coupon is ever seen. Latch it
  // open on the success step until the user dismisses it themselves.
  const isOpen = open || currentStep === "success";

  const defaultTitle = pathname === "/checkout/cart" ? "Unlock Your Benefits" : "Checkout Securely";
  const defaultSubtitle = pathname === "/checkout/cart" ? "" : "Login / Signup to proceed checkout";

  const hasHeadingOverride = overrideHeading !== undefined && overrideHeading !== null && overrideHeading !== "";
  const hasSubtextOverride = overrideSubtext !== undefined && overrideSubtext !== null;

  const finalTitle = hasHeadingOverride 
    ? overrideHeading 
    : (authModalOverrides?.overrideHeading || defaultTitle);

  const finalSubtitle = hasSubtextOverride
    ? overrideSubtext
    : (authModalOverrides?.overrideSubtext !== undefined && authModalOverrides.overrideSubtext !== null
        ? authModalOverrides.overrideSubtext
        : defaultSubtitle);

  const finalForceShowWheel = forceShowWheel || !!authModalOverrides?.forceShowWheel;

  // Track popup view and on-screen duration for ATC / Cart / Checkout login popups
  useEffect(() => {
    if (!isOpen || !isCartOrCheckout) return;
    const start = Date.now();
    let sent = false;
    const sid = getSessionId();
    const activeSource = authModalOverrides?.rewardSource || 
      (typeof window !== "undefined" && window.location.pathname.includes("/cart") ? "cart_login" : "atc_login");

    const flush = () => {
      if (sent) return;
      sent = true;
      const duration = Math.max(1, Math.round((Date.now() - start) / 1000));
      trackAuthModalView(sid, activeSource, duration);
    };

    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, [isOpen, isCartOrCheckout, authModalOverrides?.rewardSource]);

  const handleClose = () => {
    setCurrentStep(initialStep); // releases the success latch
    onOpenChange(false);
  };

  // User-initiated close (X, backdrop) without logging in: drop any add-to-cart
  // that was waiting on this login.
  const handleDismiss = () => {
    clearPendingLoginAction();
    handleClose();
  };

  const handleSuccess = (redirectPath) => {
    // 1. Explicitly navigate first if a path is provided
    if (redirectPath) {
      router.push(redirectPath);
    }

    // 2. Then close the modal after a short delay to allow navigation to initiate
    setTimeout(() => {
      handleClose();
      if (onSuccess) onSuccess();
      runPendingLoginAction();
    }, 50);
  };

  // Number already entered in the login form, carried into the scratch card
  // when a new customer is sent to signup (see `signupScratch` below).
  const [prefillMobile, setPrefillMobile] = useState("");
  const [prefillVerified, setPrefillVerified] = useState(false); // OTP already done for that number
  const handleStepChange = (step, extra) => {
    if (step === "register" && extra?.mobile) {
      setPrefillMobile(extra.mobile);
      setPrefillVerified(extra.verified === true);
    }
    setCurrentStep(step);
  };

  // On mobile: 100% rollout for Scratch Card across promotional/signup flows
  // (unless cart/checkout or QA explicitly forced spin_wheel via URL)
  const isScratchOnMobile = 
    isMobile && 
    !isCartOrCheckout && 
    (experimentVariant === VARIANT_SCRATCH || (finalForceShowWheel && experimentVariant !== VARIANT_SPIN));

  // On desktop: only when the auto popup picked the scratch card (dashboard
  // switch on, or forced via ?signup_variant=scratch_card); else the wheel.
  const isScratchOnDesktop =
    !isMobile && experimentDevice === "desktop" && !isCartOrCheckout && experimentVariant === VARIANT_SCRATCH;

  // Every other signup intent (login modal → "Register" or a new number
  // after OTP, Offers page, any opener asking for the register step / reward
  // popup) uses the dashboard scratch card too whenever the dashboard has it
  // on for this device, so the old wheel and its hard-coded copy never show
  // while a festival theme is live. Logging in as an existing customer, and
  // the cart / checkout login, are unchanged.
  const signupIntent = currentStep === "register" || finalForceShowWheel;
  const signupScratch =
    !experimentDevice && !isCartOrCheckout && signupIntent && isScratchSignupOn(isMobile ? "mobile" : "desktop");

  if (isScratchOnMobile || isScratchOnDesktop || signupScratch) {
    const layout = isScratchOnDesktop || (signupScratch && !isMobile) ? "desktop" : "mobile";
    return (
      <AnimatePresence>
        {isOpen && (
          <ScratchCardAuth
            key="scratch-card"
            layout={layout}
            initialMobile={signupScratch ? prefillMobile : ""}
            initialVerified={signupScratch && prefillVerified}
            onClose={() => {
              setPrefillMobile("");
              setPrefillVerified(false);
              handleClose();
            }}
            onSuccess={handleSuccess}
          />
        )}
      </AnimatePresence>
    );
  }

  if (isMobile) {
    return (
      <Sheet
        isOpen={isOpen}
        onClose={handleDismiss}
        detent="content"
        avoidKeyboard={true}
        style={{ zIndex: 2000 }}
      >
        <Sheet.Container className={`!bg-white ${isAtc && isCartOrCheckout ? "!rounded-t-[20px] !overflow-visible" : "!rounded-t-lg"} !shadow-[0_-2px_16px_rgba(0,0,0,0.3)] !h-auto !max-h-[95dvh] !z-[2000]`}>
          {isAtc && isCartOrCheckout && (
            <button
              type="button"
              onClick={handleDismiss}
              aria-label="Close"
              className="absolute left-1/2 -translate-x-1/2 -top-[46px] w-8 h-8 rounded-full bg-[#E4E4E4] text-zinc-800 flex items-center justify-center shadow-sm active:scale-95 transition-transform"
            >
              <X className="w-4 h-4" strokeWidth={2.25} />
            </button>
          )}
          <Sheet.Content className="!p-0">
            <div className="sr-only">
              <h2>{finalTitle || (currentStep === "register" ? "Registration" : "Authentication")}</h2>
              <p>{finalSubtitle || (currentStep === "register" ? "Join Lucira to win rewards." : "Login to your account.")}</p>
            </div>
            {isCartOrCheckout ? (
              <div className={`${isAtc ? "px-4 pt-6 pb-5" : "px-5 pt-5 pb-6"} relative`}>
                <CheckoutAuthForm
                  onSuccess={handleSuccess}
                  title={finalTitle}
                  subtitle={finalSubtitle}
                  buttonText={overrideButtonText || "CONTINUE"}
                  onClose={isAtc ? undefined : handleDismiss}
                  keepSavedCart={!!authModalOverrides?.keepSavedCart}
                  variant={isAtc ? "atc" : undefined}
                  productImage={atcImage}
                  rewardSource={authModalOverrides?.rewardSource || (typeof window !== "undefined" && window.location.pathname.includes("/cart") ? "cart_login" : "atc_login")}
                />
              </div>
            ) : (
              <div className="custom-scrollbar-hide overflow-y-auto overscroll-contain" style={{ WebkitOverflowScrolling: "touch" }}>
                <OtpSpinAuth
                  onSuccess={handleSuccess}
                  onClose={handleClose}
                  initialStep={currentStep}
                  onStepChange={handleStepChange}
                  forceShowWheel={finalForceShowWheel}
                  overrideHeading={overrideHeading}
                  overrideSubtext={overrideSubtext}
                  overrideButtonText={overrideButtonText}
                  isPopup={true}
                  hideRegisterLink={hideRegisterLink}
                  experimentVariant={experimentVariant}
                  experimentDevice={experimentDevice}
                />
              </div>
            )}
          </Sheet.Content>
        </Sheet.Container>
        <Sheet.Backdrop onTap={handleDismiss} />
      </Sheet>
    );
  }

  if (isCartOrCheckout) {
    return (
      <Dialog
        open={isOpen}
        onOpenChange={(val) => (val ? onOpenChange(true) : handleDismiss())}
      >
        <DialogContent 
          className={`w-full ${isAtc ? "max-w-[384px] sm:max-w-[384px] rounded-[10px]" : "max-w-[420px] rounded-lg"} p-0 border-none bg-white shadow-2xl overflow-hidden`} 
          showCloseButton={false}
        >
          <div className="sr-only">
            <DialogTitle>{finalTitle}</DialogTitle>
            <DialogDescription>
              {finalSubtitle}
            </DialogDescription>
          </div>
          <div className="relative w-full">
            <CheckoutAuthForm
              onSuccess={handleSuccess}
              title={finalTitle}
              subtitle={finalSubtitle}
              buttonText={overrideButtonText || "CONTINUE"}
              onClose={handleDismiss}
              keepSavedCart={!!authModalOverrides?.keepSavedCart}
              variant={isAtc ? "atc" : undefined}
              productImage={atcImage}
              rewardSource={authModalOverrides?.rewardSource || (typeof window !== "undefined" && window.location.pathname.includes("/cart") ? "cart_login" : "atc_login")}
            />
          </div>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(val) => (val ? onOpenChange(true) : handleClose())}
    >
      <DialogContent className="w-full max-w-[95vw] sm:max-w-[1200px] p-0 border-none bg-transparent shadow-none overflow-visible" showCloseButton={false}>
        <div className="sr-only">
          <DialogTitle>Authentication</DialogTitle>
          <DialogDescription>
            Login or register to access your account and win prizes.
          </DialogDescription>
        </div>
        <OtpSpinAuth
          onSuccess={handleSuccess}
          onClose={handleClose}
          initialStep={currentStep}
          onStepChange={handleStepChange}
          forceShowWheel={finalForceShowWheel}
          overrideHeading={overrideHeading}
          overrideSubtext={overrideSubtext}
          overrideButtonText={overrideButtonText}
          isPopup={true}
          hideRegisterLink={hideRegisterLink}
          experimentVariant={experimentVariant}
          experimentDevice={experimentDevice}
        />
      </DialogContent>
    </Dialog>
  );
}
