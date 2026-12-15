"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  Bot,
  CalendarCheck,
  CheckCircle2,
  CloudSun,
  Cpu,
  Database,
  Droplets,
  FlaskConical,
  Languages,
  LandPlot,
  Leaf,
  Menu,
  Radio,
  ShieldCheck,
  Sparkles,
  Sprout,
  Store,
  Wallet,
  X,
  Zap,
} from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";

const FEATURES = [
  {
    href: "/farms",
    icon: LandPlot,
    title: "Farm Management",
    body: "Multiple farms with area, soil type, irrigation method, coordinates and a full change history.",
  },
  {
    href: "/crops",
    icon: Sprout,
    title: "Crop Management",
    body: "Planting dates, varieties, growth stages, expected harvest and per-crop health tracking.",
  },
  {
    href: "/disease",
    icon: Cpu,
    title: "AI Disease Detection",
    body: "Upload a leaf photo and get a real MobileNetV2 classification with confidence, symptoms and next steps.",
  },
  {
    href: "/irrigation",
    icon: Droplets,
    title: "Smart Irrigation",
    body: "Recommendations built from soil moisture, crop stage and the live rain forecast — never guesswork.",
  },
  {
    href: "/fertilizer",
    icon: FlaskConical,
    title: "Fertilizer Planner",
    body: "Crop- and stage-specific guidance based on bundled TNAU recommendations and your soil test values.",
  },
  {
    href: "/weather",
    icon: CloudSun,
    title: "Weather",
    body: "Live Open-Meteo current conditions, 7-day forecast and rule-based alerts for your farm location.",
  },
  {
    href: "/market",
    icon: Store,
    title: "Market Intelligence",
    body: "Modal, minimum and maximum prices, trend charts and a comparison of better selling markets.",
  },
  {
    href: "/finance",
    icon: Wallet,
    title: "Farm Finance",
    body: "Expenses, sales and harvest income with server-side totals, monthly charts and downloadable reports.",
  },
  {
    href: "/assistant",
    icon: Bot,
    title: "Multi-Agent Assistant",
    body: "Six specialist agents orchestrated with LangGraph that read your real data before answering.",
  },
  {
    href: "/planner",
    icon: CalendarCheck,
    title: "Daily Action Planner",
    body: "Prioritised tasks generated from weather, crop stage and validated agronomic rules.",
  },
  {
    href: "/reports",
    icon: BarChart3,
    title: "Reports & Analytics",
    body: "Farm performance, crop health, disease, irrigation and finance reports exportable as CSV or PDF.",
  },
  {
    href: "/dashboard",
    icon: Zap,
    title: "Unified Dashboard",
    body: "Area, crops, weather, soil moisture, health, prices, profit and today's tasks on one screen.",
  },
] as const;

const STEPS = [
  {
    n: "01",
    title: "Describe your farm",
    body: "Add farms, soil tests and crops — or start from the seeded Tamil Nadu demo farm.",
  },
  {
    n: "02",
    title: "Connect real sources",
    body: "Open-Meteo feeds weather; AGMARKNET prices arrive through data.gov.in when a key is configured.",
  },
  {
    n: "03",
    title: "Let the agents work",
    body: "Intent detection routes your question to only the relevant agents, which read live backend data.",
  },
  {
    n: "04",
    title: "Act with evidence",
    body: "Every recommendation shows its factors, its source and what was measured versus estimated.",
  },
];

const AGENTS = [
  { name: "Crop Health Agent", icon: Cpu, reads: "Disease scans, crop health status, knowledge base" },
  { name: "Weather Agent", icon: CloudSun, reads: "Open-Meteo current conditions and forecast" },
  { name: "Irrigation Agent", icon: Droplets, reads: "Soil moisture, crop stage, rain probability" },
  { name: "Fertilizer Agent", icon: FlaskConical, reads: "Soil NPK, pH, TNAU reference tables" },
  { name: "Market Intelligence Agent", icon: Store, reads: "Modal prices, market comparison, trends" },
  { name: "Farm Finance Agent", icon: Wallet, reads: "Expenses, sales, profit and loss" },
];

const BENEFITS = [
  "No login required to explore every module",
  "Every number traceable to a source or clearly labelled as demo data",
  "Tamil and English interface",
  "Works offline against bundled reference data when APIs are unavailable",
  "Human confirmation required before any physical action",
  "Built to add authentication later without a rebuild",
];

