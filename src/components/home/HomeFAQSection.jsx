"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import Image from "next/image";
import shopifyLoader from "@/utils/shopifyLoader";

import { HOME_FAQ_ITEMS as FAQ_ITEMS } from "./homeFaqItems";

// `title` and `items` default to the homepage copy above, so another page can
// reuse this exact section with its own questions — see
// /pages/book-an-appointment.
export default function HomeFAQSection({
  title = "Your Questions Answered",
  subtitle,
  items = FAQ_ITEMS,
}) {
  const [openIndex, setOpenIndex] = useState(0);

  return (

    <section className="w-full py-12 bg-gray-50">

      <div className="max-w-480 mx-auto px-5 md:px-17 min-[1440px]:px-17 grid lg:grid-cols-[1fr_480px] gap-16">

        {/* LEFT FAQ */}

        <div>

          <h2 className={`text-28px font-bold text-black ${subtitle ? "mb-2" : "mb-6"}`}>
            {title}
          </h2>
          {subtitle && (
            <p className="text-black font-normal md:text-base text-sm leading-[1.4] tracking-normal mb-6">
              {subtitle}
            </p>
          )}

          <div className="w-full">

            {items.map((faq, index) => {
              const isOpen = openIndex === index;

              return (
                <div key={faq.id} className="border-b py-6">

                  <button
                    onClick={() =>
                      setOpenIndex(isOpen ? -1 : index)
                    }
                    className="flex items-center justify-between w-full text-left"
                  >
                    <span className="font-semibold text-base">
                      {faq.question}
                    </span>

                    <span className="text-xl">
                      {isOpen ? "-" : "+"}
                    </span>
                  </button>

                  <AnimatePresence>

                    {isOpen && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{
                          height: "auto",
                          opacity: 1,
                        }}
                        exit={{
                          height: 0,
                          opacity: 0,
                        }}
                        transition={{ duration: 0.25 }}
                        className="overflow-hidden"
                      >
                        <div
                          className="text-sm leading-relaxed mt-4 max-w-full [&>p]:mb-2 last:[&>p]:mb-0"
                          dangerouslySetInnerHTML={{ __html: faq.answer }}
                        />
                      </motion.div>
                    )}

                  </AnimatePresence>

                </div>
              );
            })}

          </div>

        </div>

        {/* RIGHT IMAGE */}

        <div className="relative w-full min-h-132 hidden lg:block rounded-lg overflow-hidden bg-gray-200">

          <Image loader={shopifyLoader}
            src="https://cdn.shopify.com/s/files/1/0739/8516/3482/files/FAQ_side_img_1.png"
            alt="FAQ"
            fill
            className="object-cover"
          />


        </div>

      </div>

    </section>
  );
}
