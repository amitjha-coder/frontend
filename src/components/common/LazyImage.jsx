"use client";

import React, { useState, useEffect, useRef } from "react";
import Image from "next/image";
import shopifyLoader from "@/utils/shopifyLoader";

const LazyImage = ({ src, alt, className, fill, width, height, priority, sizes, ...props }) => {
  const [loaded, setLoaded] = useState(false);
  // Priority images (the PDP hero) render on the very first pass so the browser
  // can start the download before any effect runs.
  const [isInView, setIsInView] = useState(!!priority);
  const containerRef = useRef(null);

  const isShopify = String(src).includes("cdn.shopify.com") || String(src).includes("myshopify.com");

  useEffect(() => {
    // If priority is set, load immediately
    if (priority) {
      setIsInView(true);
      return;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setIsInView(true);
          observer.disconnect(); // Once in view, we keep it loaded
        }
      },
      { 
        rootMargin: "200px", // Start loading 200px before it enters viewport for better UX
        threshold: 0.01 
      }
    );

    if (containerRef.current) {
      observer.observe(containerRef.current);
    }

    return () => {
      observer.disconnect();
    };
  }, [priority]);

  return (
    <div 
      ref={containerRef}
      className={`relative overflow-hidden ${fill ? "w-full h-full" : "inline-block"}`}
      style={!fill && !width ? { minWidth: '1px', minHeight: '1px' } : {}}
    >
      {(!loaded || !isInView) && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#fafafa] z-[5]">
          <Image 
            src="https://cdn.shopify.com/s/files/1/0739/8516/3482/files/loader.gif" 
            alt="Loading..." 
            width={24} 
            height={24} 
            className="object-contain" 
            unoptimized
          />
        </div>
      )}
      
      {isInView && Boolean(src) && (
        <Image
          src={src}
          alt={alt || "Lucira Image"}
          fill={fill}
          width={width}
          height={height}
          priority={priority}
          sizes={sizes}
          loader={isShopify ? shopifyLoader : undefined}
          onLoad={() => setLoaded(true)}
          className={`${className} transition-opacity duration-500 ${
            loaded ? "opacity-100" : "opacity-0"
          }`}
          {...props}
        />
      )}
    </div>
  );
};

export default LazyImage;
