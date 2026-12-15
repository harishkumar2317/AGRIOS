"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell,
  BarChart3,
  Bot,
  CalendarCheck,
  CloudSun,
  Cpu,
  Droplets,
  FlaskConical,
  Home,
  LandPlot,
  Languages,
  Leaf,
  LayoutDashboard,
  Menu,
  Sprout,
  Store,
  Wallet,
  X,
} from "lucide-react";
import { notificationApi } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { useFarm } from "@/lib/farm-context";
import { cn, formatDateTime } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { useApi } from "@/hooks/use-api";
import type { Language, Notification } from "@/lib/types";

interface NavItem {
  href: string;
  labelKey: string;
  icon: React.ComponentType<{ className?: string }>;
}

interface NavSection {
  titleKey: string;
  items: NavItem[];
}

const NAV_SECTIONS: NavSection[] = [
  {
    titleKey: "nav.section.farm",
    items: [
      { href: "/dashboard", labelKey: "nav.dashboard", icon: LayoutDashboard },
      { href: "/farms", labelKey: "nav.farms", icon: LandPlot },
      { href: "/crops", labelKey: "nav.crops", icon: Sprout },
    ],
  },
  {
    titleKey: "nav.section.intelligence",
    items: [
      { href: "/weather", labelKey: "nav.weather", icon: CloudSun },
      { href: "/market", labelKey: "nav.market", icon: Store },
      { href: "/disease", labelKey: "nav.disease", icon: Cpu },
    ],
  },
  {
    titleKey: "nav.section.operations",
    items: [
      { href: "/irrigation", labelKey: "nav.irrigation", icon: Droplets },
      { href: "/fertilizer", labelKey: "nav.fertilizer", icon: FlaskConical },
      { href: "/finance", labelKey: "nav.finance", icon: Wallet },
    ],
  },
  {
    titleKey: "nav.section.insights",
    items: [
      { href: "/assistant", labelKey: "nav.assistant", icon: Bot },
      { href: "/planner", labelKey: "nav.planner", icon: CalendarCheck },
      { href: "/reports", labelKey: "nav.reports", icon: BarChart3 },
    ],
  },
];

