"use client";

import React, { useState } from "react";
import Image from "next/image";
import { Play, X, ChevronRight } from "lucide-react";
import { Sheet } from "react-modal-sheet";
import { SizeGuideMobile } from "./SizeGuideMobile";
import { useSelector } from "react-redux";
import { formatSizeLabel } from "@/lib/metal";

// Same look as the desktop pickers in ProductPageClient.
const OPTION_SELECTED = "border-[#B77767] bg-[#FAF7F5]";
const OPTION_IDLE = "border-gray-200 bg-white";
const OPTION_FOCUS = "outline-none focus-visible:ring-2 focus-visible:ring-primary/50 focus-visible:ring-offset-1";

export function ProductCustomizerMobile({
  activeColor,
  activeKarat,
  selectedSize,
  handleGoldSelection,
  handleSizeSelection,
  availableSizes,
  product,
  isColorInStock,
  isSizeInStock,
  nearestStore,
  availableStores,
  availableStoreCount,
  deliveryInfo,
  getStoreDisplayName,
  currentPrice,
  currentComparePrice
}) {
  const [isOpen, setIsOpen] = useState(false);
  const collectionContext = useSelector((state) => state.user.collectionContext);

  const getGoldColor = (metal) => {
    const lowerMetal = metal.toLowerCase();
    if (lowerMetal.includes("yellow") && lowerMetal.includes("white")) {
      return "linear-gradient(to right, #c59922 50%, #dfdfdf 50%)";
    }
    if (lowerMetal.includes("rose") && lowerMetal.includes("white")) {
      return "linear-gradient(to right, #f2b5b5 50%, #dfdfdf 50%)";
    }
    if (lowerMetal.includes("white")) return "linear-gradient(143.06deg, #dfdfdf 29.61%, #f3f3f3 48.83%, #dfdfdf 66.43%)";
    if (lowerMetal.includes("rose")) return "linear-gradient(154.36deg, #f2b5b5 10.36%, #f8dbdb 68.09%)";
    if (lowerMetal.includes("platinum")) return "linear-gradient(154.03deg, #DDDDDD 27.25%, #FFFFFF 47.58%, #DDDDDD 74.61%)";
    return "linear-gradient(147.45deg, #c59922 17.98%, #ead59e 48.14%, #c59922 83.84%)";
  };

  const combinations = [];
  product.variants?.forEach((v) => {
    const karat = v.metafields?.metal_purity || String(v.color || v.title || "").split(" ")[0];
    const metal = v.metafields?.metal_color || String(v.color || v.title || "").split(" ").slice(1).join(" ");
    
    if (karat && metal && !combinations.find((c) => c.karat === karat && c.metal === metal)) {
      combinations.push({ karat, metal });
    }
  });

  const handles = product.collectionHandles || [];
  const isStrict9kt = collectionContext === "9kt-collection" &&
    handles.includes("9kt-collection") &&
    !handles.some(h => h !== "9kt-collection" && h !== "all" && h !== product.type?.toLowerCase() &&
      ["sports-collection", "cotton-candy", "hexa-collection", "solitaire-collection"].includes(h));

  const karatOrder = ["9KT", "14KT", "18KT"];
  const metalOrder = ["Yellow Gold", "Rose Gold", "White Gold"];

  combinations.sort((a, b) => {
    const aKaratVal = parseInt(String(a.karat).replace(/\D/g, ""), 10) || 0;
    const bKaratVal = parseInt(String(b.karat).replace(/\D/g, ""), 10) || 0;

    if (aKaratVal !== bKaratVal) return aKaratVal - bKaratVal;
    
    const aMetalIdx = metalOrder.findIndex(m => a.metal.toLowerCase().includes(m.split(" ")[0].toLowerCase()));
    const bMetalIdx = metalOrder.findIndex(m => b.metal.toLowerCase().includes(m.split(" ")[0].toLowerCase()));
    
    return (aMetalIdx === -1 ? 99 : aMetalIdx) - (bMetalIdx === -1 ? 99 : bMetalIdx);
  });

  // There is something to pick only when more than one metal combination or
  // more than one real size exists. Gates the header, the CTA and the box's
  // click area alike.
  const validSizes = (availableSizes || []).filter(
    (s) => s !== null && s !== undefined && String(s).trim() !== "" && String(s).trim().toLowerCase() !== "null" && String(s).trim().toLowerCase() !== "undefined"
  );
  const hasRealSizes = validSizes.length > 0;
  const hasSizeVariations = validSizes.length > 1;
  const isRing = String(product?.type || product?.productType || "").toLowerCase().includes("ring");
  const showSizeGuide = hasSizeVariations && isRing;

  // Inch sizes are not Indian ring sizes, so they do not take the "IND" suffix.
  const sizeLabel = formatSizeLabel(selectedSize);
  const selectedSizeLabel = /inch/i.test(sizeLabel) ? sizeLabel : `${sizeLabel} IND`;

  const canCustomize = combinations.length > 1 || hasSizeVariations;

  return (
    <div className="space-y-4 mt-4 lg:hidden">
      {canCustomize && (
        <div className="flex justify-between items-center">
          <h3 className="text-sm font-medium text-gray-900 uppercase tracking-wider">
            {hasRealSizes ? "SIZE & CUSTOMIZATION" : "CUSTOMIZATION"}
          </h3>
          {showSizeGuide && (
            <SizeGuideMobile product={product} nearestStore={nearestStore} availableStores={availableStores} availableStoreCount={availableStoreCount} deliveryInfo={deliveryInfo} getStoreDisplayName={getStoreDisplayName}>
              <button className="text-sm font-medium text-[#A67C7C] hover:cursor-pointer">
                Size Guide
              </button>
            </SizeGuideMobile>
          )}
        </div>
      )}

      {/* Clarity shows users tapping the metal/size summary above the CTA and
          expecting the drawer, so the entire box is the hit area rather than
          just the button - padding included. Two things make this safe:
          the handler sits on the box rather than on the CUSTOMIZE button, so a
          keyboard Enter on that button still bubbles up here (one handler, no
          double fire); and <Sheet> is rendered outside this box, because React
          propagates events from a portal up the component tree - a drawer click
          inside this subtree would re-fire setIsOpen(true) and make the close
          button unable to ever close it. */}
      <div
        className={`border border-gray-200 rounded p-3 bg-white${canCustomize ? " cursor-pointer" : ""}`}
        onClick={canCustomize ? () => setIsOpen(true) : undefined}
      >
        <div className="flex items-center justify-center gap-4 mb-4">
          <div className="flex items-center gap-2">
            <div
              className={`w-4 h-4 rounded-full border border-gray-100 shadow-inner`}
              style={{ background: getGoldColor(activeColor) }}
            ></div>
            <span className="text-sm font-medium text-gray-900">
              {activeKarat} {activeColor?.includes("-") ? activeColor.replace(" Gold", "") : activeColor}
            </span>
          </div>
          {hasRealSizes && selectedSize && (
            <>
              <div className="w-px h-4 bg-gray-300"></div>
              <div className="text-sm font-medium text-gray-900">
                Size : {selectedSizeLabel}
              </div>
            </>
          )}
        </div>

        {canCustomize && (
          <button className="w-full py-3 bg-tertiary rounded text-white font-bold text-sm uppercase tracking-widest">
            CUSTOMIZE
          </button>
        )}
      </div>

        <Sheet 
          isOpen={isOpen} 
          onClose={() => setIsOpen(false)}
          detents={[0.9, 0.5]}
        >
          <Sheet.Container>
            <Sheet.Header />
            <Sheet.Content>
              <div className="px-6 pb-8 flex flex-col h-full">
                <div className="flex items-center justify-between pb-2 border-b border-gray-100">
                  <h2 className="text-lg font-semibold text-black">Customize</h2>
                  <button type="button" aria-label="Close" onClick={() => setIsOpen(false)} className="p-2 -mr-2">
                    <X size={20} className="text-gray-700" />
                  </button>
                </div>

                <div className="pt-5 space-y-6 overflow-y-auto flex-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                  <div className="flex items-baseline gap-2">
                    <span className="text-2xl leading-tight font-bold text-black">&#8377;{currentPrice}</span>
                    <span className="text-[1.375rem] leading-tight font-medium text-[#909090] line-through decoration-1">&#8377;{currentComparePrice}</span>
                  </div>
                  {/* Gold Selection */}
                  {combinations.length > 1 && (
                    <div className="space-y-4">
                      <h4 className="text-[0.9375rem] font-semibold text-black">
                        Select Gold Color & Karat:{" "}
                        <span className="text-gray-700 font-medium ml-1">
                          {activeKarat} {activeColor?.includes("-") ? activeColor.replace(" Gold", "") : activeColor}
                        </span>
                      </h4>
                    <div className="grid grid-cols-3 gap-3">
                      {combinations.map(({ karat, metal }) => {
                        const normalize = (s) => String(s || "").toLowerCase().replace(/kt/g, "k").trim();
                        const isActive = normalize(activeColor) === normalize(metal) && normalize(activeKarat) === normalize(karat);

                        return (
                          <button
                            type="button"
                            aria-pressed={isActive}
                            key={`${karat}-${metal}`}
                            onClick={() => handleGoldSelection(metal, karat)}
                            className={`border rounded py-3 px-2 cursor-pointer relative flex flex-col items-center gap-2.5 transition-colors ${OPTION_FOCUS} ${isActive ? OPTION_SELECTED : OPTION_IDLE}`}
                          >
                            {isColorInStock(metal, karat) && (
                              <span className="absolute top-2 left-2 w-1.5 h-1.5 rounded-full bg-[#2DB36F]"><span className="sr-only">In stock</span></span>
                            )}
                            <span
                              className="w-7 h-7 rounded-full ring-1 ring-black/5 shadow-inner"
                              style={{ background: getGoldColor(metal) }}
                              aria-hidden="true"
                            />
                            <span className="text-center leading-tight uppercase flex flex-col gap-1">
                              <span className="text-sm text-black font-semibold">{parseInt(String(karat).replace(/\D/g, ""), 10)}KT</span>
                              <span className={`text-xs font-medium ${isActive ? "text-black" : "text-gray-800"}`}>{metal.includes("-") ? metal.replace(" Gold", "") : metal}</span>
                            </span>
                          </button>
                        );
                      })}
                      </div>
                    </div>
                  )}

                  {/* Ring Size */}
                  {hasRealSizes && (
                      <div className="space-y-4 pb-4">
                        <div className="flex justify-between items-center">
                          <h4 className="text-[0.9375rem] font-semibold text-black">
                            Select {(product.type || product.productType || "").replace(/s$/, "")} Size:{" "}
                            <span className="text-gray-700 font-medium ml-1">
                              {selectedSizeLabel}
                            </span>
                          </h4>
                        </div>

                        <div className={product.type === "Bracelets" ? "grid grid-cols-[repeat(auto-fit,minmax(100px,1fr))] gap-3" : "grid grid-cols-5 gap-3"}> 
                          {availableSizes.map((sizeStr) => {
                            const inStock = isSizeInStock(sizeStr);
                            return (
                              <button
                                key={`size-${sizeStr}`}
                                type="button"
                                aria-pressed={sizeStr === selectedSize}
                                onClick={() => handleSizeSelection(sizeStr)}
                                className={`relative border rounded h-11 px-0.5 flex items-center justify-center text-sm text-black transition-colors ${OPTION_FOCUS} ${
                                  sizeStr === selectedSize
                                    ? `${OPTION_SELECTED} font-semibold`
                                    : `${OPTION_IDLE} font-medium`
                                }`}
                              >
                                {formatSizeLabel(sizeStr)}
                                {inStock && (
                                  <span className="absolute top-1.5 left-1.5 w-1.5 h-1.5 bg-[#2DB36F] rounded-full"><span className="sr-only">In stock</span></span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                        <p className="text-sm text-black font-medium mt-3">Didn&apos;t get the size right? We&apos;ll exchange it.</p>
                      </div>
                    )}
                </div>
                
                <div className="pt-4 pb-2">
                   <button 
                    onClick={() => setIsOpen(false)}
                    className="w-full py-4 bg-primary text-white rounded font-bold text-sm uppercase tracking-widest"
                  >
                    DONE
                  </button>
                </div>
              </div>
            </Sheet.Content>
          </Sheet.Container>
        <Sheet.Backdrop onClick={() => setIsOpen(false)} />
      </Sheet>
    </div>
  );
}
