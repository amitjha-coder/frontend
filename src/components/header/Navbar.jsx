"use client";

import { useState, useRef, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import Link from "next/link";
import Image from "next/image";
import { useSitePathname } from "@/hooks/useSitePathname";
import { ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { withMenuExtras, withDesktopNecklaces, withDesktopBracelets, chunkQuickLinks } from "@/lib/menuTransform";
import { pushPromoClick } from "@/lib/gtm";

export default function Navbar({ hideTop, menuData }) {
  const MEGA_MENU = useMemo(() => {
    // menuData arrives already transformed by getHeaderMenu() on the server.
    // Desktop only: "9KT Collection" reads "9KT", and the More Jewelry
    // Necklaces column becomes its own Necklaces tab after Earrings.
    const menus = withDesktopNecklaces(Array.isArray(menuData) ? menuData : []);
    
    // withDesktopBracelets runs last so it sees the Bracelets column with the
    // sheet's extras already appended by withMenuExtras.
    return withDesktopBracelets(withMenuExtras(menus.map(menu => {
      const label = (menu.label || menu.title || '').toLowerCase();
      
      if (label.includes('more jewelry') || label.includes('more jewellery')) {
        let goldBracelets = null;

        // First find the items in PLAIN GOLD column
        menu.columns?.forEach(col => {
          if ((col.title || '').toLowerCase().includes('plain gold')) {
            col.items?.forEach(item => {
              if (item.label === 'Gold Bracelets') goldBracelets = item;
            });
          }
        });

        const newCols = menu.columns?.map(col => {
          const colTitle = (col.title || '').toLowerCase();
          
          if (colTitle.includes('others')) {
            const kidsIcon = 'https://cdn.shopify.com/s/files/1/0739/8516/3482/files/Kid_s_collection_icon_b4d16249-d495-4f33-a0e4-b80538fcbf7d.png?v=1789973143';
            const items = (col.items || []).map(i =>
              i.label === 'Kids Collection' ? { ...i, menuIcon: kidsIcon } : i
            );
            if (!items.find(i => i.label === 'Kids Collection')) {
              items.push({
                label: 'Kids Collection',
                href: '/collections/kids-collection',
                menuIcon: kidsIcon
              });
            }
            return { ...col, items };
          }

          if (colTitle === 'bracelets') {
            let items = (col.items || []).map(i =>
              i.label === 'Chain Bracelets'
                ? { ...i, menuIcon: 'https://cdn.shopify.com/s/files/1/0739/8516/3482/files/Chain_Bracelets.png?v=1787823937' }
                : i
            );
            if (goldBracelets && !items.find(i => i.label === 'Gold Bracelets')) {
              items = [...items, goldBracelets];
            }
            return { ...col, items };
          }
          
          return col;
        });
        
        return { ...menu, columns: newCols };
      }
      
      return menu;
    })));
  }, [menuData]);
  const [activeMenu, setActiveMenu] = useState(null);
  const pathname = useSitePathname(); // homepage is "/" on the server too (Vercel reports "/index")
  const timeoutRef = useRef(null);

  const handleEnter = (index) => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    if (activeMenu !== null) {
      setActiveMenu(index);
    } else {
      timeoutRef.current = setTimeout(() => {
        setActiveMenu(index);
      }, 150);
    }
  };

  const handleLeave = () => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    timeoutRef.current = setTimeout(() => {
      setActiveMenu(null);
    }, 150);
  };

  const closeMenu = () => {
    clearTimeout(timeoutRef.current);
    setActiveMenu(null);
  };

  const hasDropdown = (menu) =>
    menu.type === "mega" || menu.type === "image-grid";

  const activeMenuPath = [...MEGA_MENU]
    .filter(
      (menu) => {
        const href = menu.href;
        if (!href || href === "#") return false;
        if (href === "/" && pathname === "/") return true;
        if (href !== "/" && pathname.startsWith(href + "/")) return true;
        return pathname === href;
      }
    )
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;

  const currentActiveHref =
    pathname === "/"
      ? "/"
      : pathname === activeMenuPath
      ? activeMenuPath
      : MEGA_MENU.find((m) => m.href === pathname)?.href ||
        activeMenuPath;

  return (
    <nav className="relative bg-white border-b border-gray-100 z-[90]">
      <div className="container-main relative flex items-center min-h-[40px]">
        {/* Sticky Logo - Absolute positioned to align with main logo */}
        <div className="absolute left-4 lg:left-17 top-1/2 -translate-y-1/2">
          <motion.div
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{
              opacity: hideTop ? 1 : 0,
              scale: hideTop ? 1 : 0.8,
            }}
            transition={{ duration: 0.2, ease: "easeInOut" }}
            className={cn(
              "overflow-hidden flex-shrink-0",
              hideTop ? "pointer-events-auto" : "pointer-events-none"
            )}
          >
            <Link href="/" prefetch={false} className="block">
              <Image
                src="https://cdn.shopify.com/s/files/1/0739/8516/3482/files/dark_brown_Logo_icon_2.svg?v=1777366090"
                alt="Lucira Jewelry"
                width={40}
                height={40}
                className="w-8 h-8 lg:w-9 lg:h-9 object-contain"
                unoptimized={true}
              />
            </Link>

          </motion.div>
        </div>

        {/* Navigation Menu - centred between the viewport's left edge and
            the OFFERS pill (both spacers reach through the container padding,
            as the pill does). The two flex spacers split the free space
            equally, so the gap left of the first item matches the gap between
            the last item and OFFERS; the left spacer's min-width keeps the
            list clear of the sticky logo that fades in on scroll (logo at
            left-17 + w-9 = 6.5rem, plus 1rem breathing room). */}
        <div aria-hidden className="flex-1 -ml-4 lg:-ml-17 min-w-14 lg:min-w-[7.5rem]" />
        <ul className="flex items-center shrink-0 lg:text-xs xl:text-sm uppercase transition-all duration-300 gap-3.5 xl:gap-6 2xl:gap-8">
          {MEGA_MENU.map((menu, index) => {
            const isActive =
              pathname === menu.href ||
              currentActiveHref === menu.href;

            const isHovered = activeMenu === index;

            const isClickable = menu.href && menu.href !== "#";

            return (
              <li
                key={menu.label}
                onMouseEnter={() => handleEnter(index)}
                onMouseLeave={handleLeave}
                className="relative"
              >
                {isClickable ? (
                  <Link
                    href={menu.href}
                    prefetch={false}
                    onClick={closeMenu}
                    className={cn(
                      "block py-4 tracking-normal transition-all duration-200 uppercase text-sm leading-none font-medium font-figtree",
                      isActive || isHovered
                        ? "text-primary"
                        : "text-gray-900 hover:text-primary",
                      isActive ? "font-semibold" : "font-medium"
                    )}
                  >
                    {menu.label}
                  </Link>
                ) : (
                  <span
                    className={cn(
                      "block py-4 tracking-normal transition-all duration-200 uppercase text-sm leading-none font-medium font-figtree cursor-default",
                      isActive || isHovered
                        ? "text-primary"
                        : "text-gray-900",
                      isActive ? "font-semibold" : "font-medium"
                    )}
                  >
                    {menu.label}
                  </span>
                )}

                {/* Underline */}
                {(isHovered || (isActive && activeMenu === null)) && (
                  <motion.div
                    layoutId="nav-underline"
                    className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary"
                    transition={{ type: "spring", stiffness: 380, damping: 30 }}
                  />
                )}
              </li>
            );
          })}
        </ul>
        <div aria-hidden className="flex-1" />

        {/* % OFFERS Navigation Item - in flow, pulled through the container
            padding so it still touches the right edge with radius 2 & 3 = 0 */}
        <div className="flex items-center shrink-0 -mr-4 lg:-mr-17">
          <Link
            href="/pages/offers"
            prefetch={false}
            onClick={() => {
              closeMenu();
              try {
                pushPromoClick({
                  creative_name: "Navbar Offers Link",
                  location_id: pathname === "/" ? "homepage" : pathname.startsWith("/products/") ? "pdp" : pathname.startsWith("/collections/") ? "plp" : "internal page",
                  promo_id: "pages_offers",
                  promo_name: "Navbar % Offers",
                });
              } catch (e) {
                // ignore
              }
            }}
            className={cn(
              "group relative inline-flex items-center gap-1.5 xl:gap-2 pl-3.5 pr-4 xl:pl-4 xl:pr-5 py-1.5 xl:py-2 rounded-l-full rounded-r-none border border-r-0 border-transparent hover:border-[#B77767] bg-[#FFEFE9] hover:bg-[#FFECE4] transition-all duration-200 select-none shadow-2xs hover:shadow-xs"
            )}
            style={{
              borderTopRightRadius: 0,
              borderBottomRightRadius: 0,
            }}
            aria-label="Exclusive Offers"
          >
            {/* The % Badge */}
            <span
              className="w-4.5 h-4.5 xl:w-5 xl:h-5 rounded-full bg-[#B77767] text-white flex items-center justify-center text-[10px] xl:text-[11px] font-bold leading-none shrink-0 shadow-2xs group-hover:scale-105 transition-transform"
            >
              %
            </span>

            {/* Offers Text */}
            <span className="font-figtree text-xs xl:text-sm font-bold uppercase tracking-wider text-[#5A413F] group-hover:text-[#463230] leading-none">
              OFFERS
            </span>
          </Link>
        </div>
      </div>

      <AnimatePresence>
        {activeMenu !== null &&
          hasDropdown(MEGA_MENU[activeMenu]) && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 10 }}
              transition={{ duration: 0.2 }}
              onMouseEnter={() => handleEnter(activeMenu)}
              onMouseLeave={handleLeave}
              className="absolute left-0 top-full w-full bg-white shadow-xl z-50 border-t border-gray-200"
            >
            <div className="container-main mx-auto py-8">
              {(() => {
                const menu = MEGA_MENU[activeMenu];

                const baseCols = menu.columns?.length || 0;
                const hasFeaturedItems = menu.featured?.items?.length > 0 || (Array.isArray(menu.featured) && menu.featured.length > 0);
                const featuredCol = hasFeaturedItems ? 1 : 0;
                const cardCols = menu.cards?.length || 0;

                const isImageOnly =
                  menu.type === "image-grid" ||
                  (baseCols === 0 && cardCols > 0);

                let gridTemplate;

                if (isImageOnly) {
                  const totalCols = baseCols + (menu.featured ? 1 : 0) + cardCols || 1;
                  gridTemplate = `repeat(${totalCols}, minmax(0, 1fr))`;
                } else {
                  // Dynamically calculate weights for each column
                  const weights = [];
                  
                  if (hasFeaturedItems) weights.push(1.2); 

                  menu.columns?.forEach(col => {
                    const title = col.title?.toLowerCase();
                    const isByStyle = title.includes("style");
                    const isGrid = isByStyle || !!col.gridCols;
                    weights.push(isGrid ? (col.gridCols === 3 ? 3.3 : 2.2) : 1); 
                  });

                  for (let i = 0; i < cardCols; i++) {
                    weights.push(1.5); 
                  }

                  gridTemplate = weights.map(w => `minmax(0, ${w}fr)`).join(" ");
                }

                /* IMAGE GRID */
                if (isImageOnly) {
                  const allItems = menu.items || menu.cards || [];
                  const quickLinks = (menu.quickLinks || []).filter((q) => !q.mobileOnly);
                  // Collections whose quick-link tile is desktop-only replace
                  // their big image card here (Cotton Candy, Hexa).
                  const items = quickLinks.length
                    ? allItems.filter(
                        (it) => !quickLinks.some((q) => q.desktopOnly && q.href === it.href)
                      )
                    : allItems;
                  // Consecutive 2x4 blocks, each its own grid column.
                  const quickLinkGroups = chunkQuickLinks(quickLinks);
                  const imageGridTemplate = quickLinks.length
                    ? `repeat(${items.length}, minmax(0, 1fr)) repeat(${quickLinkGroups.length}, minmax(0, 1.15fr))`
                    : gridTemplate;
                  return (
                    <div
                      className="grid gap-x-6"
                      style={{ gridTemplateColumns: imageGridTemplate }}
                    >
                      {items.map((item, i) => (
                        <Link
                          key={i}
                          href={item.href || "#"}
                          prefetch={false}
                          onClick={closeMenu}
                          className="group relative block overflow-hidden rounded-md"
                        >
                          <div className="relative aspect-[4/4] w-full overflow-hidden rounded-md bg-zinc-100">
                            <Image
                              src={item.image}
                              alt={item.title}
                              fill
                              priority={true}
                              unoptimized={item.image?.includes("cdn.shopify.com")}
                              className="object-cover transition duration-500 group-hover:scale-105"
                            />
                            <div className="absolute inset-0 bg-linear-to-t from-black/70 via-black/20 to-transparent" />
                          </div>

                          <div className="absolute bottom-4 left-4 right-12 text-white">
                            <p className="text-lg font-semibold">
                              {item.title}
                            </p>
                            <p className="text-xs mt-1 opacity-90 w-[90%]">
                              {item.subtitle || item.description}
                            </p>
                          </div>

                          <div className="absolute bottom-4 right-4">
                            <div className="flex lg:w-8 lg:h-8 xl:h-10 xl:w-10 items-center justify-center rounded-full border border-white text-white group-hover:bg-white group-hover:text-black">
                              <ArrowRight size={18} />
                            </div>
                          </div>
                        </Link>
                      ))}

                      {quickLinkGroups.map((group, g) => (
                        <div key={g} className="grid grid-cols-2 auto-rows-fr gap-3">
                          {group.map((link, i) => (
                            <Link
                              key={link.href || i}
                              href={link.href || "#"}
                              prefetch={false}
                              onClick={closeMenu}
                              className="flex items-center gap-2.5 rounded-lg bg-[#F8F8F8] px-3 py-2.5 hover:bg-[#F0EBE7] transition-colors"
                            >
                              <span className="relative h-10 w-10 shrink-0 overflow-hidden rounded-full">
                                <Image
                                  src={link.image}
                                  alt={link.label}
                                  fill
                                  unoptimized={link.image?.includes("cdn.shopify.com")}
                                  className={link.fit === "cover" ? "object-cover" : "object-contain"}
                                />
                              </span>
                              <span className="text-sm font-medium text-zinc-900 leading-snug">
                                {link.label}
                              </span>
                            </Link>
                          ))}
                        </div>
                      ))}
                    </div>
                  );
                }

                /* MEGA MENU */
                const featuredIn = menu.featured?.featuredIn || menu.featuredIn;

                return (
                  <div className="flex flex-col">
                    <div
                      className="grid gap-x-4"
                      style={{ gridTemplateColumns: gridTemplate }}
                    >
                      {/* FEATURED */}
                      {hasFeaturedItems && (
                        <div className="pr-6 border-r border-zinc-100 min-h-[250px]">
                          <h4 className="mb-6 font-figtree font-semibold text-base leading-none text-black uppercase">
                            {menu.featured.title || "Featured"}
                          </h4>
                          <ul className="space-y-4">
                            {(menu.featured.items || (Array.isArray(menu.featured) ? menu.featured : [])).map((item, i) => (
                              <li key={i}>
                                <Link href={item.href || "#"} prefetch={false} onClick={closeMenu} className="group block">
                                  <span className="text-base font-medium text-zinc-900 group-hover:text-primary transition-colors">{item.label}</span>
                                </Link>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {/* TEXT COLUMNS (RESTORED ICON LOGIC) */}
                      {menu.columns?.map((col, i) => {
                        const title = col.title?.toLowerCase();
                        const isByStyle = title.includes("style");
                        const isByShape = title.includes("shape");
                        const isGridCol = isByStyle || !!col.gridCols; // Style, or any column given gridCols (More Jewelry > Bracelets)

                        return (
                          <div key={i} className={cn(isGridCol && "col-span-1")}>
                            <h4 className="mb-6 font-figtree font-semibold text-base leading-none text-black uppercase">
                              {col.title}
                            </h4>

                            <ul className={cn(
                              "text-[13px] font-medium text-zinc-500",
                              isGridCol ? cn("grid gap-x-8 gap-y-4", col.gridCols === 3 ? "grid-cols-3" : "grid-cols-2") : "space-y-5"
                            )}>
                              {col.items.map((item, j) => {
                                const isArticle = item.href?.includes("/blogs/") || item.href?.includes("/pages/");
                                return (
                                  <li key={j} className={cn(
                                    "hover:text-black transition-colors",
                                    !isArticle && (col.type === "metal" || item.menuIcon || item.megaMenuImage || (col.type === "icon" && item.icon)) && 
                                    !col.title?.toLowerCase().includes("material") && 
                                    !col.title?.toLowerCase().includes("metal")
                                      ? "lg:mb-0"
                                      : ""
                                  )}>
                                    <Link
                                      href={item.href || "#"}
                                      prefetch={false}
                                      onClick={closeMenu}
                                      className={cn(
                                        "flex items-center gap-3 group",
                                        isArticle && "py-0.5"
                                      )}
                                    >
                                      {/* ✅ METAL SWATCH */}
                                      {col.type === "metal" && !item.menuIcon ? (
                                        <span
                                          className={`w-6 h-6 rounded-full border border-zinc-200 ${
                                            item.label.toLowerCase().includes("yellow")
                                              ? "bg-[linear-gradient(147.45deg,_#C59922_17.98%,_#EAD59E_48.14%,_#C59922_83.84%)]"
                                              : item.label.toLowerCase().includes("rose")
                                              ? "bg-[linear-gradient(154.36deg,_#F2B5B5_10.36%,_#F8DBDB_68.09%)]"
                                              : item.label.toLowerCase().includes("platinum")
                                              ? "bg-[linear-gradient(154.03deg,_#DFDFDF_27.25%,_#F3F3F3_85.19%)]"
                                              : item.label.toLowerCase().includes("white")
                                              ? "bg-[linear-gradient(143.06deg,_#DFDFDF_29.61%,_#F3F3F3_48.83%,_#DFDFDF_66.43%)]"
                                              : "bg-[#ddd]"
                                          }`}
                                        />
                                      ) : (!isArticle && (item.menuIcon || item.megaMenuImage || (col.type === "icon" && item.icon))) ? (
                                        <div className={cn(
                                          "relative shrink-0 flex items-center justify-center overflow-hidden transition-all",
                                          col.type === "metal" ? "h-6 w-6 border border-zinc-200" : isByShape ? "h-12 w-12" : "h-16 w-16",
                                          "rounded-full"
                                        )}>
                                          <Image
                                            src={item.menuIcon || item.megaMenuImage || item.icon}
                                            alt={item.label}
                                            fill
                                            priority={j < 6}
                                            unoptimized={String(item.menuIcon || item.megaMenuImage || item.icon).includes("cdn.shopify.com")}
                                            className={cn(col.type === "metal" ? "object-cover" : "object-contain p-1", "transition-opacity duration-300")}
                                          />
                                        </div>
                                      ) : null}

                                      <span className="text-base font-medium text-zinc-900 group-hover:text-primary transition-colors">{item.label}</span>
                                    </Link>
                                  </li>
                                );
                              })}
                            </ul>
                          </div>
                        );
                      })}

                      {/* CARDS (UNCHANGED UI) */}
                      {menu.cards?.map((card, i) => (
                        <div key={i} className="col-span-1">
                          <Link
                            href={card.href || "#"}
                            prefetch={false}
                            onClick={closeMenu}
                            className="group relative block"
                          >
                            <div className="relative aspect-square overflow-hidden rounded-md bg-zinc-100">
                              <Image
                                src={card.image}
                                alt={card.title}
                                fill
                                priority={true}
                                unoptimized={card.image?.includes("cdn.shopify.com")}
                                className="object-cover transition-opacity duration-300"
                              />
                              <div className="absolute inset-0 bg-linear-to-t from-black/70 via-black/20 to-transparent" />
                            </div>

                            <div className="absolute bottom-4 left-4 text-white">
                              <p className="text-lg font-semibold">{card.title}</p>
                              <p className="text-sm opacity-90">{card.subtitle}</p>
                            </div>

                            <div className="absolute bottom-4 right-4">
                              <div className="flex lg:h-8 lg:w-8 xl:h-10 xl:w-10 items-center justify-center rounded-full border border-white text-white group-hover:bg-white group-hover:text-black">
                                <ArrowRight size={18} />
                              </div>
                            </div>
                          </Link>
                        </div>
                      ))}
                    </div>

                    {/* FEATURED IN BOTTOM STRIP */}
                    {featuredIn && (
                      <div className="mt-10 pt-8 border-t border-zinc-100">
                        <div className="flex items-center gap-8">
                          <h4 className="font-figtree font-semibold text-sm leading-none text-zinc-400 uppercase tracking-widest shrink-0">
                            {featuredIn.title}
                          </h4>
                          <div className="flex flex-wrap items-center gap-x-10 gap-y-4">
                            {featuredIn.items.map((item, i) => (
                              <Link key={i} href={item.href || "#"} prefetch={false} onClick={closeMenu} className="flex items-center gap-3 group">
                                {item.icon && (
                                  <div className="relative h-10 w-10 rounded-full bg-zinc-50 flex items-center justify-center overflow-hidden border border-transparent group-hover:border-primary transition-all">
                                    <Image 
                                      src={item.icon} 
                                      alt={item.label} 
                                      fill 
                                      unoptimized={item.icon?.includes("cdn.shopify.com")}
                                      className="object-contain p-2" 
                                    />
                                  </div>
                                )}
                                <span className="text-sm text-zinc-600 font-semibold group-hover:text-primary uppercase transition-colors whitespace-nowrap tracking-wide">
                                  {item.label}
                                </span>
                              </Link>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </nav>
  );
}
