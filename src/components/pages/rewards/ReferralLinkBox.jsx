"use client";

import { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { toast } from "react-toastify";
import { AuthDialog } from "@/components/auth/AuthDialog";
import { apiFetch } from "@/lib/api";
import {
  setReferralError,
  setReferralLink,
  setReferralLoading,
} from "@/redux/features/user/userSlice";

// The only interactive piece of the rewards page: logged-out visitors get a
// Login button (opens the auth dialog); logged-in customers get their referral
// link, fetched once and cached in the user slice, with a Copy button.
export default function ReferralLinkBox({ label }) {
  const dispatch = useDispatch();
  const [authOpen, setAuthOpen] = useState(false);
  const { user, isAuthenticated } = useSelector((state) => state.user);
  const referralLink = useSelector((state) => state.user.referralLink);

  useEffect(() => {
    if (!isAuthenticated || !user?.id || referralLink) return;

    let cancelled = false;
    (async () => {
      try {
        dispatch(setReferralLoading(true));
        const data = await apiFetch("/api/customer/referral", {
          method: "POST",
          body: JSON.stringify({ customerId: user.id }),
        });
        if (!cancelled && data?.referralLink) {
          dispatch(
            setReferralLink(
              data.referralLink.replace(
                /https?:\/\/luciraonline\.myshopify\.com\/?/gi,
                "https://www.lucirajewelry.com/"
              )
            )
          );
        }
      } catch {
        if (!cancelled) dispatch(setReferralError("Failed loading referral link"));
      } finally {
        if (!cancelled) dispatch(setReferralLoading(false));
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [dispatch, isAuthenticated, user?.id, referralLink]);

  const onClick = async () => {
    if (!isAuthenticated) {
      setAuthOpen(true);
      return;
    }
    if (!referralLink) {
      toast.info("Referral link still generating");
      return;
    }
    await navigator.clipboard.writeText(referralLink);
    toast.success("Referral link copied!");
  };

  const value = isAuthenticated
    ? referralLink || "Generating your referral link..."
    : "Please Login to Share your Referral Link";

  return (
    <div>
      <p className="mb-4 text-sm font-normal leading-[1.4] text-black md:mb-5 md:text-base">{label}</p>
      <div className="flex">
        <input
          readOnly
          value={value}
          aria-label="Your referral link"
          className="min-w-0 flex-1 rounded-l-lg border border-r-0 border-[#CCCCCC] bg-white px-4 py-3 text-sm text-[#666] outline-none md:text-base"
        />
        <button
          type="button"
          onClick={onClick}
          className="shrink-0 rounded-r-lg bg-primary px-6 py-3 text-sm font-medium uppercase text-white transition-colors hover:bg-[#4A312F]"
        >
          {isAuthenticated ? "Copy" : "Login"}
        </button>
      </div>
      <AuthDialog open={authOpen} onOpenChange={setAuthOpen} />
    </div>
  );
}
