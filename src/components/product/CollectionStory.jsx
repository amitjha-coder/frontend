"use client";

import { useEffect, useRef } from "react";

/**
 * Video + text section for the products of one collection, managed in
 * Dashboard → Collection Story. Same layout as OnTheMoveStory.
 */
export default function CollectionStory({ story }) {
  const videoRef = useRef(null);

  // The file is several MB: download it only when the section is near the
  // screen, and pause it while it is out of view.
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) video.play().catch(() => {}); // autoplay can be blocked, e.g. in low-power mode
        else video.pause();
      },
      { rootMargin: "200px" }
    );
    observer.observe(video);
    return () => observer.disconnect();
  }, [story.video]);

  return (
    <section className="w-full pt-10 md:py-20 bg-white overflow-hidden">
      <div className="max-w-480 mx-auto px-5 md:px-17 min-[1440px]:px-17 grid lg:grid-cols-[50%_50%] gap-10 md:gap-12 items-center">
        <div className="relative w-full h-[400px] rounded-xl overflow-hidden bg-gray-100">
          <video
            ref={videoRef}
            src={story.video}
            className="w-full h-full object-cover"
            aria-label={story.heading}
            muted
            loop
            playsInline
            preload="none"
          />
        </div>

        <div className="max-w-[500px] space-y-6 md:space-y-8">
          <div className="space-y-2 md:space-y-3">
            {story.eyebrow && (
              <p className="text-12px md:text-14px font-semibold uppercase tracking-[0.2em] text-tertiary">
                {story.eyebrow}
              </p>
            )}
            <h2 className="text-28px md:text-42px font-bold leading-tight text-black">
              {story.heading}
            </h2>
          </div>

          <div className="space-y-4">
            {story.body.split(/\n+/).map((paragraph, i) => (
              <p key={i} className="text-15px md:text-18px text-gray-700 leading-relaxed font-figtree">
                {paragraph}
              </p>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
