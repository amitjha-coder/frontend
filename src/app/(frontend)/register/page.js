"use client";

import { useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { useRouter } from "next/navigation";
import { OtpSpinAuth } from "@/components/auth/OtpSpinAuth";
import { ScratchCardAuth } from "@/components/auth/scratch/ScratchCardAuth";
import { loadScratchConfig } from "@/lib/scratchCardConfig";
import { isScratchSignupOn } from "@/lib/signupExperiment";
import { usePostLoginRedirect } from "@/hooks/usePostLoginRedirect";

// A little under the 30 minutes the backend remembers a verified number.
const SIGNUP_VERIFIED_MS = 25 * 60 * 1000;

export default function RegisterPage() {
  const { user } = useSelector((state) => state.user);
  const router = useRouter();
  const leave = usePostLoginRedirect();
  const [step, setStep] = useState("register");
  // Signup here follows the dashboard like every other signup surface: the
  // scratch card in the live theme while it's on for this device, the old
  // register form (with the wheel on desktop) only when the dashboard has it
  // off. null = still reading the settings (the layout renders them in, so
  // this is near-instant).
  const [signup, setSignup] = useState(null);
  // A fresh signup logs the user in while the reward is still on screen. Hold
  // the redirect until they leave that screen themselves.
  const [scratchDone, setScratchDone] = useState(false);
  // Number a new customer already verified on /login, pre-filled once.
  const [prefill] = useState(() => {
    if (typeof window === "undefined") return { mobile: "", verified: false };
    try {
      const mobile = sessionStorage.getItem("lucira_signup_prefill") || "";
      const verifiedAt = Number(sessionStorage.getItem("lucira_signup_verified_at")) || 0;
      sessionStorage.removeItem("lucira_signup_prefill");
      sessionStorage.removeItem("lucira_signup_verified_at");
      return { mobile, verified: Boolean(mobile) && Date.now() - verifiedAt < SIGNUP_VERIFIED_MS };
    } catch {
      return { mobile: "", verified: false };
    }
  });

  useEffect(() => {
    let alive = true;
    loadScratchConfig().then(() => {
      if (!alive) return;
      const desktop = !window.matchMedia("(max-width: 768px)").matches;
      setSignup({ scratch: isScratchSignupOn(desktop ? "desktop" : "mobile"), layout: desktop ? "desktop" : "mobile" });
    });
    return () => {
      alive = false;
    };
  }, []);

  const showingReward = step === "success" || (signup?.scratch && !!user && !scratchDone);

  useEffect(() => {
    if (user && !showingReward) {
      leave();
    }
  }, [user, showingReward, leave]);

  if (user && !showingReward) return null;
  if (!signup) return <div className="min-h-[90vh] bg-[#FDFBF9]" />;

  if (signup.scratch) {
    return (
      <div className="min-h-[90vh] bg-[#FDFBF9]">
        <ScratchCardAuth
          layout={signup.layout}
          initialMobile={prefill.mobile}
          initialVerified={prefill.verified}
          onClose={() => {
            setScratchDone(true);
            if (!user) router.push("/");
          }}
          onSuccess={leave}
        />
      </div>
    );
  }

  return (
    <div className="min-h-[90vh] flex items-center justify-center bg-[#FDFBF9] px-4 py-12">
      <div className="w-full max-w-[800px]">
        <OtpSpinAuth
          initialStep={step}
          onStepChange={setStep}
          onSuccess={leave}
          showCloseButton={false}
        />
      </div>
    </div>
  );
}
