"use client";

import { cn } from "@/lib/utils";

export function Field({
  label,
  hint,
  error,
  children,
  required,
  className,
  htmlFor,
}: {
  label: string;
  hint?: string;
  error?: string | null;
  children: React.ReactNode;
  required?: boolean;
  className?: string;
  htmlFor?: string;
}) {
  return (
    <div className={cn("space-y-1", className)}>
      <label className="label" htmlFor={htmlFor}>
        {label}
        {required && <span className="text-amaranto"> *</span>}
      </label>
      {children}
      {hint && !error && <p className="text-xs muted">{hint}</p>}
      {error && (
        <p className="text-xs font-medium text-danger" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

export function TextInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={cn("field", props.className)} />;
}

export function TextArea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className={cn("field min-h-24 resize-y", props.className)} />;
}

export function Select(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={cn("field appearance-none pr-8", props.className)} />;
}

export function Alert({
  tone = "danger",
  children,
}: {
  tone?: "danger" | "ok" | "warn" | "info";
  children: React.ReactNode;
}) {
  const styles = {
    danger: "border-[#efc5c1] bg-[#f9e3e1] text-[#7d1d18]",
    ok: "border-[#c6e0d0] bg-[#e3f0e8] text-[#1f5238]",
    warn: "border-[#eed9ac] bg-[#fbf0da] text-[#7a4e0f]",
    info: "border-[#cfd6e6] bg-[#e5e9f2] text-notte",
  }[tone];
  return (
    <div className={cn("rounded-xl border px-3.5 py-2.5 text-sm", styles)} role={tone === "danger" ? "alert" : "status"}>
      {children}
    </div>
  );
}

export function Tabs<T extends string>({
  tabs,
  value,
  onChange,
  className,
}: {
  tabs: Array<{ value: T; label: string; count?: number }>;
  value: T;
  onChange: (v: T) => void;
  className?: string;
}) {
  return (
    <div className={cn("no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1", className)} role="tablist">
      {tabs.map((t) => (
        <button
          key={t.value}
          type="button"
          role="tab"
          aria-selected={value === t.value}
          onClick={() => onChange(t.value)}
          className={cn(
            "shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition",
            value === t.value
              ? "border-notte bg-notte text-[#fdfbf6]"
              : "border-avorio-3 bg-[#fffdf8] text-ardesia hover:bg-avorio-2",
          )}
        >
          {t.label}
          {typeof t.count === "number" && (
            <span className={cn("ml-1.5 rounded-full px-1.5 text-[0.65rem]", value === t.value ? "bg-white/20" : "bg-avorio-2")}>
              {t.count}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}
