// Vault of Dreams dates. All comparisons use the calendar day in India.
const IST_OFFSET_MS = 330 * 60 * 1000;

// Days after the due date before an unpaid installment is overdue.
// Keep in step with GRACE_DAYS in the backend (lib/schemeInstallments.js).
export const SCHEME_GRACE_DAYS = 7;

// "YYYY-MM-DD" in India. OrnaVerse dates without a zone are UTC.
export function istDay(value) {
  if (!value) return "";
  const raw = value instanceof Date ? value.toISOString() : String(value);
  const d = new Date(/(Z|[+-]\d{2}:?\d{2})$/i.test(raw) ? raw : `${raw}Z`);
  return Number.isNaN(d.getTime()) ? "" : new Date(d.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

export const addDays = (day, n) =>
  new Date(Date.parse(`${day}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

export const formatDay = (day) =>
  day
    ? new Date(`${day}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })
    : "—";

// The days an installment can be paid on time: "1 Mar to 8 Mar 2027".
export function payWindow(day) {
  if (!day) return "—";
  const end = addDays(day, SCHEME_GRACE_DAYS);
  const start = formatDay(day);
  return `${day.slice(0, 4) === end.slice(0, 4) ? start.slice(0, -5) : start} to ${formatDay(end)}`;
}

// `date` plus `months`, clamped to the month's last day: 29 Dec → 29 Jan → 28 Feb → 29 Mar.
// Plain setMonth turns 29 Feb 2027 into 1 Mar, giving two installments in March and none in February.
export function addMonthsIST(date, months) {
  const s = new Date(new Date(date).getTime() + IST_OFFSET_MS);
  const y = s.getUTCFullYear();
  const m = s.getUTCMonth() + months;
  const lastDay = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const t = Date.UTC(y, m, Math.min(s.getUTCDate(), lastDay),
    s.getUTCHours(), s.getUTCMinutes(), s.getUTCSeconds(), s.getUTCMilliseconds());
  return new Date(t - IST_OFFSET_MS);
}

export function buildSchemeMonths(start, tenure, amount) {
  return Array.from({ length: tenure }, (_, i) => {
    const due = addMonthsIST(start, i);
    return { month_id: Number(istDay(due).slice(5, 7)), month_amount: amount, due_date: due.toISOString() };
  });
}

// Installments in due order with a display status:
// paid | due (payable now) | overdue (payable now, past grace) | waiting (an earlier month comes first) | upcoming
export function schemeRows(scheme, today = istDay(new Date())) {
  const months = [...(scheme?.scheme_monthly_details || [])]
    .map((m) => ({ ...m, day: istDay(m.due_date) }))
    .sort((a, b) => a.day.localeCompare(b.day));
  const firstUnpaid = months.findIndex((m) => !m.payment_made);
  return months.map((m, i) => {
    let status = "upcoming";
    if (m.payment_made) status = "paid";
    else if (m.day && m.day <= today) {
      const late = today > addDays(m.day, SCHEME_GRACE_DAYS);
      status = i !== firstUnpaid ? "waiting" : late ? "overdue" : "due";
    }
    return { ...m, number: i + 1, status, isNext: i === firstUnpaid };
  });
}

export function schemeSummary(scheme, today) {
  const rows = schemeRows(scheme, today);
  const sum = (list) => list.reduce((t, r) => t + Number(r.month_amount || 0), 0);
  const paid = rows.filter((r) => r.status === "paid");
  return {
    rows,
    total: rows.length,
    paidCount: paid.length,
    paidAmount: sum(paid),
    pendingAmount: sum(rows) - sum(paid),
    next: rows.find((r) => r.isNext) || null,
  };
}
