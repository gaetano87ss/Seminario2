"use client";

import { useMemo } from "react";
import Link from "next/link";
import { LogOut, Menu, X } from "lucide-react";
import { useSession } from "@/components/session-provider";
import { BottomNav, DesktopNav, visibleNavItems } from "@/components/layout/nav-items";
import { Crest } from "@/components/brand/crest";
import { Spinner } from "@/components/ui/button";
import { Alert } from "@/components/ui/form";
import { APP_CREDIT, APP_INSTITUTION, APP_NAME, APP_SHORT_INSTITUTION, ROLE_LABELS } from "@/lib/constants";
import { initials, fullName } from "@/lib/utils";
import { useState } from "react";

export function AppShell({ children }: { children: React.ReactNode }) {
  const { user, loading, error, signOut, reload } = useSession();
  const [menuOpen, setMenuOpen] = useState(false);
  const items = useMemo(() => visibleNavItems(user?.profile.role), [user?.profile.role]);

  if (loading && !user) {
    return (
      <div className="flex min-h-dvh items-center justify-center">
        <div className="flex flex-col items-center gap-3 text-ardesia">
          <Spinner className="h-6 w-6 text-notte" />
          <p className="text-sm">Caricamento della tua area…</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 px-5">
        <Crest size={56} />
        <h1 className="font-display text-2xl font-semibold">Sessione non disponibile</h1>
        <Alert tone="warn">{error ?? "Accedi di nuovo per continuare."}</Alert>
        <button className="btn btn-primary" onClick={() => void reload()}>
          Riprova
        </button>
        <button className="btn btn-ghost" onClick={() => void signOut()}>
          Torna al login
        </button>
      </div>
    );
  }

  return (
    <div className="flex min-h-dvh flex-col">
      {/* Barra superiore */}
      <header className="no-print sticky top-0 z-30 border-b border-avorio-3 bg-[#faf7f0]/90 backdrop-blur-md safe-top">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-2.5">
          <Link href="/dashboard" className="flex items-center gap-2.5">
            <Crest size={34} />
            <span className="leading-tight">
              <span className="block font-display text-base font-semibold text-notte">{APP_NAME}</span>
              <span
                className="block max-w-[11rem] truncate text-[0.6rem] font-semibold uppercase tracking-[0.14em] text-oro sm:max-w-none"
                title={APP_INSTITUTION}
              >
                {APP_SHORT_INSTITUTION}
              </span>
            </span>
          </Link>

          <div className="flex items-center gap-2">
            <Link
              href="/profilo"
              className="flex items-center gap-2 rounded-full border border-avorio-3 bg-[#fffdf8] py-1 pl-1 pr-2.5"
              aria-label="Apri il profilo"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-notte text-[0.7rem] font-bold text-white">
                {initials(user.profile.first_name, user.profile.last_name)}
              </span>
              <span className="hidden text-xs font-semibold text-notte sm:block">
                {ROLE_LABELS[user.profile.role]}
              </span>
            </Link>
            <button
              type="button"
              className="rounded-lg border border-avorio-3 bg-[#fffdf8] p-2 text-ardesia md:hidden"
              onClick={() => setMenuOpen((v) => !v)}
              aria-label={menuOpen ? "Chiudi menu" : "Apri menu"}
              aria-expanded={menuOpen}
            >
              {menuOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
            <button
              type="button"
              className="hidden rounded-lg border border-avorio-3 bg-[#fffdf8] p-2 text-ardesia hover:text-danger md:block"
              onClick={() => void signOut()}
              aria-label="Esci"
              title="Esci"
            >
              <LogOut size={18} />
            </button>
          </div>
        </div>

        {menuOpen && (
          <div className="fade-up border-t border-avorio-3 bg-[#fffdf8] px-3 py-3 md:hidden">
            <div className="grid grid-cols-2 gap-1.5">
              {items.map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMenuOpen(false)}
                    className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-notte hover:bg-avorio-2"
                  >
                    <Icon size={16} className="text-ardesia" />
                    {item.label}
                  </Link>
                );
              })}
            </div>
            <button
              type="button"
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg border border-avorio-3 px-3 py-2 text-sm font-semibold text-danger"
              onClick={() => void signOut()}
            >
              <LogOut size={16} /> Esci dall&apos;account
            </button>
          </div>
        )}
      </header>

      <div className="mx-auto flex w-full max-w-5xl flex-1 gap-6 px-4 pb-24 pt-4 md:pb-10">
        {/* Navigazione desktop */}
        <aside className="no-print hidden w-52 shrink-0 md:block">
          <div className="sticky top-20 space-y-3">
            <div className="card p-3">
              <p className="text-[0.65rem] font-bold uppercase tracking-wider text-oro">Account</p>
              <p className="mt-1 truncate text-sm font-semibold text-notte">
                {fullName(user.profile)}
              </p>
              <p className="truncate text-xs muted">{ROLE_LABELS[user.profile.role]}</p>
              {user.commissions.length > 0 && (
                <p className="mt-1 text-[0.7rem] muted">
                  {user.commissions.map((c) => c.name).join(" · ")}
                </p>
              )}
            </div>
            <DesktopNav items={items} />
          </div>
        </aside>

        <main className="min-w-0 flex-1">
          {error && (
            <div className="mb-4">
              <Alert tone="warn">{error}</Alert>
            </div>
          )}
          {children}
        </main>
      </div>

      <footer className="no-print border-t border-avorio-3 px-4 py-4 pb-24 text-center md:pb-4">
        <p className="text-[0.68rem] leading-relaxed text-ardesia-2">
          {APP_CREDIT}
          <br />
          © {new Date().getFullYear()} {APP_INSTITUTION}
        </p>
      </footer>

      <BottomNav />
    </div>
  );
}
