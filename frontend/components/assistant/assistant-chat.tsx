"use client";

/**
 * Multi-agent AI farm assistant: optimistic chat, typing indicator,
 * full provenance on every reply, session history panel and starter prompts.
 */
import * as React from "react";
import {
  History,
  Info,
  MessageSquarePlus,
  SendHorizonal,
  Sparkles,
} from "lucide-react";
import { useApi } from "@/hooks/use-api";
import { api } from "@/lib/api";
import { useFarm } from "@/lib/farm-context";
import { useI18n } from "@/lib/i18n";
import { useLabels } from "@/lib/use-labels";
import { cn } from "@/lib/utils";
import { EmptyState, InlineError } from "@/components/data-states";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import { ChatMessage } from "./chat-message";
import { SessionsPanel } from "./sessions-panel";
import {
  fromChatResponse,
  fromHistory,
  nextMessageKey,
  type UiMessage,
} from "./types";

const SESSION_KEY = "agrios.assistant.sessionId";

function makeSessionId(): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `s-${Date.now().toString(36)}-${rand}`;
}

interface SessionSummary {
  session_id: string;
  last_message_at?: string;
  message_count: number;
}

export function AssistantChat() {
  const L = useLabels({
    en: {
      title: "AI Farm Assistant",
      subtitle:
        "Ask anything — answers are grounded in your farm's real data.",
      placeholder: "Ask about your crops, weather, irrigation or prices…",
      send: "Send",
      sending: "Sending…",
      newChat: "New conversation",
      history: "History",
      sessions: "Sessions",
      empty: "Start a conversation",
      emptyHint:
        "Ask a question — the assistant reads your real farm data before answering.",
      disclaimer:
        "AI output is guidance, not a decision. Verify important actions (irrigation, pesticides, selling) with your own judgement or a local agronomist.",
      retry: "Retry",
      loadHistory: "Loading conversation…",
      loadHistoryFail: "Could not load this conversation",
      historyLoaded: "Conversation loaded",
      sessionNew: "New session started",
      starterTitle: "Try asking",
      errorTitle: "The assistant could not answer",
    },
    ta: {
      title: "AI பண்ணை உதவியாளர்",
      subtitle: "எதையும் கேளுங்கள் — பதில்கள் உங்கள் பண்ணையின் உண்மையான தரவில் அமைந்தவை.",
      placeholder: "உங்கள் பயிர்கள், வானிலை, நீர்ப்பாசனம் அல்லது விலைகள் பற்றி கேளுங்கள்…",
      send: "அனுப்பு",
      sending: "அனுப்புகிறது…",
      newChat: "புதிய உரையாடல்",
      history: "வரலாறு",
      sessions: "அமர்வுகள்",
      empty: "ஒரு உரையாடலைத் தொடங்குங்கள்",
      emptyHint:
        "ஒரு கேள்வியைக் கேளுங்கள் — பதில் அளிப்பதற்கு முன் உண்மையான தரவைப் படிக்கிறது.",
      disclaimer:
        "AI வெளியீடு வழிகாட்டுதல் மட்டுமே, முடிவு அல்ல. முக்கியமான செயல்களை (நீர்ப்பாசனம், பூச்சிக்கொல்லி, விற்பனை) உங்கள் சொந்த தீர்ப்பு அல்லது உள்ளூர் வேளாண் வல்லுநருடன் உறுதிப்படுத்தவும்.",
      retry: "மீண்டும் முயற்சி",
      loadHistory: "உரையாடலை ஏற்றுகிறது…",
      loadHistoryFail: "இந்த உரையாடலை ஏற்ற முடியவில்லை",
      historyLoaded: "உரையாடல் ஏற்றப்பட்டது",
      sessionNew: "புதிய அமர்வு தொடங்கப்பட்டது",
      starterTitle: "இப்படிக் கேளுங்கள்",
      errorTitle: "உதவியாளர் பதிலளிக்க முடியவில்லை",
    },
  });

  const { language } = useI18n();
  const { selectedFarmId } = useFarm();
  const toast = useToast();

  const [sessionId, setSessionId] = React.useState("");
  const [messages, setMessages] = React.useState<UiMessage[]>([]);
  const [input, setInput] = React.useState("");
  const [sending, setSending] = React.useState(false);
  const [chatError, setChatError] = React.useState<string | null>(null);
  const [lastUserText, setLastUserText] = React.useState("");
  const [loadingHistory, setLoadingHistory] = React.useState(false);
  const [panelOpen, setPanelOpen] = React.useState(false);

  const scrollRef = React.useRef<HTMLDivElement>(null);

  // session id: restore from sessionStorage (or create one) after mount so
  // server and client render the same initial markup.
  React.useEffect(() => {
    let stored: string | null = null;
    try {
      stored = window.sessionStorage.getItem(SESSION_KEY);
    } catch {
      /* storage unavailable */
    }
    setSessionId(stored && stored.length > 0 ? stored : makeSessionId());
  }, []);

  React.useEffect(() => {
    if (!sessionId) return;
    try {
      window.sessionStorage.setItem(SESSION_KEY, sessionId);
    } catch {
      /* storage unavailable */
    }
  }, [sessionId]);

  // auto-scroll to the newest message
  React.useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, sending, loadingHistory]);

  // session list refreshes whenever a conversation changes
  const sessionsState = useApi<SessionSummary[]>(() => api.assistant.sessions(), []);
  const reloadSessions = sessionsState.reload;

  const runSend = React.useCallback(
    async (rawText: string, appendUser: boolean) => {
      const text = rawText.trim();
      if (!text || sending) return;
      const sid = sessionId || makeSessionId();
      if (!sessionId) setSessionId(sid);

      if (appendUser) {
        setMessages((current) => [
          ...current,
          {
            key: nextMessageKey("u"),
            role: "user",
            text,
            agentsUsed: [],
            dataReferences: [],
            suggestedActions: [],
          },
        ]);
        setLastUserText(text);
      }
      setInput("");
      setChatError(null);
      setSending(true);

      const pendingKey = nextMessageKey("p");
      setMessages((current) => [
        ...current,
        {
          key: pendingKey,
          role: "assistant",
          text: "",
          pending: true,
          agentsUsed: [],
          dataReferences: [],
          suggestedActions: [],
        },
      ]);

      try {
        const response = await api.assistant.chat({
          message: text,
          session_id: sid,
          farm_id: selectedFarmId ?? undefined,
          language,
        });
        if (response.session_id && response.session_id !== sid) {
          setSessionId(response.session_id);
        }
        setMessages((current) =>
          current.map((msg) =>
            msg.key === pendingKey ? fromChatResponse(response, pendingKey) : msg,
          ),
        );
        reloadSessions();
      } catch (err) {
        // drop the typing placeholder, surface a retryable error
        setMessages((current) => current.filter((msg) => msg.key !== pendingKey));
        setChatError(
          err instanceof Error ? err.message : "The request failed. Please try again.",
        );
      } finally {
        setSending(false);
      }
    },
    [language, reloadSessions, selectedFarmId, sending, sessionId],
  );

  const send = React.useCallback(
    (text: string) => {
      void runSend(text, true);
    },
    [runSend],
  );

  const retry = React.useCallback(() => {
    if (lastUserText) void runSend(lastUserText, false);
  }, [lastUserText, runSend]);

  const loadSession = React.useCallback(
    async (sid: string) => {
      setLoadingHistory(true);
      setChatError(null);
      try {
        const history = await api.assistant.history(sid);
        setMessages(history.messages.map(fromHistory));
        setSessionId(sid);
        setPanelOpen(false);
        toast.info(L.historyLoaded);
      } catch (err) {
        setChatError(
          err instanceof Error ? err.message : L.loadHistoryFail,
        );
      } finally {
        setLoadingHistory(false);
      }
    },
    [L.historyLoaded, L.loadHistoryFail, toast],
  );

  const startNewChat = React.useCallback(() => {
    setMessages([]);
    setChatError(null);
    setLastUserText("");
    setSessionId(makeSessionId());
    toast.info(L.sessionNew);
  }, [L.sessionNew, toast]);

  const onSessionDeleted = React.useCallback(
    (sid: string) => {
      if (sid === sessionId) {
        setMessages([]);
        setLastUserText("");
        setSessionId(makeSessionId());
      }
    },
    [sessionId],
  );

  const onKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      send(input);
    }
  };

  const starterPrompts: { en: string; ta: string }[] = [
    {
      en: "Should I irrigate today?",
      ta: "இன்று நீர்ப்பாசனம் செய்ய வேண்டுமா?",
    },
    {
      en: "How are my tomato crops?",
      ta: "என் தக்காளி பயிர்கள் எப்படி உள்ளன?",
    },
    {
      en: "What are tomato prices in Tamil Nadu?",
      ta: "தமிழ்நாட்டில் தக்காளி விலை என்ன?",
    },
    {
      en: "How much did I spend this month?",
      ta: "இந்த மாதம் எவ்வளவு செலவு செய்தேன்?",
    },
    {
      en: "Any disease risk in my fields?",
      ta: "என் வயல்களில் நோய் அபாயம் உள்ளதா?",
    },
    {
      en: "What should I do today?",
      ta: "இன்று என்ன செய்ய வேண்டும்?",
    },
  ];

  const isEmpty = messages.length === 0 && !loadingHistory;

  return (
    <div className="space-y-4">
      {/* header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="flex items-center gap-2 text-lg font-semibold tracking-tight">
            <Sparkles className="size-5 text-primary" /> {L.title}
          </h1>
          <p className="text-xs text-muted-foreground">{L.subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={startNewChat}>
            <MessageSquarePlus /> {L.newChat}
          </Button>
          <Button
            variant="outline"
            size="sm"
            aria-expanded={panelOpen}
            aria-controls="assistant-sessions"
            className="lg:hidden"
            onClick={() => setPanelOpen((value) => !value)}
          >
            <History /> {L.history}
          </Button>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_19rem]">
        {/* chat column */}
        <div className="flex min-w-0 flex-col rounded-xl border border-border bg-card shadow-sm">
          <div
            ref={scrollRef}
            className="h-[58vh] min-h-[320px] space-y-4 overflow-y-auto px-4 py-4"
            aria-live="polite"
            aria-busy={sending || loadingHistory}
          >
            {loadingHistory ? (
              <p className="py-10 text-center text-sm text-muted-foreground">
                {L.loadHistory}
              </p>
            ) : isEmpty ? (
              <div className="space-y-4">
                <EmptyState
                  title={L.empty}
                  description={L.emptyHint}
                  icon={<Sparkles className="size-6" />}
                />
                <div>
                  <p className="mb-2 text-center text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    {L.starterTitle}
                  </p>
                  <div className="flex flex-wrap justify-center gap-2">
                    {starterPrompts.map((prompt) => (
                      <button
                        key={prompt.en}
                        type="button"
                        disabled={sending || !sessionId}
                        onClick={() => send(prompt[language])}
                        className="rounded-full border border-border bg-card px-3 py-1.5 text-xs text-foreground transition-colors hover:border-primary/40 hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60 disabled:pointer-events-none disabled:opacity-50"
                      >
                        {prompt[language]}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              messages.map((message) => <ChatMessage key={message.key} message={message} />)
            )}
          </div>

          {/* error + retry */}
          {chatError ? (
            <div className="flex flex-wrap items-center gap-3 border-t border-border px-4 py-2.5">
              <InlineError message={`${L.errorTitle}: ${chatError}`} />
              {lastUserText ? (
                <Button variant="outline" size="sm" onClick={retry} disabled={sending}>
                  {L.retry}
                </Button>
              ) : null}
            </div>
          ) : null}

          {/* composer */}
          <form
            className="border-t border-border px-4 py-3"
            onSubmit={(event) => {
              event.preventDefault();
              send(input);
            }}
          >
            <div className="flex items-end gap-2">
              <Textarea
                value={input}
                onChange={(event) => setInput(event.target.value)}
                onKeyDown={onKeyDown}
                disabled={sending}
                rows={2}
                aria-label={L.placeholder}
                placeholder={L.placeholder}
                className="min-h-[44px] resize-none"
              />
              <Button
                type="submit"
                disabled={sending || input.trim().length === 0}
                aria-label={L.send}
                className="h-11"
              >
                {sending ? (
                  <>
                    <span className="animate-spin">
                      <SendHorizonal />
                    </span>
                    <span className="hidden sm:inline">{L.sending}</span>
                  </>
                ) : (
                  <>
                    <SendHorizonal />
                    <span className="hidden sm:inline">{L.send}</span>
                  </>
                )}
              </Button>
            </div>
            <p className="mt-2 flex items-start gap-1.5 text-[11px] leading-relaxed text-muted-foreground">
              <Info className="mt-0.5 size-3.5 shrink-0" />
              {L.disclaimer}
            </p>
          </form>
        </div>

        {/* sessions panel — stacked (collapsible) on mobile, fixed column on desktop */}
        <aside
          id="assistant-sessions"
          className={cn(
            "min-w-0 lg:block",
            panelOpen ? "block" : "hidden",
          )}
        >
          <SessionsPanel
            data={sessionsState.data}
            loading={sessionsState.loading}
            error={sessionsState.error}
            reload={reloadSessions}
            currentSessionId={sessionId}
            onSelect={(sid) => void loadSession(sid)}
            onSessionDeleted={onSessionDeleted}
          />
        </aside>
      </div>
    </div>
  );
}
