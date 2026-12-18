"use client";

import { Fragment, useMemo } from "react";
import { motion } from "framer-motion";

/*
 * Theme-driven visual effects for the scratch-card popup. Everything here is
 * transform/opacity only and pointer-events: none, so it never competes with
 * the scratch canvas or the inputs.
 */

// Seeded PRNG so layouts are pure (same burst every render).
export function seeded(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pick = (list, i, fallback = "#ffffff") => (list && list.length ? list[i % list.length] : fallback);

/* ---------------- Reveal confetti ---------------- */

export function Confetti({ colors, count = 44 }) {
  const pieces = useMemo(() => {
    const rand = seeded(1437);
    return Array.from({ length: Math.max(0, Math.min(120, count)) }, (_, i) => {
      const angle = rand() * Math.PI * 2;
      const dist = 90 + rand() * 130;
      return {
        id: i,
        x: Math.cos(angle) * dist,
        y: Math.sin(angle) * dist - 50,
        w: 5 + rand() * 5,
        h: 8 + rand() * 7,
        rotate: rand() * 720 - 360,
        color: pick(colors, i),
        delay: rand() * 0.12,
      };
    });
  }, [colors, count]);
  return (
    <div className="absolute inset-0 pointer-events-none z-20">
      {pieces.map((p) => (
        <motion.span
          key={p.id}
          className="absolute left-1/2 top-1/2 rounded-[2px]"
          style={{ width: p.w, height: p.h, background: p.color, marginLeft: -p.w / 2, marginTop: -p.h / 2 }}
          initial={{ x: 0, y: 0, opacity: 1, rotate: 0, scale: 0.5 }}
          animate={{ x: p.x, y: [0, p.y, p.y + 140], opacity: [1, 1, 0], rotate: p.rotate, scale: 1 }}
          transition={{ duration: 1.5, ease: "easeOut", delay: p.delay }}
        />
      ))}
    </div>
  );
}

/* ---------------- Glow behind the card ---------------- */

function hexToRgb(hex) {
  const h = String(hex || "").replace("#", "");
  if (!/^[0-9a-f]{3}([0-9a-f]{3})?([0-9a-f]{2})?$/i.test(h)) return null;
  const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h.slice(0, 6);
  return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16));
}

export function CardGlow({ color = "#f5c76a", intensity = 1, radius = 12 }) {
  const rgb = hexToRgb(color) || [245, 199, 106];
  const k = Math.max(0, Math.min(2, intensity));
  if (k === 0) return null;
  const shadow = `0 0 ${36 * k}px ${8 * k}px rgba(${rgb.join(",")},0.55), 0 0 ${80 * k}px ${20 * k}px rgba(${rgb.join(",")},0.22)`;
  return (
    <motion.div
      aria-hidden="true"
      className="absolute inset-0 pointer-events-none"
      style={{ boxShadow: shadow, borderRadius: radius }}
      initial={{ opacity: 0 }}
      animate={{ opacity: [0.35, 1, 0.35] }}
      transition={{ duration: 2.8, repeat: Infinity, ease: "easeInOut" }}
    />
  );
}

/* ---------------- Ambient: fireworks ---------------- */

const FIREWORK_POINTS = [
  { left: "14%", top: "17%", r: 46 },
  { left: "86%", top: "11%", r: 40 },
  { left: "11%", top: "50%", r: 42 },
  { left: "89%", top: "44%", r: 46 },
  { left: "16%", top: "80%", r: 38 },
  { left: "84%", top: "76%", r: 40 },
  { left: "50%", top: "6%", r: 36 },
  { left: "30%", top: "90%", r: 34 },
  { left: "70%", top: "92%", r: 36 },
  { left: "6%", top: "32%", r: 32 },
  { left: "94%", top: "62%", r: 34 },
  { left: "72%", top: "26%", r: 30 },
];
const FIREWORK_RAYS = 12;
const BURST_DURATION = 1.3;

