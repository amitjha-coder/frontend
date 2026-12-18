"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { Download, MessageCircle, Phone } from "lucide-react";
import shopifyLoader from "@/utils/shopifyLoader";

// Every tab panel is rendered into the server HTML (inactive ones are only
// `hidden`), so all four charts are crawlable. The active tab is mirrored to
// the URL hash, so /pages/jewelry-size-guide#bangles opens on Bangles.

const BTN =
  "inline-flex items-center justify-center gap-2 rounded-md bg-primary px-6 py-3 text-xs md:text-sm font-medium uppercase tracking-wider text-white transition-colors hover:bg-[#4A312F]";

function SectionHeading({ id, title, intro }) {
  return (
    <div className="mx-auto max-w-[850px] text-center">
      <h2 id={id} className="font-abhaya text-2xl lg:text-4xl font-extrabold text-black">
        {title}
      </h2>
      {intro && (
        <p className="mt-2 md:mt-3 text-sm md:text-base font-normal leading-[1.4] text-black">{intro}</p>
      )}
    </div>
  );
}

function PdfButton({ pdf }) {
  if (!pdf?.href) return null;
  return (
    <a href={pdf.href} target="_blank" rel="noopener noreferrer" className={BTN}>
      <Download className="h-4 w-4" aria-hidden="true" />
      {pdf.label}
    </a>
  );
}

