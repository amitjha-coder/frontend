"use client";

import { useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { OtpSpinAuth } from "@/components/auth/OtpSpinAuth";
import { usePostLoginRedirect } from "@/hooks/usePostLoginRedirect";

export default function LoginPage() {
  const { user } = useSelector((state) => state.user);
  const leave = usePostLoginRedirect();
  const [step, setStep] = useState("login");

  // Registering from here logs the user in while the reward coupon is still on
  // screen. Hold the redirect until they leave that screen themselves.
  const showingReward = step === "success";

  useEffect(() => {
    if (user && !showingReward) {
      leave();
    }
  }, [user, showingReward, leave]);

  if (user && !showingReward) return null;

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