function Fireworks({ colors, density = 6, speed = 1 }) {
  const n = Math.max(1, Math.min(FIREWORK_POINTS.length, Math.round(density)));
  const step = 0.8 / speed;
  const cycle = Math.max(BURST_DURATION + 0.4, n * step);
  const loop = { repeat: Infinity, repeatDelay: cycle - BURST_DURATION };
  return (
    <>
      {FIREWORK_POINTS.slice(0, n).map((f, i) => {
        const color = pick(colors, i, "#f5c76a");
        const delay = 0.2 + i * step;
        const burstDelay = delay + 0.5;
        return (
          <div key={i} className="absolute" style={{ left: f.left, top: f.top }}>
            <motion.span
              className="absolute w-[2px] h-[18px] -ml-px rounded-full"
              style={{ background: `linear-gradient(to top, transparent, ${color})`, boxShadow: `0 0 4px ${color}` }}
              initial={{ y: 90, opacity: 0 }}
              animate={{ y: [90, 40, 0], opacity: [0, 0.9, 0] }}
              transition={{ duration: 0.5, ease: "easeOut", delay, repeat: Infinity, repeatDelay: cycle - 0.5 }}
            />
            <motion.span
              className="absolute w-[40px] h-[40px] -ml-[20px] -mt-[20px] rounded-full"
              style={{ background: `radial-gradient(circle, #ffffffcc 0%, ${color}88 25%, transparent 70%)` }}
              initial={{ scale: 0, opacity: 0 }}
              animate={{ scale: [0.2, 1.4, 1.8], opacity: [0, 0.9, 0] }}
              transition={{ duration: 0.9, ease: "easeOut", delay: burstDelay, repeat: Infinity, repeatDelay: cycle - 0.9 }}
            />
            {Array.from({ length: FIREWORK_RAYS }, (_, j) => {
              const a = (j / FIREWORK_RAYS) * Math.PI * 2;
              const x = Math.cos(a) * f.r;
              const y = Math.sin(a) * f.r;
              return (
                <Fragment key={j}>
                  <motion.span
                    className="absolute w-[2px] h-[11px] -ml-px -mt-[5.5px] rounded-full"
                    style={{
                      background: `linear-gradient(to top, transparent, ${color})`,
                      boxShadow: `0 0 6px ${color}`,
                      rotate: (a * 180) / Math.PI + 90,
                    }}
                    initial={{ x: 0, y: 0, opacity: 0, scale: 0.4 }}
                    animate={{ x: [0, 0, x * 0.8, x], y: [0, 0, y * 0.8, y + 12], opacity: [0, 1, 1, 0], scale: [0.6, 0.6, 1, 0.5] }}
                    transition={{ duration: BURST_DURATION, ease: "easeOut", times: [0, 0.03, 0.4, 1], delay: burstDelay, ...loop }}
                  />
                  {j % 3 === 0 && (
                    <motion.span
                      className="absolute w-[3px] h-[3px] -ml-[1.5px] -mt-[1.5px] rounded-full bg-white"
                      style={{ boxShadow: `0 0 6px ${color}` }}
                      initial={{ x: 0, y: 0, opacity: 0 }}
                      animate={{ x: [0, x * 0.5, x * 0.55], y: [0, y * 0.5, y * 0.55 + 10], opacity: [0, 1, 0] }}
                      transition={{ duration: BURST_DURATION, ease: "easeOut", times: [0, 0.4, 1], delay: burstDelay + 0.1, ...loop }}
                    />
                  )}
                </Fragment>
              );
            })}
          </div>
        );
      })}
    </>
  );
}

/* ---------------- Ambient: falling / twinkling particles ---------------- */

const Heart = ({ color, size }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill={color} aria-hidden="true">
    <path d="M12 21s-7.5-4.6-10-9.3C.4 8.4 2.3 4.5 6 4.5c2.2 0 3.6 1.3 4.5 2.6.3.4.9.4 1.2 0C12.6 5.8 14 4.5 16 4.5c3.7 0 5.6 3.9 4 7.2C19.5 16.4 12 21 12 21Z" />
  </svg>
);

const Star = ({ color, size }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill={color} aria-hidden="true" style={{ filter: `drop-shadow(0 0 4px ${color})` }}>
    <path d="M12 0c.6 6.2 5.8 11.4 12 12-6.2.6-11.4 5.8-12 12-.6-6.2-5.8-11.4-12-12C6.2 11.4 11.4 6.2 12 0Z" />
  </svg>
);

function Particle({ type, color, size }) {
  if (type === "hearts") return <Heart color={color} size={size} />;
  if (type === "sparkles") return <Star color={color} size={size} />;
  if (type === "petals") {
    return <span className="block" style={{ width: size, height: size * 0.6, background: color, borderRadius: "80% 0 80% 0", opacity: 0.9 }} />;
  }
  if (type === "confetti") {
    return <span className="block rounded-[1px]" style={{ width: size * 0.6, height: size, background: color }} />;
  }
  // snow
  return <span className="block rounded-full" style={{ width: size, height: size, background: color, boxShadow: `0 0 ${size}px ${color}`, opacity: 0.9 }} />;
}

function Particles({ type, colors, density = 6, speed = 1 }) {
  const count = Math.max(4, Math.min(60, Math.round(density * 4)));
  const items = useMemo(() => {
    const rand = seeded(type.length * 977 + count);
    return Array.from({ length: count }, (_, i) => ({
      id: i,
      left: rand() * 100,
      top: rand() * 100,
      size: type === "snow" ? 3 + rand() * 4 : type === "sparkles" ? 8 + rand() * 10 : 8 + rand() * 8,
      drift: (rand() - 0.5) * 60,
      spin: (rand() - 0.5) * 540,
      duration: (type === "snow" ? 7 + rand() * 6 : 6 + rand() * 5) / speed,
      delay: -rand() * 10, // negative: already mid-fall on first paint
      color: pick(colors, i),
    }));
  }, [type, colors, count, speed]);

  if (type === "sparkles") {
    return items.map((p) => (
      <motion.span
        key={p.id}
        className="absolute"
        style={{ left: `${p.left}%`, top: `${p.top}%` }}
        initial={{ opacity: 0, scale: 0 }}
        animate={{ opacity: [0, 1, 0], scale: [0.2, 1, 0.2], rotate: [0, 90] }}
        transition={{ duration: (1.6 + (p.id % 5) * 0.35) / speed, repeat: Infinity, delay: Math.abs(p.delay) % 3, ease: "easeInOut" }}
      >
        <Particle type={type} color={p.color} size={p.size} />
      </motion.span>
    ));
  }

  return items.map((p) => (
    <motion.span
      key={p.id}
      className="absolute top-0"
      style={{ left: `${p.left}%` }}
      initial={{ y: "-10vh", x: 0, rotate: 0 }}
      animate={{
        y: ["-10vh", "110vh"],
        x: [0, p.drift, -p.drift * 0.5, p.drift * 0.3],
        rotate: type === "snow" ? 0 : [0, p.spin],
      }}
      transition={{ duration: p.duration, repeat: Infinity, ease: "linear", delay: p.delay }}
    >
      <Particle type={type} color={p.color} size={p.size} />
    </motion.span>
  ));
}

