import { Lock, TrendingDown, TrendingUp } from "lucide-react";
import { WIN_WIN, DGRP_IMAGES } from "./content";

// Desktop (lg+) follows the 1440px Figma frame, full width with no max-width cap, so the driftwood
// always runs to the screen edges. Every position is in cqw (1cqw = 1% of the section's width), so
// the whole frame scales evenly with the screen from 1024px up:
//   section 862 tall | title 228 from top | cards x 446, w 687, y 314 / 547, h 200, gap 32
//   left driftwood x 0, w 721, y -113 | right driftwood x 942, w 498, y -32
// Text and other px sizes hold up to 1440px; above that (min-[90rem]:, written in rem so it sorts
// after lg:/xl:) they switch to cqw (px / 14.4) so the cards grow with the frame on wide screens.
// Below lg the cards stack full width under a band with the two driftwood pieces.
// The section height is fixed at lg+, so keep the card contents compact at 1024px.

// Shopify CDN resizes (and serves WebP) from the `width` param; the browser picks the size it needs.
const cdnWidth = (url, w) => `${url}${url.includes("?") ? "&" : "?"}width=${w}`;
// Width steps per cut-out, up to each file's real width (left 1442px, right 996px).
const LEFT_WIDTHS = [420, 760, 1080, 1442];
const RIGHT_WIDTHS = [320, 520, 760, 996];

const INK = "#270F05";
const BRAND = "#5A413F";

// Mini rate chart, drawn in a 240 x 120 box. Both lines start together on day one (lock badge);
// the market line then drifts up or down while the locked rate stays flat. The "You pay" dot sits
// on whichever is lower at the end: the locked rate when gold rises, the market rate when it falls.
const VB = { w: 240, h: 120 };
const X0 = 10;
const X1 = 230;
const PAY_Y = 88;
const TRENDS = {
  up: {
    color: "#16A34A",
    Icon: TrendingUp,
    lockedY: 88,
    market: [[X0, 88], [36, 80], [58, 84], [84, 64], [106, 70], [134, 48], [158, 54], [188, 32], [210, 36], [X1, 16]],
    a11y: "Market gold rate rises above your locked rate; you still pay the locked rate.",
  },
  down: {
    color: "#DC2626",
    Icon: TrendingDown,
    lockedY: 24,
    market: [[X0, 24], [36, 32], [58, 28], [84, 48], [106, 42], [134, 64], [158, 58], [188, 80], [210, 76], [X1, PAY_Y]],
    a11y: "Market gold rate falls below your locked rate; you pre-close and pay the lower rate.",
  },
};

