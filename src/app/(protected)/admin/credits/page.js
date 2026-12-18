"use client";

import { useEffect, useMemo, useState } from "react";
import { useSelector } from "react-redux";
import Link from "next/link";
import { toast } from "react-toastify";
import {
  Wallet, Download, Loader2, Store, Receipt, RefreshCcw, Repeat, Coins, PiggyBank, CalendarDays,
  ShoppingBag, ChevronDown, MapPin, Smartphone, BadgeCheck, Link2,
} from "lucide-react";
import { fetchCustomerCredits, downloadCreditDocument } from "@/lib/api";

// My Credits — every balance the customer can spend at a Lucira store, read live from OrnaVerse by the
// backend (GET /api/customer/credits): credit notes from returns, exchange/buyback credit, advances
// paid against orders, and gold-scheme balances. Grouped by kind, each kind explained in plain words.

const GROUPS = [
  {
    key: "credit",
    types: ["credit_note", "exchange", "buyback", "other"],
    title: "Credit notes",
    icon: Receipt,
    tint: "bg-rose-50 text-rose-600 ring-rose-100",
    bar: "bg-rose-500",
    explain: "Issued when you return, exchange or sell back a piece. Use it towards any new purchase.",
  },
  {
    key: "advance",
    types: ["advance"],
    title: "Advances",
    icon: Coins,
    tint: "bg-amber-50 text-amber-600 ring-amber-100",
    bar: "bg-amber-500",
    explain: "Money you paid in advance at a store, usually for a custom or made-to-order piece. It is adjusted when that order is billed.",
  },
  {
    key: "scheme",
    types: ["scheme"],
    title: "Scheme balances",
    icon: PiggyBank,
    tint: "bg-violet-50 text-violet-600 ring-violet-100",
    bar: "bg-violet-500",
    explain: "What you have saved in a Lucira gold savings scheme, redeemable against jewellery.",
  },
];

const TYPE_ICON = { credit_note: Receipt, exchange: Repeat, buyback: RefreshCcw, advance: Coins, scheme: PiggyBank };

const inr = (n) => `₹${Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
const fmtDate = (d) => {
  const date = d ? new Date(d) : null;
  return date && !Number.isNaN(date.getTime())
    ? date.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })
    : "—";
};

function Fact({ icon: Icon, label, children }) {
  return (
    <div className="min-w-0">
      <p className="text-[10px] font-black uppercase tracking-[0.15em] text-zinc-400 mb-1 flex items-center gap-1.5">
        <Icon size={11} /> {label}
      </p>
      <p className="text-sm font-semibold text-zinc-800 truncate">{children}</p>
    </div>
  );
}

function CreditCard({ credit, group, onDownload, downloading }) {
  const Icon = TYPE_ICON[credit.type] ?? Wallet;
  const used = Math.max(0, credit.amount - credit.balance);
  const pctLeft = credit.amount > 0 ? Math.round((credit.balance / credit.amount) * 100) : 100;
  const status = used > 0.005 ? "Partly used" : "Fully available";

  return (
    <article className="bg-white rounded-2xl border border-zinc-100 hover:shadow-md transition-shadow duration-300 overflow-hidden">
      <div className="p-5 md:p-7 flex flex-col lg:flex-row gap-6">
        {/* Identity */}
        <div className="flex gap-4 lg:w-[38%] min-w-0">
          <div className={`size-12 rounded-2xl ring-1 flex items-center justify-center shrink-0 ${group.tint}`}>
            <Icon size={22} />
          </div>
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="font-figtree text-base font-bold text-zinc-900">{credit.label}</h4>
              <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full ${used > 0.005 ? "bg-amber-50 text-amber-700" : "bg-emerald-50 text-emerald-700"}`}>
                {status}
              </span>
            </div>
            <p className="text-xs font-semibold text-zinc-500 tracking-wide">No. {credit.documentNo}</p>
            {credit.hint && <p className="text-xs text-zinc-400 font-medium">{credit.hint}</p>}
          </div>
        </div>

        {/* Facts */}
        <div className="grid grid-cols-2 gap-x-6 gap-y-4 flex-1">
          <Fact icon={CalendarDays} label="Issued on">{fmtDate(credit.documentDate)}</Fact>
          <Fact icon={Store} label="Issued at">{credit.store || "Lucira Jewelry"}</Fact>
          <Fact icon={Wallet} label="Original value">{inr(credit.amount)}</Fact>
          <Fact icon={BadgeCheck} label="Used so far">{used > 0.005 ? inr(used) : "Nothing yet"}</Fact>
        </div>

        {/* Balance */}
        <div className="lg:w-56 lg:border-l lg:border-zinc-100 lg:pl-6 flex flex-col justify-center">
          <p className="text-[10px] font-black uppercase tracking-[0.15em] text-zinc-400 mb-1">Available to use</p>
          <p className="font-figtree text-3xl font-bold text-primary tracking-tight">{inr(credit.balance)}</p>
          <div className="mt-3 h-1.5 rounded-full bg-zinc-100 overflow-hidden" aria-hidden="true">
            <div className={`h-full rounded-full ${group.bar}`} style={{ width: `${pctLeft}%` }} />
          </div>
          <p className="mt-1.5 text-[11px] text-zinc-400 font-medium">{pctLeft}% of the original value left</p>
        </div>
      </div>

      {(credit.note || credit.linkedTo || credit.downloadable) && (
        <div className="px-5 md:px-7 py-4 bg-zinc-50/70 border-t border-zinc-100 flex flex-col md:flex-row md:items-center gap-3 md:justify-between">
          <div className="space-y-1.5 min-w-0">
            {credit.linkedTo && (
              <p className="text-xs text-zinc-600 font-medium flex items-start gap-2">
                <Link2 size={14} className="shrink-0 mt-0.5 text-amber-600" />
                <span>
                  Attached to your {credit.linkedTo.kind} <span className="font-bold text-zinc-800">{credit.linkedTo.documentNo}</span>
                  {credit.linkedTo.total ? <> (value {inr(credit.linkedTo.total)}{credit.linkedTo.due > 0.005 ? <>, {inr(credit.linkedTo.due)} still due</> : null})</> : null}
                  {" "}— it will be adjusted when this {credit.linkedTo.kind} is billed.
                </span>
              </p>
            )}
            {credit.note && (
              <p className="text-xs text-zinc-500 font-medium">
                <span className="font-bold text-zinc-600">Store note:</span> {credit.note}
              </p>
            )}
          </div>
          {credit.downloadable && (
            <button
              type="button"
              onClick={() => onDownload(credit)}
              disabled={downloading}
              className="shrink-0 flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-white border border-zinc-200 text-[11px] font-black uppercase tracking-widest text-zinc-700 hover:border-primary hover:text-primary transition-colors disabled:opacity-50"
            >
              {downloading ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
              {credit.type === "advance" ? "Download receipt" : "Download document"}
            </button>
          )}
        </div>
      )}
    </article>
  );
}

