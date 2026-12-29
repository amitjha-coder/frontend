"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useSelector } from "react-redux";
import { apiFetch } from "@/lib/api";
import { loginUrl } from "@/lib/utm";
import { SchemeCard } from "@/components/schemes/MySchemes";
import { Loader2, ExternalLink, TicketPercent } from "lucide-react";
import Link from "next/link";

/* ─── helpers ─────────────────────────────────────────────────────────────── */
function cleanPhone(raw) {
  if (!raw) return "";
  const digits = String(raw).replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith("0")) return digits.slice(1);
  if (digits.length === 10) return digits;
  if (digits.length > 10) return digits.slice(-10);
  return digits;
}

/* ─── Empty State ───────────────────────────────────────────────────────────*/
function EmptySchemes({ enrollUrl }) {
  return (
    <div className="bg-white rounded-[3rem] border-2 border-dashed border-zinc-100 py-20 text-center space-y-6">
      <div className="size-20 bg-primary/5 rounded-3xl flex items-center justify-center mx-auto">
        <TicketPercent size={40} className="text-primary/40" />
      </div>
      <div className="space-y-2">
        <h3 className="text-xl md:text-2xl font-bold text-zinc-900 tracking-tight">No Enrolled Schemes</h3>
        <p className="text-zinc-500 font-medium max-w-sm mx-auto">
          You haven&apos;t enrolled in any savings scheme yet. Start your jewelry savings journey today!
        </p>
      </div>
      <a
        href={enrollUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-2 px-10 py-4 bg-primary text-white text-sm font-black uppercase tracking-[0.2em] rounded-2xl shadow-xl shadow-primary/30 hover:scale-105 transition-transform"
      >
        <ExternalLink size={16} />
        Enroll Now
      </a>
    </div>
  );
}

/* ─── Main Page ─────────────────────────────────────────────────────────────*/
export default function SchemesPage() {
  const router = useRouter();
  const { user, accessToken } = useSelector((state) => state.user);

  const [schemes, setSchemes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Build enroll URL (phone + timestamp + HMAC are generated server-side in prod;
  // here we just deep-link to the public enrollment page)
  const enrollUrl = `/schemes`;

  useEffect(() => {
    async function load() {
      try {
        setLoading(true);

        if (!accessToken) {
          router.push(loginUrl());
          return;
        }

        // Fetch profile from backend instead of Shopify Storefront
        const profData = await apiFetch("/api/customer/profile");

        const rawPhone = profData?.customer?.phone || "";
        const cleanedPhone = cleanPhone(rawPhone);

        if (!cleanedPhone || cleanedPhone.length < 10) {
          setError(
            "A phone number is not linked to your account.\nPlease add your phone number in My Profile to view schemes."
          );
          return;
        }

        // Fetch schemes via our secure server-side proxy
        const data = await apiFetch("/api/customer/schemes", {
          method: "POST",
          body: JSON.stringify({ mobile: cleanedPhone }),
        });

        setSchemes(data.schemes || []);
      } catch (err) {
        // If it's a 404, we just keep the empty state silently to avoid console noise
        if (err.message.includes("404") || err.message.toLowerCase().includes("not found")) {
          setSchemes([]);
        } else {
          console.error("Schemes load error:", err);
          setError(err.message || "Something went wrong. Please try again.");
        }
      } finally {
        setLoading(false);
      }
    }

    load();
  }, [accessToken, router]);

  const updateScheme = useCallback((fresh) => {
    setSchemes((list) => list.map((s) => (s.scheme_enrollment_id === fresh.scheme_enrollment_id ? fresh : s)));
  }, []);

  /* Loading */
  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] space-y-4 bg-white rounded-[3rem] border border-zinc-100">
        <Loader2 className="size-10 animate-spin text-primary" />
        <p className="text-zinc-500 font-bold uppercase tracking-widest text-xs">Loading your schemes…</p>
      </div>
    );
  }

  /* Error */
  if (error) {
    return (
      <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700">
        <div>
          <h2 className="text-xl md:text-2xl font-bold text-zinc-900 tracking-tight mb-1">My Schemes</h2>
          <p className="text-sm md:text-base text-zinc-500 font-medium">View and manage your jewelry savings schemes.</p>
        </div>
        <div className="bg-white rounded-[3rem] border border-zinc-100 p-10 text-center space-y-4 shadow-sm">
          <div className="size-16 bg-red-50 rounded-3xl flex items-center justify-center mx-auto">
            <TicketPercent size={28} className="text-red-400" />
          </div>
          <p className="text-zinc-600 font-medium whitespace-pre-line">{error}</p>
          {error.includes("phone") && (
            <Link prefetch={false}
              href="/admin/profile"
              className="inline-block mt-2 px-8 py-3 bg-primary text-white text-xs font-black uppercase tracking-[0.2em] rounded-2xl shadow-lg shadow-primary/20 hover:opacity-90 transition-opacity"
            >
              Update Profile
            </Link>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5 md:space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700">
      <div>
        <h2 className="text-lg md:text-2xl font-bold text-zinc-900 tracking-tight mb-1">My Schemes</h2>
        <p className="text-[13px] md:text-base text-zinc-500 md:font-medium">Track your savings and pay your monthly installments.</p>
      </div>

      {schemes.length === 0 ? (
        <EmptySchemes enrollUrl={enrollUrl} />
      ) : (
        <>
          {schemes.map((scheme) => (
            <SchemeCard key={scheme.scheme_enrollment_id} scheme={scheme} user={user} onChange={updateScheme} />
          ))}
          <p className="text-center text-sm text-zinc-500">
            Want to start another one?{" "}
            <Link prefetch={false} href={enrollUrl} className="font-semibold text-[#5A413F] underline underline-offset-4">
              Enroll in a new scheme
            </Link>
          </p>
        </>
      )}

      {/* Info Banner */}
      {schemes.length === 0 && (
        <div className="bg-white rounded-[2.5rem] p-10 border border-zinc-100 relative overflow-hidden shadow-sm">
          <div className="absolute -right-20 -bottom-20 size-64 bg-primary/5 rounded-full blur-3xl" />
          <div className="relative z-10 flex flex-col md:flex-row items-center justify-between gap-8">
            <div className="space-y-4 text-center md:text-left">
              <div className="size-14 rounded-2xl bg-primary/10 flex items-center justify-center mx-auto md:mx-0">
                <TicketPercent size={28} className="text-primary" />
              </div>
              <div>
                <h3 className="text-xl md:text-2xl font-bold text-zinc-900 tracking-tight">What are Lucira Schemes?</h3>
                <p className="text-zinc-500 font-medium max-w-md mt-2">
                  Our jewelry savings schemes let you save monthly and redeem on your dream jewelry purchase.
                  Enroll now and get exclusive member benefits.
                </p>
              </div>
            </div>
            <a
              href={enrollUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-10 py-5 bg-primary text-white text-sm font-black uppercase tracking-[0.2em] rounded-[1.5rem] hover:scale-105 transition-transform shadow-2xl shadow-primary/20 whitespace-nowrap flex items-center gap-2"
            >
              <ExternalLink size={16} />
              Learn More
            </a>
          </div>
        </div>
      )}
    </div>
  );
}
