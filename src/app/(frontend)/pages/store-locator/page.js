import StoreLocatorClient from "./StoreLocatorClient";
import { getStorePages } from "@/lib/storeContent";
import { getDashboardStorePages } from "@/lib/dashboardStorePages";

// ISR: Store locator page is cached.
// Revalidates frequently (60s) so updates in Dashboard → Stores show up quickly.
export const revalidate = 60;

export default async function StoreLocatorPage() {
  // Cards only from the dashboard store list (Dashboard → Stores). A failed
  // dashboard refresh keeps the last good page; the old store list is used only
  // when the dashboard switch is off or the dashboard is unreachable at build.
  const storePages = (await getDashboardStorePages({ revalidate: 60 })) || (await getStorePages());

  return <StoreLocatorClient storePages={storePages} />;
}
