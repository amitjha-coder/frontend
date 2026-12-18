"use client";

import Image from "next/image";
import { ShieldCheck, Lock, Wallet, BadgePercent } from "lucide-react";
import shopifyLoader from "@/utils/shopifyLoader";
import { BENEFITS, DGRP_IMAGES } from "./content";

const ICONS = { shield: ShieldCheck, lock: Lock, wallet: Wallet, percent: BadgePercent };

export default function BenefitsSection() {
  return (
    <section className="w-full bg-white py-10 md:py-16">
      <div className="container-main">
        <div className="text-center">
          <h2 className="text-2xl lg:text-4xl font-extrabold font-abhaya text-black mb-1">{BENEFITS.title}</h2>
          <p className="text-sm md:text-base text-zinc-600">{BENEFITS.subtitle}</p>
        </div>

        <div className="mt-8 md:mt-10 grid grid-cols-2 lg:grid-cols-3 gap-3 md:gap-4">
          {/* Free gift: full width on mobile, a tall first column on desktop */}
          <div className="col-span-2 lg:col-span-1 lg:row-span-2 flex flex-col items-center justify-end rounded-sm bg-[#F0F0F0] px-5 pt-6 pb-6 md:pb-8 text-center">
            <div className="relative w-28 md:w-40 aspect-[864/1008]">
              <Image
                loader={shopifyLoader}
                src={DGRP_IMAGES.pendant}
                alt={BENEFITS.gift.title}
                fill
                sizes="160px"
                className="object-contain"
              />
            </div>
            <h3 className="mt-4 text-lg md:text-xl font-medium text-black">{BENEFITS.gift.title}</h3>
            <p className="mt-1 text-xs md:text-sm text-zinc-600">{BENEFITS.gift.text}</p>
          </div>

          {BENEFITS.items.map((item) => {
            const Icon = ICONS[item.icon] || ShieldCheck;
            return (
              <div key={item.title} className="flex flex-col rounded-sm bg-[#F0F0F0] p-4 md:p-6">
                <span className="flex h-10 w-10 md:h-11 md:w-11 items-center justify-center rounded-full bg-white">
                  <Icon size={20} strokeWidth={1.5} className="text-primary" aria-hidden="true" />
                </span>
                <h3 className="mt-6 md:mt-10 text-base md:text-xl font-medium text-black">{item.title}</h3>
                <p className="mt-1 text-xs md:text-sm text-zinc-600">{item.text}</p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}