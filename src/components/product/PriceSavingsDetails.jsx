"use client";

import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { motion } from "framer-motion";
import { IndianRupee, Gem, Search, Palette } from "lucide-react";

export default function PriceSavingsDetails({ priceBreakup, onTabChange }) {
  if (!priceBreakup) return null;

  const comparison = priceBreakup.comparison;

  // The pricing API transposes the two Lucira grades: `clarity.lucira` carries the colour
  // grade (E-F) and `color.lucira` carries the clarity grade (VVS/VS). Only the Lucira side
  // is affected — `clarity.mined` (SI) and `color.mined` (IJ) are keyed correctly — so just
  // those two values are put back on the right rows. Drop this once the API is fixed.
  const clarity = { lucira: comparison?.color?.lucira, mined: comparison?.clarity?.mined };
  const color = { lucira: comparison?.clarity?.lucira, mined: comparison?.color?.mined };

  return (
    <div className="mt-4">
      <div className="bg-[#F9F9F9] rounded-[4px] p-3.5 xl:p-5">
        <Tabs 
          defaultValue="price" 
          className="w-full"
          onValueChange={(value) => onTabChange?.(value)}
        >
          <TabsList className={`grid ${comparison ? 'grid-cols-2' : 'grid-cols-1'} gap-1 bg-white border border-gray-200 p-1 rounded-[4px] mb-5 w-full h-auto!`}>
            <TabsTrigger 
              value="price" 
              className="flex items-center justify-center h-9 px-2 text-[13px] 2xl:text-sm font-medium text-gray-600 hover:text-primary data-[state=active]:bg-primary data-[state=active]:text-white data-[state=active]:font-semibold shadow-none! rounded-[3px] transition-colors cursor-pointer"
            >
              Price Breakup
            </TabsTrigger>
            {comparison && (
              <TabsTrigger
                value="comparison" 
                className="flex items-center justify-center h-9 px-2 text-[13px] 2xl:text-sm font-medium text-gray-600 hover:text-primary data-[state=active]:bg-primary data-[state=active]:text-white data-[state=active]:font-semibold shadow-none! rounded-[3px] transition-colors cursor-pointer"
              >
                Price Comparison
              </TabsTrigger>
            )}
          </TabsList>

          <TabsContent value="price" className="mt-0 outline-none">
            <motion.div
              initial={{ opacity: 0, y: 5 }}
              animate={{ opacity: 1, y: 0 }}
              className="space-y-3"
            >
              {priceBreakup.price?.map((item, index) => (
                <PriceRow 
                  key={index} 
                  label={item.label} 
                  value={item.value} 
                  oldValue={item.oldValue} 
                  discount={item.discount}
                />
              ))}
              
              <div className="flex justify-between items-center pt-4 border-t border-gray-200 mt-2">
                <span className="text-[15px] 2xl:text-base font-semibold text-black">Total</span>
                <span className="text-[15px] 2xl:text-base font-bold text-black tabular-nums">{priceBreakup.grand_total}</span>
              </div>
            </motion.div>
          </TabsContent>

          {comparison && (
            <TabsContent value="comparison" className="mt-0 outline-none">
              <motion.div
                initial={{ opacity: 0, y: 5 }}
                animate={{ opacity: 1, y: 0 }}
              >
                <div className="grid grid-cols-[1.15fr_1fr_1fr] text-[13px] 2xl:text-sm leading-normal tabular-nums">
                  
                  {/* Column 1: Labels */}
                  <div className="flex flex-col space-y-4">
                    <div className="font-medium text-gray-700 leading-snug border-b border-gray-200 pb-3">Diamond<br/>Comparison</div>
                    <div className="flex items-center gap-2 font-medium text-gray-700"><IndianRupee size={14} className="text-gray-500" /><span>Price</span></div>
                    <div className="flex items-center gap-2 font-medium text-gray-700"><Gem size={14} className="text-gray-500" /><span>Carat</span></div>
                    <div className="flex items-center gap-2 font-medium text-gray-700"><Search size={14} className="text-gray-500" /><span>Clarity</span></div>
                    <div className="flex items-center gap-2 font-medium text-gray-700"><Palette size={14} className="text-gray-500" /><span>Color</span></div>
                    <div className="font-semibold text-black pt-4 mt-2 border-t border-gray-200">Total Saving</div>
                  </div>

                  {/* Column 2: Lucira Grown */}
                  <div className="flex flex-col space-y-4">
                    <div className="font-semibold text-black leading-snug border-b border-gray-200 pb-3">Lucira Grown<br/>Diamond</div>
                    <div className="font-semibold text-black">{comparison?.price?.lucira}</div>
                    <div className="font-semibold text-black">{comparison?.carat}</div>
                    <div className="font-semibold text-black">{clarity.lucira}</div>
                    <div className="font-semibold text-black">{color.lucira}</div>
                    <div className="font-bold text-[#189351] pt-4 mt-2 border-t border-gray-200">{comparison?.savings}</div>
                  </div>

                  {/* Column 3: Mined Diamond */}
                  <div className="flex flex-col space-y-4">
                    <div className="font-medium text-gray-700 leading-snug border-b border-gray-200 pb-3">Mined<br/>Diamond</div>
                    <div className="font-medium text-gray-700">{comparison?.price?.mined}</div>
                    <div className="font-medium text-gray-700">{comparison?.carat}</div>
                    <div className="font-medium text-gray-700">{clarity.mined}</div>
                    <div className="font-medium text-gray-700">{color.mined}</div>
                    <div className="font-semibold text-red-500 pt-4 mt-2 border-t border-gray-200">₹0</div>
                  </div>

                </div>
              </motion.div>
            </TabsContent>
          )}
        </Tabs>
      </div>
      
    </div>
  );
}

function PriceRow({ label, value, oldValue, discount }) {
  const isFree = value === 'FREE';

  return (
    <div className="flex justify-between items-center text-[13px] 2xl:text-sm leading-normal pb-1 gap-3">
      <div className="flex items-center gap-2">
        <span className="text-gray-700 font-medium">{label}</span>
        {discount && (
          <span className="bg-[#ECF7F2] text-[#189351] text-[11px] font-semibold px-1.5 py-0.5 rounded-[4px] whitespace-nowrap uppercase">
            {discount}
          </span>
        )}
      </div>
      <div className="flex items-baseline gap-2 shrink-0 tabular-nums">
        {oldValue && (
          <span className="text-[12px] 2xl:text-[13px] font-medium text-[#909090] line-through">{oldValue}</span>
        )}
        <span className={`font-semibold ${isFree ? 'text-[#189351]' : 'text-black'}`}>{value}</span>
      </div>
    </div>
  );
}
