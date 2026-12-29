import { useCallback, useEffect, useState } from "react";
import { fetchNitroAddress } from "@/lib/api";

/**
 * The customer's latest address from Nitro, used to prefill the shipping form.
 * Lookups are billed, so only pass `enabled` when the form is really shown
 * (signed in, no saved address). Failures are silent: the form just stays empty.
 */
export function useNitroAddress({ accessToken, enabled }) {
  const [result, setResult] = useState({ token: "", address: null });

  const done = Boolean(accessToken) && result.token === accessToken; // asked once per login

  useEffect(() => {
    if (done || !enabled || !accessToken || accessToken.startsWith("simulated_")) return;
    let active = true;
    fetchNitroAddress(accessToken)
      .then((address) => active && setResult({ token: accessToken, address }))
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [accessToken, enabled, done]);

  const dismissNitroAddress = useCallback(() => setResult((prev) => ({ ...prev, address: null })), []);

  // Tied to the login it was fetched for, so it never shows for another customer.
  const nitroAddress = enabled && done ? result.address : null;
  return { nitroAddress, dismissNitroAddress };
}
