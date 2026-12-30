"use client";

import { useEffect, useState } from "react";

const minutesUntil = (closesAt) => Math.max(1, Math.ceil((closesAt - Date.now()) / 60000));
const secondsUntil = (closesAt) => Math.max(0, Math.floor((closesAt - Date.now()) / 1000));

const formatLeft = (minutes) => {
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return [hours && `${hours} hr`, mins && `${mins} min`].filter(Boolean).join(" ");
};

const formatLeftWithSeconds = (totalSeconds) => {
  const s = Math.max(0, totalSeconds);
  const hours = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hours > 0) return `${hours}h ${String(mins).padStart(2, "0")}m ${String(secs).padStart(2, "0")}s`;
  return `${mins}m ${String(secs).padStart(2, "0")}s`;
};

/**
 * Compact live countdown line inside the green 6-Hour Express banner:
 * "Order within 2h 30m 58s · Safe & insured"
 */
export function ExpressCountdownSubline({ closesAt }) {
  const [secs, setSecs] = useState(() => secondsUntil(closesAt));

  useEffect(() => {
    const tick = () => setSecs(secondsUntil(closesAt));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [closesAt]);

  return (
    <>
      Order within <span className="font-medium tabular-nums">{formatLeftWithSeconds(secs)}</span> &middot; Safe &amp; insured
    </>
  );
}

/**
 * "Hurry! Order in the next 1 hr 24 min to get it within 6 hours."
 * The time left is the real one until today's 6-hour orders close. It ticks in here so
 * the product page does not re-render; useExpressDelivery removes it at the cut-off.
 */
export default function ExpressHurryMessage({ closesAt, deliveryHours }) {
  const [minutes, setMinutes] = useState(() => minutesUntil(closesAt));

  useEffect(() => {
    const tick = () => setMinutes(minutesUntil(closesAt));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [closesAt]);

  return (
    <>
      <strong className="font-semibold text-[#B42318]">Hurry!</strong> {minutes < 60 ? "Only " : "Order in the next "}
      <strong className="font-semibold whitespace-nowrap">{formatLeft(minutes)}</strong>
      {minutes < 60 ? ` left to order and get it within ${deliveryHours} hours.` : ` to get it within ${deliveryHours} hours.`}
    </>
  );
}
