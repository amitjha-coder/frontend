import { permanentRedirect } from "next/navigation";
import { DGRP_PAGE_PATH } from "@/components/pages/dgrp-landing/content";

export default function LegacyDigiGoldRateProtectionRedirect() {
  permanentRedirect(DGRP_PAGE_PATH);
}
