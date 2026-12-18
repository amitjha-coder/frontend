"use client";

import { useState, useEffect, useRef } from "react";
import CollectionSection from "./CollectionSection";
import CollectionSlider from "./CollectionSlider";
import { apiFetch } from "@/lib/api";

const COLLECTION_HANDLE_MAP = {
  "On The Move": "sports-collection",
  "Cotton Candy": "cotton-candy",
  Hexa: "hexa",
  "9KT Collection": "9kt-collection",
};

export default function ExploreCollectionSection({ initialData, title = "Explore By Collections", subtitle }) {
  const [products, setProducts] = useState(() => initialData?.products || []);
  const [activeTab, setActiveTab] = useState("On The Move");
  const [loading, setLoading] = useState(!initialData);
  const isFirstRender = useRef(true);

  const activeHandle = COLLECTION_HANDLE_MAP[activeTab] || "sports-collection";

  useEffect(() => {
    async function fetchCollectionProducts() {
      if (isFirstRender.current && initialData && activeHandle === "sports-collection") {
        isFirstRender.current = false;
        return;
      }
      isFirstRender.current = false;

      setLoading(true);
      try {
        const data = await apiFetch(`/api/collection?handle=${encodeURIComponent(activeHandle)}&limit=15`);
        if (data.products) {
          setProducts(data.products);
        } else {
          setProducts([]);
        }
      } catch (error) {
        console.error("Failed to fetch collection products:", error);
        setProducts([]);
      } finally {
        setLoading(false);
      }
    }
    fetchCollectionProducts();
  }, [activeHandle]);

  return (
    <CollectionSection
      title={title}
      subtitle={subtitle}
      tabs={Object.keys(COLLECTION_HANDLE_MAP)}
      page="home"
      colCat="shop all collections"
      colLink="/collections/jewelry"
      onTabChange={(tab) => setActiveTab(tab)}
      loading={loading}
    >
      <CollectionSlider
        products={products.length > 0 ? products : (loading ? [] : null)}
        loading={loading}
        collectionHandle={activeHandle}
        promoClickMeta={{
          creative_name: "collections section homepage",
          location_id: "homepage",
          promo_id: activeTab,
        }}
      />
    </CollectionSection>
  );
}