function NavList({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const { t } = useI18n();

  return (
    <nav className="flex flex-col gap-5 px-3 pb-6">
      {NAV_SECTIONS.map((section) => (
        <div key={section.titleKey}>
          <p className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-sidebar-foreground/50">
            {t(section.titleKey)}
          </p>
          <ul className="space-y-0.5">
            {section.items.map((item) => {
              const active =
                pathname === item.href || pathname.startsWith(`${item.href}/`);
              const Icon = item.icon;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex items-center gap-2.5 rounded-md px-3 py-2 text-[13px] font-medium transition-colors",
                      active
                        ? "bg-sidebar-accent text-white shadow-sm"
                        : "text-sidebar-foreground/80 hover:bg-sidebar-accent/60 hover:text-white",
                    )}
                  >
                    <Icon className="size-4 shrink-0" />
                    {t(item.labelKey)}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

function Brand() {
  const { t } = useI18n();
  return (
    <Link href="/" className="flex items-center gap-2.5 px-4 py-4">
      <span className="flex size-9 items-center justify-center rounded-lg bg-secondary text-sidebar-primary-foreground shadow-sm">
        <Leaf className="size-5" />
      </span>
      <span className="min-w-0">
        <span className="block truncate text-sm font-bold tracking-tight text-white">
          {t("app.name")}
        </span>
        <span className="block truncate text-[10px] text-sidebar-foreground/60">
          {t("app.tagline")}
        </span>
      </span>
    </Link>
  );
}

function LanguageToggle() {
  const { language, setLanguage, t } = useI18n();
  return (
    <div
      className="flex items-center gap-1 rounded-lg border border-border bg-card px-1 py-1"
      title={t("common.language")}
    >
      <Languages className="ml-1.5 size-3.5 text-muted-foreground" />
      {(["en", "ta"] as Language[]).map((code) => (
        <button
          key={code}
          type="button"
          onClick={() => setLanguage(code)}
          aria-pressed={language === code}
          className={cn(
            "rounded px-2 py-0.5 text-[11px] font-semibold transition-colors",
            language === code
              ? "bg-primary text-primary-foreground"
              : "text-muted-foreground hover:bg-accent hover:text-foreground",
          )}
        >
          {code === "en" ? "EN" : "தமிழ்"}
        </button>
      ))}
    </div>
  );
}

function FarmPicker() {
  const { farms, selectedFarmId, selectFarm, loading, error } = useFarm();
  const { t } = useI18n();

  if (error) {
    return (
      <span className="hidden max-w-[190px] truncate text-xs text-destructive md:block" title={error}>
        {t("error.offline")}
      </span>
    );
  }

  return (
    <div className="hidden w-[210px] md:block">
      <Select
        aria-label="Select farm"
        value={selectedFarmId === null ? "" : String(selectedFarmId)}
        disabled={loading || farms.length === 0}
        onChange={(event) => selectFarm(Number(event.target.value))}
        placeholder={loading ? "Loading farms…" : "Select farm"}
        options={farms.map((farm) => ({
          value: String(farm.id),
          label: `${farm.name}${farm.is_default ? " ★" : ""}`,
        }))}
        className="h-9"
      />
    </div>
  );
}

function NotificationsBell() {
  const { t } = useI18n();
  const [open, setOpen] = React.useState(false);
  const { data, loading, reload } = useApi<Notification[]>(
    () => notificationApi.list({ limit: 12 }),
    [],
  );
  const [readLocally, setReadLocally] = React.useState<Set<number>>(new Set());

  const items = (data ?? []).filter((item) => !readLocally.has(item.id));
  const unread = items.filter((item) => !item.is_read).length;
  const wrapRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (!open) return;
    const onClick = (event: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const markAll = async () => {
    try {
      await notificationApi.markAllRead();
      setReadLocally(new Set((data ?? []).map((item) => item.id)));
      reload();
    } catch {
      /* handled by reload showing previous state */
    }
  };

  return (
    <div className="relative" ref={wrapRef}>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-label={t("common.notifications")}
        aria-expanded={open}
        className="relative flex size-9 items-center justify-center rounded-lg border border-border bg-card text-foreground transition-colors hover:bg-accent"
      >
        <Bell className="size-4" />
        {unread > 0 ? (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[9px] font-bold text-white">
            {unread > 9 ? "9+" : unread}
          </span>
        ) : null}
      </button>

      {open ? (
        <div className="absolute right-0 top-11 z-50 w-[min(22rem,calc(100vw-2rem))] overflow-hidden rounded-xl border border-border bg-card shadow-xl">
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <p className="text-sm font-semibold">{t("common.notifications")}</p>
            {unread > 0 ? (
              <button
                type="button"
                onClick={markAll}
                className="text-[11px] font-medium text-primary hover:underline"
              >
                {t("common.markAllRead")}
              </button>
            ) : null}
          </div>
          <div className="max-h-80 overflow-y-auto">
            {loading && !data ? (
              <p className="px-4 py-6 text-center text-xs text-muted-foreground">
                {t("common.loading")}
              </p>
            ) : items.length === 0 ? (
              <p className="px-4 py-6 text-center text-xs text-muted-foreground">
                {t("common.noNotifications")}
              </p>
            ) : (
              <ul className="divide-y divide-border">
                {items.map((item) => (
                  <li key={item.id} className="px-4 py-3">
                    <Link
                      href={item.link ?? "#"}
                      onClick={() => setOpen(false)}
                      className="block rounded-md -mx-1 px-1 py-0.5 hover:bg-accent"
                    >
                      <span className="flex items-center gap-2">
                        <Badge
                          variant={
                            item.severity === "danger"
                              ? "danger"
                              : item.severity === "warning"
                                ? "warning"
                                : "info"
                          }
                        >
                          {item.type}
                        </Badge>
                        {!item.is_read ? (
                          <span className="size-1.5 rounded-full bg-secondary" aria-label="unread" />
                        ) : null}
                      </span>
                      <span className="mt-1 block text-[13px] font-medium leading-snug">
                        {item.title}
                      </span>
                      {item.body ? (
                        <span className="mt-0.5 block text-xs text-muted-foreground">
                          {item.body}
                        </span>
                      ) : null}
                      <span className="mt-1 block text-[10px] text-muted-foreground">
                        {formatDateTime(item.created_at)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const pathname = usePathname();
  const { t } = useI18n();

  React.useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  return (
    <div className="flex min-h-screen bg-background">
      {/* desktop sidebar */}
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col bg-sidebar lg:flex">
        <Brand />
        <div className="flex-1 overflow-y-auto">
          <NavList />
        </div>
        <Separator className="bg-sidebar-border" />
        <Link
          href="/"
          className="flex items-center gap-2 px-4 py-3.5 text-[13px] font-medium text-sidebar-foreground/75 transition-colors hover:text-white"
        >
          <Home className="size-4" />
          {t("nav.home")}
        </Link>
      </aside>

      {/* mobile drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="absolute inset-0 bg-black/50"
            onClick={() => setMobileOpen(false)}
            aria-hidden
          />
          <div className="absolute left-0 top-0 flex h-full w-64 flex-col bg-sidebar shadow-2xl">
            <div className="flex items-center justify-between pr-3">
              <Brand />
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close menu"
                className="rounded-md p-1.5 text-sidebar-foreground hover:bg-sidebar-accent"
              >
                <X className="size-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">
              <NavList onNavigate={() => setMobileOpen(false)} />
            </div>
          </div>
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-40 flex h-14 items-center gap-2 border-b border-border bg-card/90 px-3 backdrop-blur sm:px-5">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Open menu"
            className="flex size-9 items-center justify-center rounded-lg border border-border lg:hidden"
          >
            <Menu className="size-4" />
          </button>

          <FarmPicker />

          <div className="ml-auto flex items-center gap-2">
            <LanguageToggle />
            <NotificationsBell />
            <Link
              href="/"
              className="hidden size-9 items-center justify-center rounded-lg border border-border bg-card transition-colors hover:bg-accent sm:flex"
              title={t("nav.home")}
              aria-label={t("nav.home")}
            >
              <Home className="size-4" />
            </Link>
          </div>
        </header>

        <main className="min-w-0 flex-1 px-3 py-4 sm:px-5 sm:py-6 lg:px-7">
          <div className="mx-auto w-full max-w-[1400px]">{children}</div>
        </main>
      </div>
    </div>
  );
}

export { NAV_SECTIONS };
