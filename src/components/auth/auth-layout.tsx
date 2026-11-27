import type { ReactNode } from "react";
import Link from "next/link";
import { APP_AUTHOR, APP_CREDIT, APP_INSTITUTION, APP_NAME } from "@/lib/constants";
import { Crest } from "@/components/brand/crest";

export function AuthLayout({
  title,
  subtitle,
  children,
  wide = false,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <div className="safe-top flex min-h-dvh w-full flex-col overflow-x-hidden">
      <header className="px-5 pt-8 pb-6 text-center">
        <Link href="/login" className="inline-flex flex-col items-center gap-3">
          <Crest size={64} />
          <div>
            <p className="font-display text-3xl font-semibold tracking-tight text-notte">{APP_NAME}</p>
            <p className="mx-auto mt-1 max-w-[17rem] text-[0.66rem] font-semibold uppercase leading-snug tracking-[0.14em] text-oro">
              {APP_INSTITUTION}
            </p>
          </div>
        </Link>
      </header>

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 pb-10">
        <div className={`mx-auto w-full ${wide ? "max-w-xl" : "max-w-md"}`}>
          <div className="card fade-up w-full min-w-0 p-5 sm:p-7">
            <h1 className="font-display text-2xl font-semibold text-notte">{title}</h1>
            {subtitle && <p className="mt-1 text-sm muted">{subtitle}</p>}
            <div className="mt-5">{children}</div>
          </div>
        </div>
      </main>

      <footer className="px-5 pb-6 text-center">
        <p className="text-[0.7rem] leading-relaxed text-ardesia-2">
          {APP_CREDIT}
          <br />
          <span className="text-ardesia-2/80">© {new Date().getFullYear()} {APP_AUTHOR} · {APP_INSTITUTION}</span>
        </p>
      </footer>
    </div>
  );
}
