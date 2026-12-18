"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { useDispatch } from "react-redux";
import { removePoints } from "@/redux/features/cart/cartSlice";

export default function PointsResetHandler() {
  const pathname = usePathname();
  const dispatch = useDispatch();

  useEffect(() => {
    // Coins are applied on the cart page (Offer Zone) and must survive cart →
    // shipping → payment, so they are only cleared once the shopper leaves the
    // checkout pages (manual URL change, back to the store, ...).
    if (!String(pathname || "").startsWith("/checkout")) {
      dispatch(removePoints());
    }
  }, [pathname, dispatch]);

  return null;
}
