"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, CheckCircle2, Info, Loader2, Repeat } from "lucide-react";
import { toast } from "react-toastify";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { createSchemeInstallmentOrder, fetchSchemeInstallmentStatus, verifySchemeInstallment } from "@/lib/api";
import { pushPromoClick } from "@/lib/gtm";
import { SCHEME_GRACE_DAYS, addDays, formatDay, istDay, payWindow, schemeSummary } from "@/lib/schemeSchedule";

const RAZORPAY_SRC = "https://checkout.razorpay.com/v1/checkout.js";

function loadRazorpay() {
  if (window.Razorpay) return Promise.resolve(true);
  return new Promise((resolve) => {
    const script = document.createElement("script");
    script.src = RAZORPAY_SRC;
    script.async = true;
    script.onload = () => resolve(Boolean(window.Razorpay));
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

const rupees = (value) => `₹${Number(value || 0).toLocaleString("en-IN")}`;
const schemeNumber = (s) => s.scheme_unique_code || s.document_no || "";
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const BADGES = {
  paid: ["Paid", "bg-emerald-50 text-emerald-700 border-emerald-200", "bg-emerald-500"],
  due: ["Due", "bg-amber-50 text-amber-700 border-amber-200", "bg-amber-500"],
  overdue: ["Overdue", "bg-red-50 text-red-600 border-red-200", "bg-red-500"],
  active: ["Active", "bg-emerald-50 text-emerald-700 border-emerald-200", "bg-emerald-500"],
  complete: ["Completed", "bg-[#FEF5F1] text-[#5A413F] border-[#EBD8C8]", "bg-[#B77767]"],
  inactive: ["Inactive", "bg-zinc-50 text-zinc-600 border-zinc-200", "bg-zinc-400"],
};

function Badge({ type }) {
  const [label, tone, dot] = BADGES[type];
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold whitespace-nowrap ${tone}`}>
      <span className={`size-1.5 shrink-0 rounded-full ${dot}`} aria-hidden="true" />
      {label}
    </span>
  );
}

const schemeBadge = (scheme, summary) =>
  Number(scheme.scheme_status) !== 1 ? "inactive" : summary.total > 0 && !summary.next ? "complete" : "active";

function Progress({ summary }) {
  return (
    <div>
      <div className="flex items-end justify-between gap-4">
        <div>
          <p className="text-xs text-zinc-500 sm:text-sm">Saved so far</p>
          <p className="mt-0.5 text-2xl font-bold sm:mt-1 sm:text-3xl tracking-tight text-zinc-900 tabular-nums">{rupees(summary.paidAmount)}</p>
        </div>
        <p className="pb-0.5 text-xs font-medium text-zinc-600 sm:pb-1 sm:text-sm">
          {summary.paidCount} of {summary.total} paid
        </p>
      </div>
      <div className="mt-3 flex gap-1 sm:mt-4" aria-hidden="true">
        {summary.rows.map((row) => (
          <span
            key={row.scheme_monthly_details_id ?? row.number}
            className={`h-1 flex-1 rounded-full ${
              row.status === "paid" ? "bg-[#5A413F]" : row.status === "overdue" ? "bg-red-400" : row.status === "due" ? "bg-amber-400" : "bg-[#EFE6DF]"
            }`}
          />
        ))}
      </div>
    </div>
  );
}

const PRIMARY =
  "inline-flex items-center justify-center gap-2 rounded-xl bg-[#5A413F] font-semibold text-white transition-colors hover:bg-[#463231] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer";

function Stat({ label, value }) {
  return (
    <div className="flex items-baseline justify-between gap-4 sm:block sm:py-0">
      <dt className="text-[13px] text-zinc-500 sm:text-sm">{label}</dt>
      <dd className="text-[13px] font-semibold text-zinc-900 tabular-nums sm:mt-1 sm:text-base">{value}</dd>
    </div>
  );
}

function NextPayment({ next, status, loading, paying, error, onPay, onRetry }) {
  const late = next.status === "overdue";
  const due = late || next.status === "due";
  const tone = late ? "bg-red-50" : "bg-[#FEF5F1]";
  let note;
  if (late) note = `The ${SCHEME_GRACE_DAYS}-day grace period ended on ${formatDay(addDays(next.day, SCHEME_GRACE_DAYS))}.`;
  else if (due && status?.autopay_active) note = "Autopay is on, so this will be collected automatically. Pay yourself only if you want to turn autopay off.";
  else if (due) note = `You can pay on any day until ${formatDay(addDays(next.day, SCHEME_GRACE_DAYS))}.`;
  else if (status?.autopay_active) note = "Autopay is on, so this will be collected automatically.";
  else note = `You can pay on any day from ${payWindow(next.day)}.`;

  const message = status?.message || error;
  return (
    <section className={`rounded-xl p-4 sm:rounded-2xl sm:p-5 ${tone}`} aria-live="polite">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-medium text-[#5A413F] sm:text-sm">
            {due ? `Installment ${next.number} is ${late ? "overdue" : "ready to pay"}` : "Next installment"}
          </p>
          <p className="mt-0.5 text-lg font-bold text-zinc-900 sm:mt-1 sm:text-xl tabular-nums">
            {rupees(next.month_amount)}
          </p>
          {!message && <p className={`mt-0.5 text-xs sm:mt-1 sm:text-sm ${late ? "text-red-700" : "text-zinc-600"}`}>{note}</p>}
        </div>
        {due && !message && (
          <button onClick={onPay} disabled={loading || paying || !status?.can_pay} className={`${PRIMARY} min-h-12 w-full px-8 text-base sm:w-auto`}>
            {(loading || paying) && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
            {paying ? "Processing" : loading ? "Checking" : "Pay now"}
          </button>
        )}
      </div>
      {message && (
        <div className="mt-3 flex items-start gap-2 text-xs leading-relaxed sm:mt-4 sm:border-t sm:border-black/5 sm:pt-4 sm:text-sm text-zinc-700">
          <Info size={16} className="mt-0.5 shrink-0 text-[#5A413F]" aria-hidden="true" />
          <p>
            {message}{" "}
            {error && (
              <button onClick={onRetry} className="cursor-pointer font-semibold text-[#5A413F] underline underline-offset-4">
                Check again
              </button>
            )}
          </p>
        </div>
      )}
    </section>
  );
}

const dateLabel = (row) => {
  if (row.status === "paid" && row.paid_on_date) {
    const late = Number(row.delay_days);
    return `Paid on ${formatDay(istDay(row.paid_on_date))}${late > 0 ? ` · ${late} ${late === 1 ? "day" : "days"} late` : ""}`;
  }
  if (row.status === "overdue") return `Overdue since ${formatDay(row.day)}`;
  if (row.status === "waiting") return "Pay the earlier month first";
  return `Pay ${payWindow(row.day)}`;
};

// Tick when paid, dotted ring for the month to pay next; later months are a small dot on phones, an empty ring on desktop.
function Marker({ status, isNext }) {
  if (status === "paid") {
    return (
      <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white">
        <Check size={14} strokeWidth={3} aria-hidden="true" />
      </span>
    );
  }
  if (isNext) {
    const [ring, dot] =
      status === "overdue" ? ["border-red-500", "bg-red-500"] : status === "due" ? ["border-amber-500", "bg-amber-500"] : ["border-[#5A413F]", "bg-[#5A413F]"];
    return (
      <span className={`flex size-6 shrink-0 items-center justify-center rounded-full border-2 bg-white ${ring}`}>
        <span className={`size-2 rounded-full ${dot}`} />
      </span>
    );
  }
  return <span className="block size-2.5 shrink-0 rounded-full bg-zinc-200 sm:size-6 sm:border-2 sm:border-zinc-200 sm:bg-white" />;
}

// Half of the line joining two markers; shares their column so it is always centred.
function Line({ hidden, paid }) {
  return <span className={`block w-px flex-1 sm:w-0.5 ${hidden ? "" : paid ? "bg-emerald-600" : "bg-zinc-200"}`} aria-hidden="true" />;
}

const CHECK_FAILED = "We could not check your payment status right now.";

// One scheme, complete on one screen: savings, next payment and every installment.
export function SchemeCard({ scheme, user, onChange }) {
  const active = Number(scheme.scheme_status) === 1;
  const [status, setStatus] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(active);
  const [paying, setPaying] = useState(false);
  const [confirmAutopay, setConfirmAutopay] = useState(false);
  const enrollmentId = scheme.scheme_enrollment_id;

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetchSchemeInstallmentStatus(enrollmentId);
      // apiFetch returns (not throws) "not found" answers.
      if (!res?.scheme) throw new Error(CHECK_FAILED);
      setStatus(res);
      onChange?.(res.scheme);
    } catch (err) {
      setStatus(null);
      setError(/not found/i.test(err?.message || "") ? CHECK_FAILED : err?.message || CHECK_FAILED);
    } finally {
      setLoading(false);
    }
  }, [enrollmentId, onChange]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (active) refresh();
  }, [active, refresh]);

  const showResult = (result) => {
    if (result === "recorded") toast.success("Installment paid. Your scheme is updated.");
    else toast.info("Payment received. We are updating your scheme, so please do not pay again.");
  };

  const startPayment = async (turnOffAutopay) => {
    setConfirmAutopay(false);
    setPaying(true);
    try {
      if (!(await loadRazorpay())) throw new Error("The payment page could not load. Please try again.");
      const order = await createSchemeInstallmentOrder({ enrollment_id: enrollmentId, turn_off_autopay: turnOffAutopay });
      if (order?.already_paid) {
        showResult(order.status);
        setPaying(false);
        await refresh();
        return;
      }
      if (!order?.order_id) throw new Error(order?.error || "Could not start the payment.");

      const checkout = new window.Razorpay({
        key: order.key,
        order_id: order.order_id,
        amount: order.amount,
        currency: order.currency,
        timeout: 900,
        name: "Lucira Jewelry",
        description: `Installment ${order.installment_number} · ${order.scheme_code}`,
        prefill: {
          name: [user?.firstName, user?.lastName].filter(Boolean).join(" ") || user?.name || "",
          email: user?.email || "",
          contact: user?.phone || user?.mobile || "",
        },
        theme: { color: "#5A413F" },
        handler: async (response) => {
          try {
            const result = await verifySchemeInstallment(response);
            if (!result?.success) throw new Error(result?.error);
            showResult(result.status);
          } catch (err) {
            // Money may have left the account: never invite a second payment here.
            toast.info(err?.message || "We are confirming your payment. Please do not pay again.");
          } finally {
            setPaying(false);
            await refresh();
          }
        },
        modal: {
          ondismiss: () => {
            setPaying(false);
            refresh();
          },
        },
      });
      checkout.open();
    } catch (err) {
      toast.error(err?.message || "Could not start the payment.");
      setPaying(false);
      refresh();
    }
  };

  const summary = schemeSummary(scheme);
  const { rows, next } = summary;
  const badge = schemeBadge(scheme, summary);

  // Only the earliest unpaid month can be paid, and only once the backend confirms it is due.
  const canPayNow = active && (next?.status === "due" || next?.status === "overdue") && Boolean(status?.can_pay) && !status?.message && !error && !loading && !paying;

  const onPay = () => {
    try {
      pushPromoClick({
        creative_name: "scheme installment pay now",
        location_id: "account_schemes",
        promo_id: schemeNumber(scheme),
        promo_name: `Installment ${next?.number ?? ""}`,
      });
    } catch {}
    if (status?.autopay_active) setConfirmAutopay(true);
    else startPayment(false);
  };

  return (
    <article className="overflow-hidden rounded-2xl sm:rounded-3xl border border-zinc-200/70 bg-white shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
      <div className="flex flex-col gap-5 p-4 sm:gap-6 sm:p-8">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-base font-bold text-zinc-900 sm:text-xl">{scheme.scheme_code || "Vault of Dreams"}</h3>
            <p className="mt-0.5 text-xs text-zinc-500 sm:text-sm">{schemeNumber(scheme)}</p>
          </div>
          <Badge type={badge} />
        </div>

        {summary.total > 0 && <Progress summary={summary} />}

        {badge === "active" && next && (
          <NextPayment next={next} status={status} loading={loading} paying={paying} error={error} onPay={onPay} onRetry={refresh} />
        )}
        {badge === "complete" && (
          <p className="flex items-center gap-2 rounded-2xl bg-emerald-50 p-5 text-sm font-medium text-emerald-800">
            <CheckCircle2 size={18} className="shrink-0" aria-hidden="true" />
            All installments are paid.
          </p>
        )}

        <dl className="space-y-2.5 sm:flex sm:gap-10 sm:space-y-0 lg:gap-16">
          <Stat label="Monthly installment" value={rupees(scheme.scheme_amount)} />
          <Stat label="Left to pay" value={rupees(summary.pendingAmount)} />
          {Number(scheme.scheme_bonus_value) > 0 && <Stat label="Lucira bonus" value={rupees(scheme.scheme_bonus_value)} />}
          {scheme.maturity_year && MONTHS[scheme.maturity_month - 1] && (
            <Stat label="Matures" value={`${MONTHS[scheme.maturity_month - 1]} ${scheme.maturity_year}`} />
          )}
        </dl>
        {status?.autopay_active && (
          <p className="flex items-center gap-2 text-sm text-zinc-600">
            <Repeat size={15} className="shrink-0 text-[#5A413F]" aria-hidden="true" />
            Autopay is on for this scheme.
          </p>
        )}
      </div>

      <section className="border-t border-zinc-100 px-4 py-5 sm:p-8">
        <h4 className="text-base font-bold text-zinc-900">Schemes</h4>
        {rows.length === 0 ? (
          <p className="py-10 text-center text-sm text-zinc-500">No installments are available for this scheme yet.</p>
        ) : (
          <ol className="mt-2 sm:mt-4">
            {rows.map((row, i) => {
              const highlight = row.isNext && badge === "active";
              const canPay = row.isNext && canPayNow;
              return (
                <li
                  key={row.scheme_monthly_details_id ?? row.number}
                  className={`flex min-h-[72px] items-center gap-4 rounded-xl sm:-mx-3 sm:min-h-16 sm:gap-4 sm:px-3 ${highlight ? "sm:bg-[#FEF5F1]" : ""}`}
                >
                  <span className="flex w-6 shrink-0 flex-col items-center self-stretch">
                    <Line hidden={i === 0} paid={rows[i - 1]?.status === "paid"} />
                    <Marker status={row.status} isNext={highlight} />
                    <Line hidden={i === rows.length - 1} paid={row.status === "paid"} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className={`text-sm ${row.status === "paid" || highlight ? "font-semibold text-zinc-900" : "font-medium text-zinc-600"}`}>Month {row.number}</p>
                    <p className={`mt-1 text-xs sm:mt-0.5 ${row.status === "overdue" ? "font-medium text-red-700" : "text-zinc-500"}`}>{dateLabel(row)}</p>
                  </div>
                  {/* Phones show one thing per row: Pay now on the next month, the amount on the others. */}
                  <div className="flex shrink-0 items-center sm:flex-row-reverse sm:gap-6">
                    <span
                      className={`text-right text-sm tabular-nums sm:block sm:w-20 sm:font-semibold ${highlight ? "hidden" : ""} ${
                        row.status === "paid" || highlight ? "font-semibold text-zinc-900" : "text-zinc-500 sm:text-zinc-600"
                      }`}
                    >
                      {rupees(row.month_amount)}
                    </span>
                    {row.status === "paid" ? (
                      <span className="hidden sm:inline-flex">
                        <Badge type="paid" />
                      </span>
                    ) : active ? (
                      <button
                        onClick={onPay}
                        disabled={!canPay}
                        aria-label={`Pay now for month ${row.number}`}
                        className={`min-h-10 cursor-pointer rounded-lg bg-[#5A413F] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#463231] disabled:cursor-not-allowed disabled:bg-zinc-100 disabled:text-zinc-500 sm:block sm:min-h-9 ${
                          highlight ? "" : "hidden"
                        }`}
                      >
                        Pay now
                      </button>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ol>
        )}
        {badge === "active" && next && (
          <p className="mt-3 text-[11px] leading-relaxed text-zinc-500 sm:mt-4 sm:text-xs">
            Pay on any day between the dates shown. After the last date the installment is marked overdue, but you can still pay it.
          </p>
        )}
      </section>

      <Dialog open={confirmAutopay} onOpenChange={setConfirmAutopay}>
        <DialogContent className="max-w-md rounded-2xl p-6">
          <DialogTitle className="text-lg font-bold text-zinc-900">Turn off autopay to pay yourself?</DialogTitle>
          <DialogDescription className="text-sm leading-relaxed text-zinc-600">
            This makes sure you are not charged twice for the same month. Autopay will stop for this scheme and cannot be
            turned back on, so you will pay the remaining installments here each month.
          </DialogDescription>
          <div className="mt-2 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <button
              onClick={() => setConfirmAutopay(false)}
              className="cursor-pointer rounded-xl border border-zinc-200 px-5 py-2.5 text-sm font-semibold text-zinc-700 hover:bg-zinc-50"
            >
              Keep autopay
            </button>
            <button onClick={() => startPayment(true)} className={`${PRIMARY} px-5 py-2.5 text-sm`}>
              Turn off and pay
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </article>
  );
}
