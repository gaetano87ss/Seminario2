"use client";

import { usePathname } from "next/navigation";
import Link from "next/link";
import {
  BookOpen,
  Building2,
  CalendarDays,
  FlaskConical,
  Home,
  Info,
  LayoutGrid,
  Megaphone,
  MessageSquare,
  ScrollText,
  Settings,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import { useSession } from "@/components/session-provider";
import { isDeveloper, isEquipeMember } from "@/lib/permissions";
import { cn } from "@/lib/utils";

export interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ size?: number | string; className?: string }>;
  equipeOnly?: boolean;
  developerOnly?: boolean;
}

export const NAV_ITEMS: NavItem[] = [
  { href: "/dashboard", label: "Home", icon: Home },
  { href: "/calendario", label: "Calendario", icon: CalendarDays },
  { href: "/liturgia", label: "Liturgia", icon: BookOpen },
  { href: "/commissioni", label: "Commissioni", icon: LayoutGrid },
  { href: "/cucu", label: "Cucù", icon: Megaphone },
  { href: "/direttive", label: "Direttive", icon: ScrollText },
  { href: "/equipe", label: "Équipe", icon: ShieldCheck, equipeOnly: true },
  { href: "/comunita", label: "Comunità", icon: Users },
  { href: "/comunicazione", label: "Avvisi", icon: MessageSquare },
  { href: "/padri-spirituali", label: "Padri Spirit.", icon: Sparkles },
  { href: "/formatori", label: "Formatori", icon: FlaskConical },
  { href: "/profilo", label: "Profilo", icon: Settings },
  { href: "/sviluppatore", label: "Sviluppatore", icon: Building2, developerOnly: true },
  { href: "/info", label: "Info", icon: Info },
];

/** Filtra le voci di navigazione in base al ruolo. */
export function visibleNavItems(role: string | null | undefined): NavItem[] {
  return NAV_ITEMS.filter((item) => {
    if (item.equipeOnly && !isEquipeMember(role as never)) return false;
    if (item.developerOnly && !isDeveloper(role as never)) return false;
    return true;
  });
}

export function BottomNav() {
  const pathname = usePathname();
  const { user } = useSession();
  const role = user?.profile.role;

  const items = [
    { href: "/dashboard", label: "Home", icon: Home },
    { href: "/calendario", label: "Calendario", icon: CalendarDays },
    { href: "/commissioni", label: "Commissioni", icon: LayoutGrid },
    { href: "/comunicazione", label: "Avvisi", icon: MessageSquare },
    { href: "/profilo", label: "Profilo", icon: Settings },
  ];

  return (
    <nav className="bottom-nav no-print fixed inset-x-0 bottom-0 z-40 md:hidden" aria-label="Navigazione principale">
      <div className="mx-auto grid max-w-lg grid-cols-5 px-1.5 pt-1">
        {items.map((item) => {
          const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              data-active={active}
              className="nav-item"
              aria-current={active ? "page" : undefined}
            >
              <Icon size={20} />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </div>
      <span className="sr-only">{role ?? ""}</span>
    </nav>
  );
}

export function DesktopNav({ items }: { items: NavItem[] }) {
  const pathname = usePathname();
  return (
    <nav className="hidden md:flex md:flex-col md:gap-1" aria-label="Navigazione principale">
      {items.map((item) => {
        const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition",
              active ? "bg-notte text-[#fdfbf6]" : "text-ardesia hover:bg-avorio-2 hover:text-notte",
            )}
          >
            <Icon size={16} />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