function ChartTable({ chart }) {
  return (
    <div className="max-h-[520px] overflow-auto border border-[#9a9a9a]">
      <table className="w-full border-collapse text-center text-xs md:text-sm text-black">
        <caption className="sr-only">{chart.title}</caption>
        <thead className="sticky top-0 bg-white">
          <tr>
            {chart.columns.map((col) => (
              <th
                key={col}
                scope="col"
                className="border-b border-r last:border-r-0 border-[#9a9a9a] px-2 py-3 text-[11px] md:text-xs font-medium uppercase leading-snug"
              >
                {col}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {chart.rows.map((row, i) => (
            <tr key={i}>
              {row.map((cell, j) => (
                <td
                  key={j}
                  className={`border-b border-r last:border-r-0 border-[#d4d4d4] px-2 py-2.5 md:px-3 ${
                    cell.length > 30 ? "text-left" : "whitespace-nowrap"
                  }`}
                >
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function StepCard({ step, index }) {
  const label = `Step ${String(index + 1).padStart(2, "0")}:`;
  if (!step.image) {
    return (
      <div className="flex h-full min-h-[150px] flex-col justify-end gap-1 rounded-lg bg-[#F4EEEC] p-4 md:min-h-[190px] md:p-6">
        <span aria-hidden="true" className="mb-auto text-3xl font-light text-[#B77767] md:text-5xl">
          {String(index + 1).padStart(2, "0")}
        </span>
        <span className="text-xs md:text-sm text-[#5A413F]">{label}</span>
        <span className="mt-1 text-sm md:text-base font-medium uppercase leading-snug text-[#5A413F]">
          {step.title}
        </span>
      </div>
    );
  }
  return (
    <div className="relative aspect-square overflow-hidden rounded-lg bg-[#e8ece8]">
      <Image
        loader={shopifyLoader}
        src={step.image}
        alt={step.title}
        fill
        sizes="(min-width: 1024px) 420px, 50vw"
        className="object-cover"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 p-3 md:p-5 text-white">
        <span className="block text-xs md:text-sm">{label}</span>
        <span className="mt-1 block text-xs md:text-base font-medium uppercase leading-snug">
          {step.title}
        </span>
      </div>
    </div>
  );
}

// Muted, looping autoplay for the visible tab only: switching tabs pauses the
// old video and starts the new one, and hidden tabs never download theirs.
// Users who prefer reduced motion get the poster and controls instead.
function AutoplayVideo({ video, active, className }) {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!active) {
      el.pause();
      return;
    }
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    el.play().catch(() => {});
  }, [active]);

  return (
    <video
      ref={ref}
      className={className}
      muted
      loop
      playsInline
      controls
      preload={active ? "auto" : "none"}
      poster={video.poster}
      aria-label={video.title}
    >
      <source src={video.src} type="video/mp4" />
    </video>
  );
}

function TabPanel({ tab, active, contact }) {
  const { chart, diagram, pdf, diy, sizerKit, measureGuide, help } = tab;
  const headingId = `${tab.id}-chart-heading`;
  const photoSteps = diy?.steps.some((s) => s.image);

  return (
    <div
      id={`panel-${tab.id}`}
      role="tabpanel"
      aria-labelledby={`tab-${tab.id}`}
      hidden={!active}
      className="space-y-14 md:space-y-24"
    >
      {/* Size chart */}
      <section aria-labelledby={headingId} className="space-y-6 md:space-y-10">
        <SectionHeading id={headingId} title={chart.title} intro={chart.intro} />
        <div
          className={
            diagram
              ? "grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,41fr)_minmax(0,58fr)] lg:gap-5"
              : "mx-auto max-w-[860px]"
          }
        >
          {diagram && (
            <div className="flex flex-col gap-5 lg:order-2">
              <div className="flex flex-1 items-center justify-center bg-[#FDF3EE] p-4 md:p-8">
                <Image
                  loader={shopifyLoader}
                  src={diagram.src}
                  alt={diagram.alt}
                  width={diagram.width}
                  height={diagram.height}
                  sizes="(min-width: 1024px) 60vw, 100vw"
                  className="h-auto w-full max-w-[900px]"
                />
              </div>
              {pdf && (
                <div className="hidden justify-center lg:flex">
                  <PdfButton pdf={pdf} />
                </div>
              )}
            </div>
          )}
          <div className="lg:order-1">
            <ChartTable chart={chart} />
          </div>
          {pdf && (
            <div className={`flex justify-center ${diagram ? "lg:hidden" : "mt-6"}`}>
              <PdfButton pdf={pdf} />
            </div>
          )}
        </div>
      </section>

      {/* DIY steps + video */}
      {diy && (
        <section aria-labelledby={`${tab.id}-diy-heading`} className="space-y-6 md:space-y-10">
          <SectionHeading
            id={`${tab.id}-diy-heading`}
            title="DIY Technique of Measurement"
            intro={diy.intro}
          />
          {/* Photo steps sit in a 2x2 grid beside the video (as in Figma);
              text-only steps run as one compact row with the video below. */}
          <div
            className={
              photoSteps && diy.video ? "grid grid-cols-[minmax(0,1fr)] gap-3 md:gap-5 lg:grid-cols-2" : "space-y-6 md:space-y-10"
            }
          >
            <ol className={`grid grid-cols-2 gap-3 md:gap-5 ${photoSteps ? "" : "lg:grid-cols-4"}`}>
              {diy.steps.map((step, i) => (
                <li key={i}>
                  <StepCard step={step} index={i} />
                </li>
              ))}
            </ol>
            {diy.video && (
              <div
                className={`overflow-hidden rounded-lg bg-black ${
                  photoSteps ? "" : "mx-auto w-full max-w-[800px]"
                }`}
              >
                <AutoplayVideo
                  video={diy.video}
                  active={active}
                  className={`h-full w-full object-cover ${
                    photoSteps ? "aspect-square lg:aspect-auto" : "aspect-video"
                  }`}
                />
              </div>
            )}
          </div>
        </section>
      )}

      {/* Ring sizer kit */}
      {sizerKit && (
        <section className="rounded-lg bg-[#F2F2F2] px-5 py-10 md:px-10 md:py-16">
          <div className="mx-auto max-w-[620px] text-center lg:ml-[50%] lg:max-w-[420px] lg:text-left">
            <h2 className="font-abhaya text-2xl lg:text-4xl font-extrabold text-black">
              {sizerKit.title}
            </h2>
            <p className="mt-3 text-sm md:text-base font-normal leading-[1.4] text-black">{sizerKit.text}</p>
            <a href={sizerKit.href} target="_blank" rel="noopener noreferrer" className={`${BTN} mt-6`}>
              {sizerKit.cta}
            </a>
          </div>
        </section>
      )}

      {/* Measure an existing piece */}
      {measureGuide && (
        <section className="grid items-center gap-6 md:gap-10 lg:grid-cols-2 lg:gap-16">
          <h2 className="text-center font-abhaya text-2xl lg:text-4xl font-extrabold text-black lg:hidden">
            {measureGuide.title}
          </h2>
          <div className="relative aspect-square overflow-hidden rounded-lg bg-[#e8ece8]">
            <Image
              loader={shopifyLoader}
              src={measureGuide.image}
              alt={measureGuide.imageAlt}
              fill
              sizes="(min-width: 1024px) 50vw, 100vw"
              className="object-cover"
            />
          </div>
          <div>
            <h2 className="hidden font-abhaya text-2xl lg:text-4xl font-extrabold text-black lg:block">
              {measureGuide.title}
            </h2>
            <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-sm md:text-base font-normal leading-[1.4] text-black">
              {measureGuide.steps.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ol>
            <div className="mt-6 flex justify-center lg:justify-start">
              <PdfButton pdf={measureGuide.pdf} />
            </div>
          </div>
        </section>
      )}

      {/* Help banner */}
      {help && (
        <section className="flex flex-col gap-6 rounded-lg bg-[#F4EEEC] px-5 py-8 md:flex-row md:items-center md:justify-between md:gap-10 md:px-10 md:py-10 xl:px-[134px]">
          <div className="max-w-[680px] text-center md:text-left">
            <h2 className="font-abhaya text-xl md:text-2xl xl:text-[28px] font-extrabold text-black">
              {help.title}
            </h2>
            <p className="mt-2 text-sm md:text-base font-normal leading-[1.4] text-black">{help.text}</p>
          </div>
          <div className="flex shrink-0 flex-col gap-3 sm:flex-row md:w-[260px] md:flex-col xl:w-[310px]">
            <a
              href={contact.whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-md border border-primary bg-white px-6 py-3 text-xs md:text-sm font-medium uppercase tracking-wider text-primary transition-colors hover:bg-primary hover:text-white"
            >
              <MessageCircle className="h-4 w-4" aria-hidden="true" />
              Chat with expert
            </a>
            <a href={contact.phoneHref} className={`${BTN} flex-1`}>
              <Phone className="h-4 w-4" aria-hidden="true" />
              Call us
            </a>
          </div>
        </section>
      )}
    </div>
  );
}

export default function SizeGuideTabs({ tabs, contact }) {
  const [activeId, setActiveId] = useState(tabs[0].id);

  // Open the tab named in the URL hash (#rings, #bangles, ...) and follow
  // back/forward navigation between hashes.
  useEffect(() => {
    const sync = () => {
      const id = window.location.hash.slice(1);
      if (tabs.some((t) => t.id === id)) setActiveId(id);
    };
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, [tabs]);

  const select = (id) => {
    setActiveId(id);
    window.history.replaceState(null, "", `#${id}`);
  };

  const onKeyDown = (e, index) => {
    const dir = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!dir) return;
    e.preventDefault();
    const next = tabs[(index + dir + tabs.length) % tabs.length];
    select(next.id);
    document.getElementById(`tab-${next.id}`)?.focus();
  };

  return (
    <div className="space-y-12 md:space-y-20">
      <div
        role="tablist"
        aria-label="Jewelry type"
        className="grid grid-cols-2 gap-3 md:gap-5 lg:grid-cols-4"
      >
        {tabs.map((tab, i) => {
          const active = tab.id === activeId;
          return (
            <button
              key={tab.id}
              id={`tab-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={active}
              aria-controls={`panel-${tab.id}`}
              tabIndex={active ? 0 : -1}
              onClick={() => select(tab.id)}
              onKeyDown={(e) => onKeyDown(e, i)}
              className={`flex h-[104px] min-w-0 flex-col items-center justify-center gap-2 overflow-hidden rounded-lg border bg-white px-2 shadow-[0_2px_10px_rgba(0,0,0,0.06)] transition-colors sm:h-[88px] sm:flex-row sm:gap-3 sm:px-3 md:h-[112px] md:gap-4 xl:h-[140px] xl:gap-5 2xl:h-[160px] 2xl:gap-7 ${
                active ? "border-[#5A413F]" : "border-transparent hover:border-[#d9cfcd]"
              }`}
            >
              <span className="relative block h-12 w-12 shrink-0 md:h-16 md:w-16 xl:h-24 xl:w-24 2xl:h-[120px] 2xl:w-[120px]">
                <Image
                  loader={shopifyLoader}
                  src={tab.icon}
                  alt=""
                  fill
                  sizes="120px"
                  className="object-contain"
                />
              </span>
              <span className="min-w-0 max-w-full text-center font-figtree text-xs font-medium uppercase tracking-normal text-black sm:text-left sm:text-sm sm:tracking-wide md:text-base xl:text-xl 2xl:text-2xl">
                {tab.label}
              </span>
            </button>
          );
        })}
      </div>

      {tabs.map((tab) => (
        <TabPanel key={tab.id} tab={tab} active={tab.id === activeId} contact={contact} />
      ))}
    </div>
  );
}
