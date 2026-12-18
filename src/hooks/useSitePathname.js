"use client";

import { usePathname } from "next/navigation";

// usePathname(), but the homepage is always "/".
//
// When Vercel prerenders / regenerates the homepage (ISR) the server reports its
// path as "/index", while the browser reports "/". Any component that renders
// differently for "/" then sends one thing in the server HTML and draws another
// in the browser, and React throws hydration error #418 (live only — local dev
// renders per request and reports "/"). Use this hook wherever the path changes
// what is rendered.
export function useSitePathname() {
  const pathname = usePathname();
  return pathname === "/index" ? "/" : pathname;
}
