"use client";

import { useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import { safeInternalPath, withUtms } from "@/lib/utm";

// Where to go once logged in. When a gated page sent the visitor here
// (?redirect=/admin/orders?utm_…) go back to that page, and carry the utm_*
// from this URL along so the campaign stays on the URL for the whole journey.
// Only same-origin paths are honoured; the default is the account overview.
export function postLoginTarget(search = window.location.search) {
  const path = safeInternalPath(new URLSearchParams(search).get("redirect"), "/admin");
  return withUtms(/^\/(login|register)\/?([?#]|$)/i.test(path) ? "/admin" : path);
}

/**
 * Leaves /login or /register exactly once. Both the "user is set" effect and the
 * form's onSuccess call this, and onSuccess arrives a second or two later (after
 * the cart merge), when the URL is already the destination and has no ?redirect=.
 * Reading it again there sent everyone to /admin.
 */
export function usePostLoginRedirect() {
  const router = useRouter();
  const left = useRef(false);
  return useCallback(() => {
    if (left.current) return;
    left.current = true;
    router.replace(postLoginTarget());
  }, [router]);
}
