// Store status from the dashboard (Dashboard → Stores → "Status on website").
// "open" shows nothing; the other two show a small pill.
const LABELS = {
  opening_soon: { text: "Opening Soon", cls: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  temporarily_closed: { text: "Temporarily Closed", cls: "bg-red-50 text-red-700 border-red-200" },
};

export default function StoreStatusPill({ status, className = "" }) {
  const s = LABELS[status];
  if (!s) return null;
  return (
    <span
      className={`ml-2 inline-flex items-center rounded-full border px-2 py-0.5 align-middle font-figtree text-[11px] font-semibold ${s.cls} ${className}`}
    >
      {s.text}
    </span>
  );
}