const STEPS = [
  { icon: MapPin, title: "Visit any Lucira store", text: "Your credits are linked to your Lucira account and work at every store." },
  { icon: Smartphone, title: "Share your mobile number", text: "Our team finds your account and shows the credits available to you." },
  { icon: ShoppingBag, title: "Use it at billing", text: "Choose how much to apply. Anything left stays here for next time." },
];

const FAQS = [
  { q: "What is a credit note?", a: "A credit note is the value given back to you when you return, exchange or sell back a piece. Instead of cash, the amount is kept as credit on your account that you can spend on your next purchase." },
  { q: "Why is my advance shown here?", a: "An advance is money you paid before your order was billed — usually for a custom or made-to-order piece. It is held on your account and adjusted automatically when that order is invoiced." },
  { q: "Can I use part of a credit?", a: "Yes. Use as much as you need; the remaining balance stays on your account and is shown here." },
  { q: "My balance looks different from what I expected", a: "Balances update as soon as a credit is used at a store. If something doesn't look right, contact our customer care team with the credit number shown on the card." },
];

export default function CreditsPage() {
  const { accessToken } = useSelector((state) => state.user);
  const [state, setState] = useState({ loading: true, error: null, linked: false, total: 0, credits: [] });
  const [downloadingId, setDownloadingId] = useState(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      if (!accessToken || accessToken.startsWith("simulated_")) {
        setState((s) => ({ ...s, loading: false }));
        return;
      }
      try {
        const data = await fetchCustomerCredits(accessToken);
        if (cancelled) return;
        if (!data || data.error) throw new Error(data?.error || "Could not load your credits.");
        setState({ loading: false, error: null, linked: !!data.linked, total: data.total || 0, credits: data.credits || [] });
      } catch (err) {
        if (!cancelled) setState((s) => ({ ...s, loading: false, error: err?.message || "Could not load your credits." }));
      }
    }
    load();
    return () => { cancelled = true; };
  }, [accessToken]);

  const groups = useMemo(() => GROUPS.map((g) => {
    const items = state.credits.filter((c) => g.types.includes(c.type));
    return { ...g, items, total: items.reduce((t, c) => t + c.balance, 0) };
  }), [state.credits]);

  const handleDownload = async (credit) => {
    if (downloadingId) return;
    setDownloadingId(credit.id);
    try {
      const { blob, filename } = await downloadCreditDocument(credit.id, accessToken);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      toast.error(err?.message || "Couldn't download the document. Try again.");
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700">
      <header>
        <h2 className="font-abhaya text-3xl md:text-[34px] font-bold text-primary leading-tight">My credits</h2>
        <p className="text-sm text-zinc-500 mt-0.5 max-w-2xl">
          Credit notes, advances and scheme balances you can use at any Lucira store.
        </p>
      </header>

      {state.loading ? (
        <div className="flex items-center justify-center gap-3 py-24 text-zinc-400">
          <Loader2 size={20} className="animate-spin" /> <span className="text-sm font-medium">Fetching your credits…</span>
        </div>
      ) : state.error ? (
        <div className="bg-white rounded-2xl border border-rose-100 p-10 text-center space-y-2">
          <p className="font-bold text-zinc-900">We couldn&apos;t load your credits</p>
          <p className="text-sm text-zinc-500">{state.error}</p>
        </div>
      ) : (
        <>
          {/* Summary */}
          <section className="bg-white rounded-2xl border border-zinc-100 flex flex-col md:flex-row">
            <div className="px-5 py-4 md:px-6 md:py-5 md:w-[34%] border-b md:border-b-0 md:border-r border-zinc-100">
              <p className="text-xs font-medium text-zinc-500 flex items-center gap-1.5">
                <Wallet size={13} /> Total you can use
              </p>
              <p className="font-figtree text-2xl md:text-[28px] font-bold text-primary leading-tight mt-1">{inr(state.total)}</p>
              <p className="text-[11px] text-zinc-400 mt-0.5">
                {state.credits.length
                  ? `Across ${state.credits.length} ${state.credits.length === 1 ? "credit" : "credits"}`
                  : "No balance right now"}
              </p>
            </div>

            <div className="grid grid-cols-3 flex-1 divide-x divide-zinc-100">
              {groups.map((g) => {
                const Icon = g.icon;
                return (
                  <div key={g.key} className="px-3 py-4 md:px-5 md:py-5 min-w-0">
                    <p className="text-[11px] md:text-xs font-medium text-zinc-500 flex items-center gap-1.5 truncate">
                      <Icon size={13} className="shrink-0 text-zinc-400" /> {g.title}
                    </p>
                    <p className="font-figtree text-base md:text-lg font-bold text-zinc-900 mt-1">{inr(g.total)}</p>
                    <p className="text-[11px] text-zinc-400 mt-0.5">
                      {g.items.length} {g.items.length === 1 ? "item" : "items"}
                    </p>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Credits by kind */}
          {state.credits.length > 0 ? (
            groups.filter((g) => g.items.length).map((g) => (
              <section key={g.key} className="space-y-4">
                <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-1">
                  <h3 className="font-figtree text-lg font-bold text-zinc-900 flex items-center gap-2">
                    {g.title}
                    <span className="px-2 py-0.5 rounded-md bg-zinc-100 text-zinc-500 text-[10px] font-bold">{g.items.length}</span>
                  </h3>
                  <p className="text-xs md:text-sm text-zinc-500 font-medium md:max-w-xl md:text-right">{g.explain}</p>
                </div>
                <div className="space-y-4">
                  {g.items.map((credit) => (
                    <CreditCard
                      key={credit.id}
                      credit={credit}
                      group={g}
                      onDownload={handleDownload}
                      downloading={downloadingId === credit.id}
                    />
                  ))}
                </div>
              </section>
            ))
          ) : (
            <div className="bg-white rounded-2xl border border-zinc-100 p-8 md:p-10 text-center space-y-3">
              <div className="size-14 mx-auto rounded-2xl bg-zinc-50 flex items-center justify-center text-zinc-400">
                <Wallet size={26} />
              </div>
              <p className="font-figtree text-lg font-bold text-zinc-900">No credits on your account yet</p>
              <p className="text-sm text-zinc-500 max-w-md mx-auto">
                When you return or exchange a piece, pay an advance, or save in a gold scheme at a Lucira store, the balance
                will show up here automatically.
              </p>
              <Link prefetch={false} href="/admin/orders" className="inline-block pt-2 text-xs font-black uppercase tracking-widest text-primary hover:underline">
                View my orders
              </Link>
            </div>
          )}

          {/* How to use */}
          <section className="bg-white rounded-2xl border border-zinc-100 p-6 md:p-7 space-y-6">
            <h3 className="font-figtree text-lg font-bold text-zinc-900">How to use your credits</h3>
            <ol className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {STEPS.map((step, i) => {
                const Icon = step.icon;
                return (
                  <li key={step.title} className="flex gap-4">
                    <div className="relative size-11 rounded-2xl bg-primary/5 text-primary flex items-center justify-center shrink-0">
                      <Icon size={20} />
                      <span className="absolute -top-1.5 -right-1.5 size-5 rounded-full bg-primary text-white text-[10px] font-bold flex items-center justify-center">{i + 1}</span>
                    </div>
                    <div>
                      <p className="font-bold text-sm text-zinc-900">{step.title}</p>
                      <p className="text-xs text-zinc-500 font-medium leading-relaxed mt-0.5">{step.text}</p>
                    </div>
                  </li>
                );
              })}
            </ol>
          </section>

          {/* FAQ */}
          <section className="space-y-3">
            <h3 className="font-figtree text-lg font-bold text-zinc-900">Good to know</h3>
            <div className="bg-white rounded-2xl border border-zinc-100 divide-y divide-zinc-100 overflow-hidden">
              {FAQS.map((f) => (
                <details key={f.q} className="group px-6 py-4">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-sm font-bold text-zinc-800">
                    {f.q}
                    <ChevronDown size={16} className="shrink-0 text-zinc-400 transition-transform group-open:rotate-180" />
                  </summary>
                  <p className="pt-2 text-sm text-zinc-500 font-medium leading-relaxed">{f.a}</p>
                </details>
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
