"use client";

/**
 * Right-hand session panel: past conversations with message counts and a
 * delete action. Clicking a session loads its history into the chat.
 */
import type { MouseEvent } from "react";
import { History, MessageSquare, Trash2 } from "lucide-react";
import { api } from "@/lib/api";
import { useLabels } from "@/lib/use-labels";
import { cn, formatDateTime } from "@/lib/utils";
import { AsyncSection, EmptyState } from "@/components/data-states";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";

interface SessionSummary {
  session_id: string;
  last_message_at?: string;
  message_count: number;
}

export function SessionsPanel({
  data,
  loading,
  error,
  reload,
  currentSessionId,
  onSelect,
  onSessionDeleted,
}: {
  data: SessionSummary[] | null;
  loading: boolean;
  error: string | null;
  reload: () => void;
  currentSessionId: string;
  onSelect: (sessionId: string) => void;
  onSessionDeleted: (sessionId: string) => void;
}) {
  const L = useLabels({
    en: {
      title: "Session history",
      messages: "messages",
      open: "Open this conversation",
      remove: "Delete conversation",
      empty: "No past conversations",
      emptyHint: "Start asking questions — your sessions will be listed here.",
      deleted: "Conversation deleted",
      deleteFail: "Could not delete the conversation",
    },
    ta: {
      title: "உரையாடல் வரலாறு",
      messages: "செய்திகள்",
      open: "இந்த உரையாடலைத் திற",
      remove: "உரையாடலை நீக்கு",
      empty: "கடந்த உரையாடல்கள் இல்லை",
      emptyHint: "கேள்விகள் கேளுங்கள் — உங்கள் அமர்வுகள் இங்கு பட்டியலிடப்படும்.",
      deleted: "உரையாடல் நீக்கப்பட்டது",
      deleteFail: "உரையாடலை நீக்க முடியவில்லை",
    },
  });
  const toast = useToast();

  const remove = async (event: MouseEvent, sessionId: string) => {
    event.stopPropagation();
    try {
      await api.assistant.deleteSession(sessionId);
      toast.success(L.deleted);
      onSessionDeleted(sessionId);
      reload();
    } catch (err) {
      toast.error(L.deleteFail, err instanceof Error ? err.message : undefined);
    }
  };

  return (
    <div className="flex h-full flex-col rounded-xl border border-border bg-card shadow-sm">
      <div className="flex items-center gap-2 border-b border-border px-4 py-3">
        <History className="size-4 text-muted-foreground" />
        <h2 className="text-sm font-semibold">{L.title}</h2>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        <AsyncSection
          loading={loading}
          error={error}
          data={data}
          onRetry={reload}
          loadingRows={4}
          label={L.title}
          isEmpty={(items) => items.length === 0}
          empty={
            <EmptyState
              title={L.empty}
              description={L.emptyHint}
              icon={<MessageSquare className="size-6" />}
            />
          }
        >
          {(items) => (
            <ul className="space-y-1.5">
              {items.map((session) => {
                const active = session.session_id === currentSessionId;
                return (
                  <li key={session.session_id}>
                    <div
                      className={cn(
                        "group flex items-center gap-1 rounded-lg border px-2.5 py-2 transition-colors",
                        active
                          ? "border-primary/40 bg-primary/5"
                          : "border-border bg-card hover:bg-accent",
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => onSelect(session.session_id)}
                        aria-label={`${L.open}: ${session.session_id}`}
                        className="min-w-0 flex-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
                      >
                        <span className="block truncate text-xs font-medium text-foreground">
                          {session.session_id}
                        </span>
                        <span className="mt-0.5 block text-[10px] text-muted-foreground">
                          {session.message_count} {L.messages}
                          {session.last_message_at
                            ? ` · ${formatDateTime(session.last_message_at)}`
                            : ""}
                        </span>
                      </button>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`${L.remove}: ${session.session_id}`}
                        onClick={(event) => remove(event, session.session_id)}
                        className="shrink-0 text-muted-foreground hover:text-destructive"
                      >
                        <Trash2 />
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </AsyncSection>
      </div>
    </div>
  );
}
