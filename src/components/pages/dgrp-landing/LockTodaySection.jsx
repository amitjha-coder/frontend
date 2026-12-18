"use client";

import { useEffect, useRef, useState } from "react";
import CollectionSection from "@/components/home/homeCollection/CollectionSection";
import CollectionSlider from "@/components/home/homeCollection/CollectionSlider";
import { apiFetch } from "@/lib/api";
import { pushPageView, pushPromoClick } from "@/lib/gtm";
import { LOCK_TODAY, DGRP_PAGE_PATH, lockTodayUrl, isBookable } from "./content";

// "Pieces you can Lock today": the homepage collection rail, limited to pieces priced
// at DGRP_MIN_PRICE and above. `initialData` is the server-fetched first tab.
export default function LockTodaySection({ initialData }) {
  const tabs = LOCK_TODAY.tabs;
  const [activeTab, setActiveTab] = useState(tabs[0]);
  const [products, setProducts] = useState(() => (initialData?.products || []).filter(isBookable));
  const [loading, setLoading] = useState(!initialData);
  const firstRun = useRef(true);

  useEffect(() => {
    pushPageView({
      page_type: "landing",
      page_name: "Double Gold Rate Protection",
      page_url: DGRP_PAGE_PATH,
    });
  }, []);

  useEffect(() => {
    if (firstRun.current && initialData && activeTab === tabs[0]) {
      firstRun.current = false;
      return;
    }
    firstRun.current = false;

    let cancelled = false;
    setLoading(true);
    apiFetch(lockTodayUrl(activeTab.handle))
      .then((data) => {
        if (!cancelled && Array.isArray(data?.products)) setProducts(data.products.filter(isBookable));
      })
      .catch((err) => console.error("Failed to fetch DGRP pieces:", err))
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeTab]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div id="lock-today" className="scroll-mt-24">
      <CollectionSection
        title={LOCK_TODAY.title}
        tabs={tabs.map((t) => t.label)}
        page="home"
        colCat={activeTab.cta}
        colLink={`/collections/${activeTab.handle}`}
        onTabChange={(label) => {
          const next = tabs.find((t) => t.label === label) || tabs[0];
          setActiveTab(next);
          pushPromoClick({
            creative_name: "dgrp landing tab click",
            location_id: "double-gold-rate-protection",
            promo_id: next.handle,
            promo_name: next.label,
          });
        }}
        loading={loading}
      >
        <CollectionSlider
          products={products.length > 0 ? products : loading ? [] : undefined}
          loading={loading}
          promoClickMeta={{
            creative_name: "dgrp landing lock today",
            location_id: "double-gold-rate-protection",
            promo_id: activeTab.label,
          }}
        />
      </CollectionSection>
    </div>
  );
}
