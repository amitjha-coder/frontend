"use client";

import { useEffect, useRef, useState } from "react";
import { completeProfileApi } from "@/lib/api";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * Shown after the OTP when verify-otp answers PROFILE_REQUIRED: the account was
 * made at a store without an email, and Shopify can't log it in without one.
 * Saves the email on that same account; `onDone` gets the normal LOGIN response.
 * Styling comes from the form that shows it.
 */
export function AddEmailStep({
  profile,
  mobile,
  rewardSource,
  onDone,
  className = "",
  titleClassName = "",
  textClassName = "",
  inputClassName = "",
  buttonClassName = "",
  buttonStyle,
}) {
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const firstFieldRef = useRef(null);
  const askName = !!profile?.missing?.includes("firstName");

  useEffect(() => {
    const t = setTimeout(() => firstFieldRef.current?.focus({ preventScroll: true }), 150);
    return () => clearTimeout(t);
  }, []);

  const save = async (e) => {
    e.preventDefault();
    if (saving) return;
    const [firstName = "", ...rest] = name.trim().split(/\s+/).filter(Boolean);
    if (askName && !firstName) return setError("Please enter your full name.");
    if (!EMAIL_RE.test(email.trim())) return setError("Please enter a valid email address.");
    setError("");
    setSaving(true);
    try {
      const data = await completeProfileApi({
        mobile,
        profileToken: profile?.profileToken,
        email: email.trim(),
        firstName,
        lastName: rest.join(" "),
        rewardSource,
      });
      if (data?.status !== "LOGIN") throw new Error("Something went wrong. Please try again.");
      await onDone(data);
    } catch (err) {
      setError(err.message || "Something went wrong. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={save} noValidate className={className}>
      <p className={titleClassName}>
        {profile?.firstName ? `Welcome back, ${profile.firstName}` : "Welcome back"}
      </p>
      <p className={textClassName}>
        Your number is verified. Add your email to finish logging in. We only ask this once.
      </p>
      <div className="space-y-3">
        {askName && (
          <input
            ref={firstFieldRef}
            type="text"
            autoComplete="name"
            placeholder="Enter Your Full Name *"
            aria-label="Full name"
            className={inputClassName}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        )}
        <input
          ref={askName ? undefined : firstFieldRef}
          type="email"
          inputMode="email"
          autoComplete="email"
          placeholder="Enter Your Email Address *"
          aria-label="Email address"
          aria-invalid={!!error}
          className={inputClassName}
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            if (error) setError("");
          }}
        />
      </div>
      {error && (
        <p role="alert" className="mt-2 text-[12px] font-medium text-red-500">
          {error}
        </p>
      )}
      <button type="submit" disabled={saving} className={buttonClassName} style={buttonStyle}>
        {saving ? "Saving..." : "Save & Continue"}
      </button>
    </form>
  );
}