// Catmull-Rom through the points, as cubic Beziers, for a soft price-line look.
function smoothPath(pts) {
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] || p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${c1[0]},${c1[1]} ${c2[0]},${c2[1]} ${p2[0]},${p2[1]}`;
  }
  return d;
}

// Percent position inside the chart box, for the HTML markers laid over the SVG.
const at = (x, y) => ({ left: `${(x / VB.w) * 100}%`, top: `${(y / VB.h) * 100}%` });

function RateChart({ trend }) {
  const t = TRENDS[trend];
  const up = trend === "up";
  const line = smoothPath(t.market);
  const area = `${line} L${X1},${t.lockedY} L${X0},${t.lockedY} Z`;
  const fillId = `winwin-gap-${trend}`;

  return (
    <div className="w-full shrink-0 rounded-sm bg-white p-3 sm:w-[220px] lg:w-[14cqw] lg:p-[0.9cqw] xl:w-[15cqw]">
      <div role="img" aria-label={t.a11y} className="relative h-[92px] sm:h-[96px] lg:h-[6.6cqw]">
        <svg
          viewBox={`0 0 ${VB.w} ${VB.h}`}
          preserveAspectRatio="none"
          aria-hidden="true"
          className="absolute inset-0 h-full w-full overflow-visible"
        >
          <defs>
            <linearGradient id={fillId} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0" stopColor={t.color} stopOpacity="0" />
              <stop offset="1" stopColor={t.color} stopOpacity="0.14" />
            </linearGradient>
          </defs>
          <path d={area} fill={`url(#${fillId})`} />
          <line
            x1={X0}
            y1={t.lockedY}
            x2={X1}
            y2={t.lockedY}
            stroke={BRAND}
            strokeWidth="1.5"
            vectorEffect="non-scaling-stroke"
          />
          <path
            d={line}
            fill="none"
            stroke={t.color}
            strokeWidth="1.75"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>

        {/* Day one: you lock the rate */}
        <span
          aria-hidden="true"
          style={at(X0, t.lockedY)}
          className="absolute flex h-[18px] w-[18px] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-primary ring-2 ring-white min-[90rem]:size-[1.25cqw]"
        >
          <Lock size={9} strokeWidth={2.75} className="text-white min-[90rem]:size-[0.625cqw]" />
        </span>

        {/* Market end point (only when it isn't the price you pay) */}
        {up && (
          <span
            aria-hidden="true"
            style={{ ...at(X1, t.market.at(-1)[1]), backgroundColor: t.color }}
            className="absolute h-[7px] w-[7px] -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-white min-[90rem]:size-[0.486cqw]"
          />
        )}

        {/* What you pay at the end */}
        <span
          aria-hidden="true"
          style={at(X1, PAY_Y)}
          className="absolute h-[9px] w-[9px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary ring-2 ring-white min-[90rem]:size-[0.625cqw]"
        />
        <span
          aria-hidden="true"
          style={{ top: `calc(${(PAY_Y / VB.h) * 100}% + var(--chip-gap, 8px))` }}
          className="absolute right-0 rounded-full bg-primary px-1.5 py-px text-[9px] font-semibold uppercase leading-[14px] tracking-wide text-white min-[90rem]:px-[0.417cqw] min-[90rem]:text-[0.625cqw] min-[90rem]:leading-[0.972cqw] min-[90rem]:[--chip-gap:0.556cqw]"
        >
          You pay
        </span>
      </div>

      {/* " rate" is dropped from 1024 to 1279px, where the panel is too narrow for both labels */}
      <div
        aria-hidden="true"
        className="mt-2.5 flex items-center gap-3 whitespace-nowrap text-[10px] leading-none text-zinc-500 min-[90rem]:mt-[0.694cqw] min-[90rem]:gap-[0.833cqw] min-[90rem]:text-[0.694cqw]"
      >
        <span className="flex items-center gap-1.5 min-[90rem]:gap-[0.417cqw]">
          <i className="h-[2px] w-3 rounded-full bg-primary min-[90rem]:w-[0.833cqw]" />
          <span>
            Locked<span className="lg:hidden xl:inline"> rate</span>
          </span>
        </span>
        <span className="flex items-center gap-1.5 min-[90rem]:gap-[0.417cqw]">
          <i className="h-[2px] w-3 rounded-full min-[90rem]:w-[0.833cqw]" style={{ backgroundColor: t.color }} />
          <span>
            Market<span className="lg:hidden xl:inline"> rate</span>
          </span>
        </span>
      </div>
    </div>
  );
}

/* eslint-disable @next/next/no-img-element -- decorative cut-outs positioned in cqw, resized by the Shopify CDN */
function DriftwoodImg({ src, widths, sizes, className, eager = false }) {
  if (!src) return null;
  return (
    <img
      src={cdnWidth(src, widths[1])}
      srcSet={widths.map((w) => `${cdnWidth(src, w)} ${w}w`).join(", ")}
      sizes={sizes}
      alt=""
      aria-hidden="true"
      loading={eager ? "eager" : "lazy"}
      className={`pointer-events-none absolute h-auto max-w-none ${className}`}
    />
  );
}
/* eslint-enable @next/next/no-img-element */

