"use client";

import Link from "next/link";
import { PackageCheck } from "lucide-react";
import StoreCollectionBanner from "./StoreCollectionBanner";

/**
 * Store header for /collections/<store handle> pages served from the dashboard.
 * Renders the rich store hero banner (carousel, facilities, services, timings, buttons, rating)
 * matching the live website design, with the store pickup sub-bar if category/also is active.
 */
export default function DashboardStoreHeader({ store, within = "" }) {
  if (!store) return null;
  const withinLabel = within ? within.replace(/-/g, " ") : "";

  return (
    <section className="w-full">
      <StoreCollectionBanner
        collectionHandle={store.handle}
        storeOverride={store}
      />
      {(withinLabel || (Array.isArray(store.alsoStores) && store.alsoStores.length > 0)) && (
        <div className="bg-[#FEF5F1] border-t border-rose-100/60 py-3">
          <div className="container-main flex flex-wrap items-center gap-3 text-sm text-gray-700">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 px-3 py-1 text-xs font-semibold">
              <PackageCheck size={14} /> In stock at this store · ready to ship or pick up
            </span>
            {withinLabel && (
              <span>
                Showing <span className="font-semibold capitalize">{withinLabel}</span> in stock ·{" "}
                <Link href={`/collections/${store.handle}`} className="underline underline-offset-2 font-medium cursor-pointer">
                  See all designs in this store
                </Link>
              </span>
            )}
            {Array.isArray(store.alsoStores) && store.alsoStores.length > 0 && (
              <span>
                Also showing designs from{" "}
                <span className="font-semibold">{store.alsoStores.map((s) => s.name).join(", ")}</span>
              </span>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
