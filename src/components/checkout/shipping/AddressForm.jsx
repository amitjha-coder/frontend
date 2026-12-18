"use client";

import { ChevronDownIcon, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { ToggleSwitch } from "@/components/ui/toggle-switch";
import { INDIAN_STATES } from "@/lib/checkout/address-helpers";
import { cleanPhoneInput } from "@/lib/phone";

export function AddressForm({
  form,
  onChange,
  makeDefault,
  onDefaultChange,
  submitLabel,
  onSubmit,
  saving,
  isMobile = false,
  disablePhone = false,
  hideEmail = false,
  formIdSuffix = isMobile ? "mobile" : "desktop",
  isCompanyPurchase = false,
  onCompanyPurchaseChange,
  showCompanyToggle = true,
  isNudged = false,
  buttonRef = null,
  // First-address checkout: the page's own "Save & Proceed" button saves the
  // form, so the form's submit button is left out.
  hideSubmit = false,
  children,
}) {
  const handleCompanyToggle = (next) => {
    onCompanyPurchaseChange?.(next);
    if (!next) {
      onChange("company", "");
      onChange("gstin", "");
    }
  };

  // The state dropdown is a fixed list, but pincode autofill (or a saved
  // address) can return a value that isn't in it — keep that value
  // selectable instead of silently blanking the field.
  const stateOptions =
    form.province && !INDIAN_STATES.includes(form.province) ? [form.province, ...INDIAN_STATES] : INDIAN_STATES;

  const inputClasses = "h-[48px] rounded-[4px] border border-zinc-200 bg-[#FAFAFA] shadow-none font-figtree text-[0.9375rem] lg:text-[1.0625rem] placeholder:text-zinc-400 text-zinc-900 focus-visible:ring-0 focus-visible:ring-offset-0 focus-visible:border-zinc-400 focus-within:ring-0 focus-within:ring-offset-0 focus-within:border-zinc-400";

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        {showCompanyToggle && (
          <div className="col-span-2 flex items-center justify-between gap-4 mb-1">
            <label htmlFor={`company-purchase-${formIdSuffix}`} className="text-[0.875rem] lg:text-[0.9375rem] font-medium font-figtree text-zinc-400 cursor-pointer">
              Purchasing for / under Company
            </label>
            <ToggleSwitch id={`company-purchase-${formIdSuffix}`} checked={isCompanyPurchase} onCheckedChange={handleCompanyToggle} />
          </div>
        )}

        <Input placeholder="First Name *" value={form.firstName} onChange={(e) => onChange("firstName", e.target.value)} className={inputClasses} />
        <Input placeholder="Last Name *" value={form.lastName} onChange={(e) => onChange("lastName", e.target.value)} className={inputClasses} />

        {isCompanyPurchase && (
          <>
            <div className="col-span-2">
              <Input placeholder="Company Name *" value={form.company} onChange={(e) => onChange("company", e.target.value)} className={inputClasses} />
            </div>
            {form.country.trim().toLowerCase() === "india" ? (
              <div className="col-span-2">
                <Input
                  placeholder="GSTIN (Optional)"
                  value={form.gstin}
                  onChange={(e) => onChange("gstin", e.target.value.toUpperCase())}
                  maxLength={15}
                  className={inputClasses}
                />
              </div>
            ) : (
              <div className="hidden" />
            )}
          </>
        )}

        <div className="col-span-2">
          <Input placeholder="Address *" value={form.address1} onChange={(e) => onChange("address1", e.target.value)} className={inputClasses} />
        </div>
        <div className="col-span-2">
          <Input placeholder="Landmark (Optional)" value={form.address2} onChange={(e) => onChange("address2", e.target.value)} className={inputClasses} />
        </div>

        <Input
          placeholder="Pincode *"
          value={form.zip}
          maxLength={6}
          onChange={(e) => {
            const value = e.target.value.replace(/\D/g, "");
            onChange("zip", value);
            if (value.length === 6) {
              fetch(`https://api.postalpincode.in/pincode/${value}`)
                .then((res) => res.json())
                .then((data) => {
                  if (data?.[0]?.Status === "Success" && data[0].PostOffice?.length > 0) {
                    const po = data[0].PostOffice[0];
                    if (!form.city) onChange("city", po.District || po.Block || "");
                    if (!form.province) onChange("province", po.State || "");
                  }
                })
                .catch(() => {});
            }
          }}
          className={inputClasses}
        />
        <Input placeholder="City *" value={form.city} onChange={(e) => onChange("city", e.target.value)} className={inputClasses} />

        <div className="relative w-full">
          <select
            value={form.province}
            onChange={(e) => onChange("province", e.target.value)}
            className={`w-full appearance-none px-3 pr-9 outline-none border cursor-pointer ${inputClasses}`}
          >
            <option value="" disabled className="text-zinc-500">
              State *
            </option>
            {stateOptions.map((state) => (
              <option key={state} value={state} className="text-zinc-900">
                {state}
              </option>
            ))}
          </select>
          <ChevronDownIcon className="text-zinc-500 pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2" aria-hidden="true" />
        </div>
        <Input placeholder="Country/Region" value={form.country} onChange={(e) => onChange("country", e.target.value)} readOnly className={inputClasses} />

        <div className={`col-span-2 flex items-center px-3 has-[input:disabled]:opacity-50 border ${inputClasses}`}>
          <span className="text-[0.9375rem] lg:text-[1rem] font-figtree text-zinc-900 mr-2">+91</span>
          <input
            type="tel"
            placeholder="Phone *"
            value={form.phone}
            maxLength={10}
            onChange={(e) => onChange("phone", cleanPhoneInput(e.target.value))}
            disabled={disablePhone}
            className="h-full grow bg-transparent outline-none text-[0.9375rem] lg:text-[1.0625rem] font-figtree text-zinc-900 placeholder:text-zinc-400 disabled:cursor-not-allowed"
          />
        </div>
        {!hideEmail && (
          <div className="col-span-2">
            <Input
              type="email"
              placeholder="Email (optional)"
              value={form.email}
              onChange={(e) => onChange("email", e.target.value)}
              className={inputClasses}
            />
          </div>
        )}
      </div>

      <div className="flex items-start space-x-3 pt-2">
        <Checkbox id={`make-default-${formIdSuffix}`} checked={makeDefault} onCheckedChange={(checked) => onDefaultChange(Boolean(checked))} className="mt-0.5 border-zinc-300 data-[state=checked]:bg-[#5A413F] data-[state=checked]:border-[#5A413F]" />
        <label htmlFor={`make-default-${formIdSuffix}`} className="text-[0.875rem] lg:text-[0.9375rem] font-figtree font-medium text-zinc-500 cursor-pointer">
          Use this as my Default Shopping Address
        </label>
      </div>

      {isNudged && (
        <div className="flex items-center gap-2 p-3 bg-amber-50 border border-amber-300 rounded-[4px] text-amber-900 text-xs md:text-sm font-figtree font-medium animate-in fade-in slide-in-from-top-1">
          <span className="text-base shrink-0">👉</span>
          <span>Please click <strong>{submitLabel}</strong> below to save this address before continuing to payment.</span>
        </div>
      )}

      {hideSubmit ? null : children ? (
        <div className="flex items-center gap-3 pt-2">
          {children}
          <Button
            ref={buttonRef}
            type="button"
            onClick={onSubmit}
            disabled={saving}
            className={`flex-1 h-[46px] font-figtree font-semibold text-[0.9375rem] lg:text-[1rem] rounded-[4px] transition-all ${
              isNudged
                ? "bg-[#5A413F] text-white ring-4 ring-[#5A413F]/30 shadow-md animate-pulse"
                : "bg-transparent hover:bg-zinc-50 border border-[#5A413F] text-[#5A413F]"
            }`}
          >
            {saving ? <Loader2 className="size-4 animate-spin" /> : submitLabel}
          </Button>
        </div>
      ) : (
        <Button
          ref={buttonRef}
          type="button"
          onClick={onSubmit}
          disabled={saving}
          className={`w-full h-[48px] font-figtree font-semibold text-[0.9375rem] lg:text-[1rem] rounded-[4px] transition-all mt-2 ${
            isNudged
              ? "bg-[#5A413F] text-white ring-4 ring-[#5A413F]/30 shadow-md animate-pulse"
              : "bg-transparent hover:bg-zinc-50 border border-[#5A413F] text-[#5A413F]"
          }`}
        >
          {saving ? <Loader2 className="size-4 animate-spin" /> : submitLabel}
        </Button>
      )}
    </div>
  );
}