/** Background layer chosen by `effects.ambient.type`. */
export function AmbientEffects({ ambient }) {
  const type = ambient?.type || "none";
  if (type === "none") return null;
  return (
    <div className="absolute inset-0 pointer-events-none overflow-hidden" aria-hidden="true">
      {type === "fireworks" ? (
        <Fireworks colors={ambient.colors} density={ambient.density} speed={ambient.speed} />
      ) : (
        <Particles type={type} colors={ambient.colors} density={ambient.density} speed={ambient.speed} />
      )}
    </div>
  );
}

/* ---------------- Text badge (no designer asset needed) ---------------- */

const BADGE_FONTS = {
  script: "'Brush Script MT', 'Segoe Script', 'Snell Roundhand', cursive",
  serif: "'Playfair Display', Georgia, 'Times New Roman', serif",
  sans: "inherit",
};

/**
 * Badge drawn from text, for festivals without designer art.
 *  pill   – rounded card (default)
 *  ribbon – banner with notched tails
 *  plain  – text only, with a soft glow (sits straight on the backdrop)
 */
export function TextBadge({ text, subtext, textColor, bgColor, font = "script", badgeStyle = "pill", icon = "", width }) {
  // Fit the title on one line: shrink for longer festival names.
  const len = Math.max(6, String(text || "").length);
  const titleSize = Math.max(14, Math.round(Math.min(width * 0.17, (width * 1.75) / len)));
  const subSize = Math.max(8, Math.round(titleSize * 0.32));
  const family = BADGE_FONTS[font] || BADGE_FONTS.script;
  const content = (
    <>
      <div style={{ fontFamily: family, fontSize: titleSize, fontWeight: font === "sans" ? 800 : 600, whiteSpace: "nowrap", letterSpacing: font === "sans" ? "0.04em" : 0 }}>
        {text}
      </div>
      {subtext && (
        <div className="mt-1 font-semibold" style={{ fontSize: subSize, letterSpacing: "0.25em" }}>
          {subtext}
        </div>
      )}
    </>
  );

  let body;
  if (badgeStyle === "plain") {
    body = (
      <div
        className="text-center leading-none"
        style={{ color: textColor, textShadow: `0 2px 10px rgba(0,0,0,0.55), 0 0 18px ${bgColor}`, maxWidth: width }}
      >
        {content}
      </div>
    );
  } else if (badgeStyle === "ribbon") {
    const tail = Math.round(titleSize * 0.6);
    const notch = `polygon(0 0, 100% 0, calc(100% - ${tail * 0.55}px) 50%, 100% 100%, 0 100%, ${tail * 0.55}px 50%)`;
    body = (
      <div className="relative flex items-center" style={{ filter: "drop-shadow(0 6px 12px rgba(0,0,0,0.35))" }}>
        <span aria-hidden="true" className="self-stretch shrink-0" style={{ width: tail, marginRight: -4, marginTop: 6, marginBottom: -6, background: bgColor, filter: "brightness(0.8)", clipPath: notch }} />
        <div className="relative z-[1] shrink-0 px-4 pt-1.5 pb-2 text-center leading-none" style={{ background: bgColor, color: textColor }}>
          {content}
        </div>
        <span aria-hidden="true" className="self-stretch shrink-0" style={{ width: tail, marginLeft: -4, marginTop: 6, marginBottom: -6, background: bgColor, filter: "brightness(0.8)", clipPath: notch }} />
      </div>
    );
  } else {
    body = (
      <div
        className="px-4 pt-1 pb-1.5 rounded-[14px] text-center leading-none"
        style={{ background: bgColor, color: textColor, boxShadow: "0 6px 18px rgba(0,0,0,0.35)", maxWidth: width }}
      >
        {content}
      </div>
    );
  }

  return (
    <div className="w-full h-full flex flex-col items-center justify-center select-none">
      {icon && (
        <div aria-hidden="true" className="leading-none mb-1" style={{ fontSize: Math.round(titleSize * 1.05), filter: "drop-shadow(0 3px 6px rgba(0,0,0,0.4))" }}>
          {icon}
        </div>
      )}
      {body}
    </div>
  );
}
