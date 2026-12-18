"use client";

import { useSitePathname } from "@/hooks/useSitePathname";
import InformationContent from "../home/InformationContent";

export default function HomeInformationContentClient({ storePages = null }) {
  const pathname = useSitePathname(); // homepage is "/" on the server too (Vercel reports "/index")

  // Only show on the homepage
  if (pathname !== "/") return null;

  return <InformationContent storePages={storePages} />;
}
