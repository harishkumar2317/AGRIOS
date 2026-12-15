"use client";

/**
 * Renders one chat message. Assistant messages carry full provenance:
 * engine chip, intent, agents used, data references, suggested actions and
 * a human-confirmation warning — so every answer can be audited.
 */
import Link from "next/link";
import { ArrowRight, Bot, Database } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { AiChip } from "@/components/source-badge";
import { useLabels } from "@/lib/use-labels";
import { cn, formatDateTime } from "@/lib/utils";
import type { UiMessage } from "./types";

const INTENT_VARIANT: Record<string, "default" | "info" | "success" | "warning" | "secondary" | "outline" | "danger"> = {
  irrigation: "info",
  weather: "info",
  crop_health: "success",
  fertilizer: "success",
  market: "warning",
  finance: "secondary",
  greeting: "outline",
  general: "outline",
};

function titleCase(value: string): string {
  return value
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function AgentChips({ agents }: { agents: UiMessage["agentsUsed"] }) {
  const L = useLabels({
    en: { agents: "Agents used" },
    ta: { agents: "பயன்படுத்திய ஏஜெண்டுகள்" },
  });
  if (agents.length === 0) return null;
  return (
    <div className="mt-3">
      <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
        {L.agents}
      </p>
      <ul className="flex flex-wrap gap-2">
        {agents.map((agent, index) => (
          <li
            key={`${agent.name}-${index}`}
            className="min-w-0 max-w-full rounded-lg border border-border bg-muted/40 px-2.5 py-1.5"
          >
            <span className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-semibold text-foreground">
                {titleCase(agent.name)}
              </span>
              <Badge
                variant={
                  agent.status === "ok" ? "success" : agent.status === "error" ? "danger" : "outline"
                }
                className="text-[10px]"
              >
                {agent.status}
              </Badge>
            </span>
            {agent.summary ? (
              <span className="mt-0.5 block max-w-[26rem] truncate text-[11px] text-muted-foreground">
                {agent.summary}
              </span>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

function DataUsedBox({ refs }: { refs: UiMessage["dataReferences"] }) {
  const L = useLabels({
    en: { dataUsed: "Data used", from: "from" },
    ta: { dataUsed: "பயன்படுத்திய தரவு", from: "இருந்து" },
  });
  if (refs.length === 0) return null;
  return (
    <div className="mt-3 rounded-lg border border-primary/30 bg-primary/5 p-2.5">
      <p className="mb-1.5 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-primary">
        <Database className="size-3" /> {L.dataUsed}
      </p>
      <ul className="space-y-1">
        {refs.map((ref, index) => (
          <li
            key={`${ref.label}-${index}`}
            className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-[11px]"
          >
            <span className="font-medium text-foreground">{ref.label}</span>
            {ref.value ? (
              <span className="text-foreground/90">{ref.value}</span>
            ) : null}
            {ref.source ? (
              <span className="text-muted-foreground">
                {L.from} {ref.source}
              </span>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

function SuggestedActions({ actions }: { actions: UiMessage["suggestedActions"] }) {
  const L = useLabels({
    en: { suggested: "Suggested actions" },
    ta: { suggested: "பரிந்துரை செயல்கள்" },
  });
  if (actions.length === 0) return null;
  return (
    <div className="mt-3">
      <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
        {L.suggested}
      </p>
      <div className="flex flex-wrap gap-2">
        {actions.map((action) => (
          <Link
            key={`${action.href}-${action.label}`}
            href={action.href}
            className={cn(buttonVariants({ variant: "outline", size: "sm" }), "gap-1.5")}
          >
            {action.label}
            <ArrowRight className="size-3" />
          </Link>
        ))}
      </div>
    </div>
  );
}

function TypingIndicator() {
  const L = useLabels({
    en: { thinking: "Reading your farm data and thinking…" },
    ta: { thinking: "உங்கள் பண்ணைத் தரவைப் படித்து சிந்திக்கிறது…" },
  });
  return (
    <div className="flex items-center gap-2 text-xs text-muted-foreground" aria-live="polite">
      <span className="flex gap-1">
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            className="size-1.5 animate-bounce rounded-full bg-primary/70"
            style={{ animationDelay: `${i * 150}ms` }}
          />
        ))}
      </span>
      {L.thinking}
    </div>
  );
}

export function ChatMessage({ message }: { message: UiMessage }) {
  const L = useLabels({
    en: { confirm: "Please confirm with a human before acting on this." },
    ta: { confirm: "இதன் அடிப்படையில் செயல்படுவதற்கு முன் ஒரு நபரிடம் உறுதிப்படுத்தவும்." },
  });

  if (message.role === "user") {
    return (
      <div className="flex justify-end">
        <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-primary px-4 py-2.5 text-sm leading-relaxed text-primary-foreground shadow-sm">
          <p className="whitespace-pre-wrap break-words">{message.text}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex gap-2.5">
      <span
        className="mt-1 flex size-7 shrink-0 items-center justify-center rounded-full bg-secondary text-secondary-foreground"
        aria-hidden
      >
        {message.pending ? <Bot className="size-3.5 animate-pulse" /> : <Bot className="size-3.5" />}
      </span>
      <div className="min-w-0 max-w-[95%] flex-1 rounded-2xl rounded-tl-sm border border-border bg-card px-4 py-3 shadow-sm">
        <div className="mb-2 flex flex-wrap items-center gap-1.5">
          <AiChip engine={message.engine} />
          {message.intent ? (
            <Badge variant={INTENT_VARIANT[message.intent] ?? "outline"}>
              {titleCase(message.intent)}
            </Badge>
          ) : null}
          {message.createdAt ? (
            <span className="text-[10px] text-muted-foreground">
              {formatDateTime(message.createdAt)}
            </span>
          ) : null}
        </div>

        {message.pending ? (
          <TypingIndicator />
        ) : (
          <>
            <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-foreground">
              {message.text}
            </p>
            <AgentChips agents={message.agentsUsed} />
            <DataUsedBox refs={message.dataReferences} />
            <SuggestedActions actions={message.suggestedActions} />
            {message.requiresHumanConfirmation ? (
              <Alert variant="warning" className="mt-3">
                {L.confirm}
              </Alert>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}