export default function WinWinSection() {
  const { winWinLeft, winWinRight } = DGRP_IMAGES;

  return (
    <section className="relative w-full overflow-hidden bg-white">
      <div className="@container w-full">
        <div className="relative lg:h-[59.86cqw]">
          {/* Mobile / tablet: the two pieces as a band above the title */}
          <div
            className="relative h-[46cqw] max-h-[340px] overflow-hidden [mask-image:linear-gradient(to_bottom,black_70%,transparent)] lg:hidden"
            aria-hidden="true"
          >
            <DriftwoodImg src={winWinLeft} widths={LEFT_WIDTHS} sizes="48vw" className="-left-[2cqw] -top-[12cqw] w-[48cqw]" eager />
            <DriftwoodImg src={winWinRight} widths={RIGHT_WIDTHS} sizes="36vw" className="-right-[2cqw] -top-[4cqw] w-[36cqw]" eager />
          </div>

          {/* Desktop: placed as in the Figma frame */}
          <div className="absolute inset-0 hidden lg:block" aria-hidden="true">
            <DriftwoodImg src={winWinLeft} widths={LEFT_WIDTHS} sizes="50vw" className="left-0 -top-[7.85cqw] w-[50.07cqw]" />
            <DriftwoodImg src={winWinRight} widths={RIGHT_WIDTHS} sizes="35vw" className="left-[65.42cqw] -top-[2.22cqw] w-[34.58cqw]" />
          </div>

          <div className="relative px-4 pb-14 pt-2 sm:px-8 md:pb-20 lg:static lg:p-0">
            <div className="text-center lg:absolute lg:inset-x-0 lg:top-[15.83cqw]">
              <h2 className="mb-1 font-abhaya text-2xl font-extrabold text-black lg:text-4xl min-[90rem]:mb-[0.278cqw] min-[90rem]:text-[2.5cqw]">
                {WIN_WIN.title}
              </h2>
              <p className="text-sm text-zinc-600 md:text-base min-[90rem]:text-[1.111cqw]">{WIN_WIN.subtitle}</p>
            </div>

            <div className="mx-auto mt-10 flex max-w-[687px] flex-col gap-8 sm:gap-10 lg:absolute lg:left-[30.97cqw] lg:top-[21.8cqw] lg:mt-0 lg:w-[47.71cqw] lg:max-w-none lg:gap-[2.22cqw]">
              {WIN_WIN.cards.map((card) => {
                const { Icon, color } = TRENDS[card.trend];
                return (
                  <div
                    key={card.trend}
                    className="flex flex-col gap-5 rounded-sm bg-[#F7F7F7] p-5 sm:flex-row sm:items-center sm:gap-6 sm:p-6 lg:min-h-[13.89cqw] lg:gap-[1.7cqw] lg:px-[2.2cqw] lg:py-[1.6cqw]"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 min-[90rem]:gap-[0.556cqw]">
                        <span
                          className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full min-[90rem]:size-[1.389cqw]"
                          style={{ backgroundColor: `${color}1A`, color }}
                          aria-hidden="true"
                        >
                          <Icon size={12} strokeWidth={2.25} className="min-[90rem]:size-[0.833cqw]" />
                        </span>
                        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-primary/80 min-[90rem]:text-[0.764cqw]">
                          {card.label}
                        </p>
                      </div>
                      <h3
                        className="mt-3 text-xl font-semibold leading-tight sm:text-[22px] lg:mt-[0.7cqw] lg:text-lg xl:text-[22px] min-[90rem]:text-[1.528cqw]"
                        style={{ color: INK }}
                      >
                        {card.title}
                      </h3>
                      <p className="mt-2 text-sm leading-relaxed text-zinc-600 lg:mt-[0.45cqw] lg:text-[13px] xl:text-sm min-[90rem]:text-[0.972cqw]">
                        {card.text}
                      </p>
                    </div>
                    <RateChart trend={card.trend} />
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