function SectionHeading({
  eyebrow,
  title,
  body,
  align = "center",
}: {
  eyebrow: string;
  title: string;
  body?: string;
  align?: "center" | "left";
}) {
  return (
    <div className={cn("max-w-2xl", align === "center" ? "mx-auto text-center" : "")}>
      <p className="text-xs font-semibold uppercase tracking-wider text-primary">
        {eyebrow}
      </p>
      <h2 className="mt-2 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
        {title}
      </h2>
      {body ? (
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground sm:text-base">
          {body}
        </p>
      ) : null}
    </div>
  );
}

export default function LandingPage() {
  const { language, setLanguage, t } = useI18n();
  const [menuOpen, setMobileNav] = useState(false);

  const navLinks = [
    { href: "#features", label: "Features" },
    { href: "#how", label: "How it works" },
    { href: "#agents", label: "AI agents" },
    { href: "#benefits", label: "Benefits" },
  ];

  return (
    <div className="min-h-screen bg-background">
      {/* ---------- header ---------- */}
      <header className="sticky top-0 z-40 border-b border-border bg-card/85 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex size-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <Leaf className="size-5" />
            </span>
            <span>
              <span className="block text-sm font-bold leading-none">{t("app.name")}</span>
              <span className="block text-[10px] text-muted-foreground">
                {t("app.tagline")}
              </span>
            </span>
          </Link>

          <nav className="hidden items-center gap-6 md:flex">
            {navLinks.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="text-[13px] font-medium text-muted-foreground transition-colors hover:text-foreground"
              >
                {link.label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 rounded-lg border border-border bg-card px-1 py-1">
              <Languages className="ml-1 size-3.5 text-muted-foreground" />
              {(["en", "ta"] as const).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setLanguage(code)}
                  aria-pressed={language === code}
                  className={cn(
                    "rounded px-2 py-0.5 text-[11px] font-semibold transition-colors",
                    language === code
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:bg-accent",
                  )}
                >
                  {code === "en" ? "EN" : "தமிழ்"}
                </button>
              ))}
            </div>
            <Link
              href="/dashboard"
              className="hidden h-9 items-center gap-1.5 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 sm:inline-flex"
            >
              Open Dashboard <ArrowRight className="size-3.5" />
            </Link>
            <button
              type="button"
              onClick={() => setMobileNav(!menuOpen)}
              aria-label="Toggle menu"
              className="flex size-9 items-center justify-center rounded-lg border border-border md:hidden"
            >
              {menuOpen ? <X className="size-4" /> : <Menu className="size-4" />}
            </button>
          </div>
        </div>

        {menuOpen ? (
          <nav className="border-t border-border bg-card px-4 py-3 md:hidden">
            <ul className="space-y-1">
              {navLinks.map((link) => (
                <li key={link.href}>
                  <a
                    href={link.href}
                    onClick={() => setMobileNav(false)}
                    className="block rounded-md px-3 py-2 text-sm font-medium hover:bg-accent"
                  >
                    {link.label}
                  </a>
                </li>
              ))}
              <li>
                <Link
                  href="/dashboard"
                  className="mt-1 block rounded-md bg-primary px-3 py-2 text-center text-sm font-medium text-primary-foreground"
                >
                  Open Dashboard
                </Link>
              </li>
            </ul>
          </nav>
        ) : null}
      </header>

      {/* ---------- hero ---------- */}
      <section className="relative overflow-hidden bg-primary text-primary-foreground">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-[0.14]"
          style={{
            backgroundImage:
              "radial-gradient(circle at 20% 20%, #22c55e 0, transparent 45%), radial-gradient(circle at 80% 70%, #86efac 0, transparent 40%)",
          }}
        />
        <div className="relative mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
          <Badge variant="secondary" className="bg-secondary/20 text-white ring-1 ring-white/25">
            <Sparkles className="size-3" /> LangGraph agents · Gemini · PyTorch · Open-Meteo
          </Badge>
          <h1 className="mt-5 max-w-3xl text-3xl font-bold leading-[1.12] tracking-tight sm:text-5xl">
            {language === "ta" ? (
              <>
                உங்கள் பண்ணைக்கான
                <span className="text-secondary"> தானியங்கி AI </span>
                இயக்க முறைமை
              </>
            ) : (
              <>
                An autonomous AI operating system
                <span className="text-secondary"> for your farm</span>
              </>
            )}
          </h1>
          <p className="mt-4 max-w-2xl text-sm leading-relaxed text-primary-foreground/80 sm:text-base">
            {language === "ta"
              ? "பண்ணை மேலாண்மை, பயிர் கண்காணிப்பு, வானிலை, சந்தை விலை, நீர்ப்பாசனம், உரத் திட்டம், நோய் கண்டறிதல் மற்றும் AI உதவியாளர் — அனைத்தும் ஒரே இடத்தில், உண்மையான தரவுடன்."
              : "Farm management, crop tracking, weather, market prices, smart irrigation, fertilizer planning, AI disease detection and a multi-agent assistant — in one dashboard, driven by real data."}
          </p>

          <div className="mt-7 flex flex-wrap gap-3">
            <Link
              href="/dashboard"
              className="inline-flex h-11 items-center gap-2 rounded-md bg-secondary px-6 text-sm font-semibold text-secondary-foreground transition-transform hover:-translate-y-0.5"
            >
              {language === "ta" ? "முகப்புப் பலகையைத் திற" : "Open the dashboard"}
              <ArrowRight className="size-4" />
            </Link>
            <a
              href="#features"
              className="inline-flex h-11 items-center gap-2 rounded-md border border-white/30 px-6 text-sm font-semibold transition-colors hover:bg-white/10"
            >
              {language === "ta" ? "அம்சங்களைப் பார்" : "Explore features"}
            </a>
          </div>

          <dl className="mt-12 grid grid-cols-2 gap-4 border-t border-white/15 pt-8 sm:grid-cols-4">
            {[
              ["13", language === "ta" ? "செயல்பாட்டு தொகுதிகள்" : "working modules"],
              ["6", language === "ta" ? "AI ஏஜெண்டுகள்" : "specialist AI agents"],
              ["38", language === "ta" ? "நோய் வகைகள்" : "disease classes"],
              ["2", language === "ta" ? "மொழிகள்" : "languages"],
            ].map(([value, label]) => (
              <div key={label}>
                <dt className="text-2xl font-bold text-secondary sm:text-3xl">{value}</dt>
                <dd className="mt-1 text-[11px] uppercase tracking-wide text-primary-foreground/70">
                  {label}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* ---------- data honesty strip ---------- */}
      <section className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-4 text-xs text-muted-foreground sm:flex-row sm:items-center sm:gap-6 sm:px-6">
          <span className="flex items-center gap-1.5 font-medium text-foreground">
            <ShieldCheck className="size-3.5 text-success" /> Honest data policy
          </span>
          <span className="flex items-center gap-1.5">
            <Radio className="size-3.5 text-success" /> Weather is live from Open-Meteo
          </span>
          <span className="flex items-center gap-1.5">
            <Database className="size-3.5 text-warning" /> Market rows are labelled sample
            until an AGMARKNET key is configured
          </span>
          <span className="flex items-center gap-1.5">
            <Cpu className="size-3.5 text-info" /> Disease model shows its confidence and
            limitations
          </span>
        </div>
      </section>

      {/* ---------- features ---------- */}
      <section id="features" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-16 sm:px-6">
        <SectionHeading
          eyebrow="Platform features"
          title="Everything a farm needs, in one place"
          body="Each module is fully implemented — forms write to PostgreSQL, charts read from the API, and every action produces a record you can audit."
        />
        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((feature) => {
            const Icon = feature.icon;
            return (
              <Link
                key={feature.href + feature.title}
                href={feature.href}
                className="group rounded-xl border border-border bg-card p-5 shadow-sm transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md"
              >
                <span className="flex size-10 items-center justify-center rounded-lg bg-accent text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
                  <Icon className="size-5" />
                </span>
                <h3 className="mt-3 text-sm font-semibold">{feature.title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                  {feature.body}
                </p>
                <span className="mt-3 inline-flex items-center gap-1 text-[11px] font-medium text-primary opacity-0 transition-opacity group-hover:opacity-100">
                  Open module <ArrowRight className="size-3" />
                </span>
              </Link>
            );
          })}
        </div>
      </section>

      {/* ---------- how it works ---------- */}
      <section id="how" className="scroll-mt-20 border-y border-border bg-card">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
          <SectionHeading
            eyebrow="How it works"
            title="From question to evidence-based action"
            body="Nothing is invented. The pipeline reads your records, calls live services, validates the result, then explains it."
          />
          <ol className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((step) => (
              <li key={step.n} className="relative rounded-xl border border-border bg-background p-5">
                <span className="text-2xl font-bold text-secondary">{step.n}</span>
                <h3 className="mt-2 text-sm font-semibold">{step.title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                  {step.body}
                </p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ---------- agents ---------- */}
      <section id="agents" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-16 sm:px-6">
        <SectionHeading
          eyebrow="Multi-agent AI"
          title="Six specialist agents, orchestrated with LangGraph"
          body="Your question is classified first, then only the relevant agents execute. Each agent calls a real backend service — the response lists exactly which data was used."
        />
        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {AGENTS.map((agent) => {
            const Icon = agent.icon;
            return (
              <div
                key={agent.name}
                className="rounded-xl border border-border bg-card p-5 shadow-sm"
              >
                <div className="flex items-center gap-3">
                  <span className="flex size-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                    <Icon className="size-4.5" />
                  </span>
                  <h3 className="text-sm font-semibold">{agent.name}</h3>
                </div>
                <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
                  <span className="font-medium text-foreground">Reads: </span>
                  {agent.reads}
                </p>
              </div>
            );
          })}
        </div>

        <div className="mt-8 rounded-xl border border-primary/25 bg-accent/60 p-5">
          <p className="flex items-start gap-2 text-xs leading-relaxed text-foreground">
            <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-primary" />
            <span>
              <strong className="font-semibold">Workflow:</strong> farmer question → intent
              detection → agent selection → tool execution against real services → validation →
              combined answer → Gemini explanation (or a clearly labelled local rules-engine
              reply when no Gemini key is configured).
            </span>
          </p>
        </div>
      </section>

      {/* ---------- benefits ---------- */}
      <section id="benefits" className="scroll-mt-20 bg-primary text-primary-foreground">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-16 sm:px-6 lg:grid-cols-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-secondary">
              Benefits for farmers
            </p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">
              Practical, traceable, and ready to grow into
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-primary-foreground/80">
              AgriOS is designed for real use: clear labels, safe defaults and a data model that
              already anticipates multi-user authentication in a later release.
            </p>
            <Link
              href="/dashboard"
              className="mt-6 inline-flex h-11 items-center gap-2 rounded-md bg-secondary px-6 text-sm font-semibold text-secondary-foreground"
            >
              {language === "ta" ? "இப்போதே முயற்சிக்கவும்" : "Try it now"}
              <ArrowRight className="size-4" />
            </Link>
          </div>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
            {BENEFITS.map((benefit) => (
              <li
                key={benefit}
                className="flex items-start gap-2.5 rounded-lg border border-white/15 bg-white/5 px-4 py-3 text-[13px]"
              >
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-secondary" />
                {benefit}
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ---------- footer ---------- */}
      <footer className="border-t border-border bg-card">
        <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
          <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                  <Leaf className="size-4" />
                </span>
                <span className="text-sm font-bold">{t("app.name")}</span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                {t("app.tagline")}. Built with Next.js, FastAPI, PostgreSQL, LangGraph, PyTorch
                and Open-Meteo.
              </p>
            </div>
            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wide text-foreground">
                Modules
              </h4>
              <ul className="mt-3 space-y-1.5 text-xs text-muted-foreground">
                {FEATURES.slice(0, 6).map((feature) => (
                  <li key={feature.href + feature.title}>
                    <Link href={feature.href} className="hover:text-primary">
                      {feature.title}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wide text-foreground">
                More modules
              </h4>
              <ul className="mt-3 space-y-1.5 text-xs text-muted-foreground">
                {FEATURES.slice(6).map((feature) => (
                  <li key={feature.href + feature.title}>
                    <Link href={feature.href} className="hover:text-primary">
                      {feature.title}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wide text-foreground">
                Data &amp; safety
              </h4>
              <ul className="mt-3 space-y-1.5 text-xs text-muted-foreground">
                <li>Weather: Open-Meteo (live)</li>
                <li>Prices: data.gov.in / AGMARKNET</li>
                <li>Fertilizer: TNAU reference tables</li>
                <li>Disease model: PlantVillage MobileNetV2</li>
                <li className="pt-1 text-[11px]">
                  AI output is a screening aid — confirm with a local agronomist before any
                  application.
                </li>
              </ul>
            </div>
          </div>
          <div className="mt-8 flex flex-col gap-2 border-t border-border pt-6 text-[11px] text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
            <span>
              <CurrentYear /> AgriOS. Demonstration build — no login required.
            </span>
            <span className="flex items-center gap-3">
              <Link href="/dashboard" className="hover:text-primary">
                Dashboard
              </Link>
              <Link href="/assistant" className="hover:text-primary">
                AI Assistant
              </Link>
              <a href="/docs" className="hover:text-primary" target="_blank" rel="noreferrer">
                API docs
              </a>
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}

/**
 * Next.js 16 blocks reading `new Date()` during prerender of a client
 * component, so the copyright year is resolved after hydration instead.
 */
function CurrentYear() {
  const [year, setYear] = useState("2026");
  useEffect(() => {
    setYear(String(new Date().getFullYear()));
  }, []);
  return <>{`© ${year}`}</>;
}


