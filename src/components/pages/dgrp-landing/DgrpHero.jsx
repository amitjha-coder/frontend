import HeroSliderImage from "@/components/home/HeroSliderImage";
import { DGRP_BANNERS } from "./content";

// Full-width image banner: the homepage hero component at the homepage size
// (desktop 1920 x 823, mobile 1080 x 1350). Until the banner images are added in
// content.js, a text hero fills the same frame so the page never opens blank.
export default function DgrpHero() {
  const banners = DGRP_BANNERS.filter((b) => b.desktopImage);
  if (banners.length > 0) {
    return <HeroSliderImage initialData={banners} surface="double-gold-rate-protection" />;
  }

  return (
    <section className="w-full bg-[#FBF1EE]">
      <div className="container-main flex aspect-[1080/1350] md:aspect-[1920/823] flex-col items-center justify-center text-center">
        <p className="text-xs md:text-sm uppercase tracking-[0.2em] text-primary">Lucira Jewelry</p>
        <h1 className="mt-3 text-3xl md:text-5xl lg:text-6xl font-extrabold font-abhaya text-black">
          Double Gold Rate Protection
        </h1>
        <p className="mt-3 md:mt-4 max-w-xl text-sm md:text-lg text-zinc-700">
          Lock today&apos;s gold rate with just 10%. Pay the rest in easy installments, with no interest.
        </p>
        <div className="mt-6 md:mt-8 flex flex-wrap justify-center gap-3">
          <a
            href="/collections/dgrp-collection"
            className="rounded-sm bg-primary px-6 py-3 text-xs md:text-sm font-bold uppercase text-white transition-colors hover:bg-[#4A3934]"
          >
            Explore Pieces
          </a>
          <a
            href="#how-it-works"
            className="rounded-sm border border-primary px-6 py-3 text-xs md:text-sm font-bold uppercase text-primary transition-colors hover:bg-white"
          >
            How it Works
          </a>
        </div>
      </div>
    </section>
  );
}
