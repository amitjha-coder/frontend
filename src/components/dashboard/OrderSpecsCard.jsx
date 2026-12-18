"use client";

/**
 * Ordered vs delivered specs per item — gross/net weight and diamonds.
 * Data comes from OrnaVerse via GET /api/customer/orders/:id → order.specs.items[]:
 *   ordered   = the order line (item master values the order was placed with)
 *   delivered = the invoice line (as weighed at invoicing)
 *
 * Used inline under each item on the order details page:
 *   <SpecChips item={spec} />        compact summary
 *   <SpecCompareTable item={spec} /> full ordered vs delivered table
 */

export const SPEC_ROWS = [
  { key: "grossWeight", label: "Gross weight", unit: "g", dp: 3 },
  { key: "netWeight", label: "Net weight", unit: "g", dp: 3 },
  { key: "diamondPieces", label: "Diamond pieces", unit: "", dp: 0 },
  { key: "diamondWeight", label: "Diamond weight", unit: "ct", dp: 2 },
];

export const fmtSpec = (v, dp, unit) => {
  if (v == null || !Number.isFinite(Number(v))) return "—";
  const s = Number(v).toLocaleString("en-IN", { minimumFractionDigits: dp, maximumFractionDigits: Math.max(dp, 3) });
  return unit ? `${s} ${unit}` : s;
};

const signed = (n, dp, unit) => `${n > 0 ? "+" : "−"}${fmtSpec(Math.abs(n), dp, unit)}`;

export function DiffChip({ value, ordered, dp, unit }) {
  if (value == null) return <span className="text-zinc-300">—</span>;
  const n = Number(value);
  if (Math.abs(n) < 1e-9) {
    return <span className="inline-flex px-2 py-0.5 rounded-full bg-zinc-100 text-zinc-600 text-[11px] font-semibold whitespace-nowrap">No change</span>;
  }
  const pct = ordered ? Math.round((n / Number(ordered)) * 1000) / 10 : null;
  const up = n > 0;
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap ${
        up ? "bg-accent/10 text-[#8A4F42] border-accent/20" : "bg-emerald-50 text-emerald-800 border-emerald-200/70"
      }`}
    >
      {signed(n, dp, unit)}
      {pct != null && unit && <span className="font-medium opacity-75">({up ? "+" : ""}{pct}%)</span>}
    </span>
  );
}

/** Compact chips: delivered values when invoiced (with the change), else ordered values. */
export function SpecChips({ item }) {
  if (!item || (!item.ordered && !item.delivered)) return null;
  const src = item.delivered || item.ordered;
  const diff = item.difference;
  const chip = (label, value, delta, dp) => (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#FBF8F7] border border-zinc-100 text-xs text-zinc-700 whitespace-nowrap">
      <span className="text-zinc-500">{label}</span>
      <span className="font-semibold text-zinc-900 tabular-nums">{value}</span>
      {delta != null && Math.abs(Number(delta)) > 1e-9 && (
        <span className={`text-[11px] font-semibold tabular-nums ${delta > 0 ? "text-[#8A4F42]" : "text-emerald-700"}`}>
          {signed(Number(delta), dp, "")}
        </span>
      )}
    </span>
  );
  const diamonds = Number(src.diamondPieces || 0);
  return (
    <div className="flex flex-wrap gap-1.5">
      {chip("Gross", fmtSpec(src.grossWeight, 3, "g"), diff?.grossWeight, 3)}
      {chip("Net", fmtSpec(src.netWeight, 3, "g"), diff?.netWeight, 3)}
      {diamonds > 0 &&
        chip(
          diamonds === 1 ? "1 diamond" : `${diamonds} diamonds`,
          fmtSpec(src.diamondWeight, 2, "ct"),
          diff?.diamondWeight,
          2
        )}
    </div>
  );
}

/** Full ordered vs delivered table for one item. */
export function SpecCompareTable({ item }) {
  if (!item || (!item.ordered && !item.delivered)) return null;
  return (
    <div className="rounded-xl border border-zinc-100 overflow-hidden">
      <div className="grid grid-cols-[1.3fr_1fr_1fr_1.25fr] bg-[#FBF8F7] text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-zinc-500">
        <div className="px-3 sm:px-4 py-2.5">Spec</div>
        <div className="px-2 sm:px-4 py-2.5 text-right">Ordered</div>
        <div className="px-2 sm:px-4 py-2.5 text-right">Delivered</div>
        <div className="px-2 sm:px-4 py-2.5 text-right">Difference</div>
      </div>
      {SPEC_ROWS.map((row) => (
        <div key={row.key} className="grid grid-cols-[1.3fr_1fr_1fr_1.25fr] items-center border-t border-zinc-100 text-xs sm:text-[13px]">
          <div className="px-3 sm:px-4 py-2.5 font-medium text-zinc-600">{row.label}</div>
          <div className="px-2 sm:px-4 py-2.5 text-right text-zinc-800 tabular-nums">{fmtSpec(item.ordered?.[row.key], row.dp, row.unit)}</div>
          <div className="px-2 sm:px-4 py-2.5 text-right font-semibold text-zinc-900 tabular-nums">
            {item.delivered ? fmtSpec(item.delivered[row.key], row.dp, row.unit) : <span className="font-normal text-zinc-400">Pending</span>}
          </div>
          <div className="px-2 sm:px-4 py-2.5 text-right">
            <DiffChip value={item.difference?.[row.key]} ordered={item.ordered?.[row.key]} dp={row.dp} unit={row.unit} />
          </div>
        </div>
      ))}
    </div>
  );
}
