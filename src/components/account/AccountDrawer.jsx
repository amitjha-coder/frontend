"use client";

import Image from "next/image";
import Link from "next/link";
import { LogOut, X } from "lucide-react";
import { SheetClose } from "@/components/ui/sheet";

const FOCUS = "outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#5A413F]";

// Account menu for phones and tablets (the desktop sidebar is SidebarNav in admin/layout.js).
export default function AccountDrawer({ links, pathname, user, avatar, onClose, onSignOut }) {
  const name = [user?.firstName || user?.first_name, user?.lastName || user?.last_name].filter(Boolean).join(" ") || user?.name || "My Account";
  const contact = user?.mobile || user?.phone || user?.email || "";

  return (
    <div className="flex h-full min-h-0 flex-col bg-white">
      <div className="flex items-center gap-3 border-b border-zinc-100 py-4 pr-2 pl-5">
        <span className="relative flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#FEF5F1] text-sm font-semibold text-[#5A413F]">
          {avatar ? <Image src={avatar} alt="" fill unoptimized className="object-cover" /> : name.charAt(0).toUpperCase()}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-zinc-900">{name}</p>
          {contact && <p className="mt-0.5 truncate text-xs text-zinc-500">{contact}</p>}
        </div>
        <SheetClose className={`flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-zinc-500 active:bg-zinc-100 ${FOCUS}`}>
          <X size={20} aria-hidden="true" />
          <span className="sr-only">Close menu</span>
        </SheetClose>
      </div>

      <nav aria-label="Account" className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2">
        {links.map(({ name: label, href, icon: Icon }) => {
          const isActive = href === "/admin" ? pathname === "/admin" : pathname === href || pathname.startsWith(`${href}/`);
          return (
            <Link
              key={href}
              prefetch={false}
              href={href}
              onClick={onClose}
              aria-current={isActive ? "page" : undefined}
              className={`flex min-h-11 items-center gap-3.5 rounded-xl px-3 text-sm transition-colors ${FOCUS} ${
                isActive ? "bg-[#FEF5F1] font-semibold text-[#5A413F]" : "font-medium text-zinc-700 active:bg-zinc-50"
              }`}
            >
              <Icon size={19} strokeWidth={1.75} className={`shrink-0 ${isActive ? "text-[#5A413F]" : "text-zinc-500"}`} aria-hidden="true" />
              {label}
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-zinc-100 p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
        <button
          type="button"
          onClick={() => {
            onClose();
            onSignOut();
          }}
          className={`flex min-h-11 w-full cursor-pointer items-center gap-3.5 rounded-xl px-3 text-sm font-medium text-red-600 transition-colors active:bg-red-50 ${FOCUS}`}
        >
          <LogOut size={19} strokeWidth={1.75} className="shrink-0" aria-hidden="true" />
          Sign Out
        </button>
      </div>
    </div>
  );
}
