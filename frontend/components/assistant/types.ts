/**
 * UI-facing message shape for the chat.
 *
 * The backend returns two slightly different shapes (a fresh `ChatResponse`
 * and a stored `ConversationMessage` from history). Both are normalised into
 * `UiMessage` so the renderer only ever deals with one type.
 */
import type {
  AgentUsage,
  ChatResponse,
  ConversationMessage,
  DataReference,
} from "@/lib/types";

export interface SuggestedAction {
  label: string;
  href: string;
}

export interface UiMessage {
  key: string;
  role: "user" | "assistant";
  text: string;
  createdAt?: string | null;
  intent?: string | null;
  engine?: string | null;
  agentsUsed: AgentUsage[];
  dataReferences: DataReference[];
  suggestedActions: SuggestedAction[];
  requiresHumanConfirmation?: boolean;
  pending?: boolean;
}

function normaliseAgents(agents: ConversationMessage["agents_used"]): AgentUsage[] {
  if (!Array.isArray(agents)) return [];
  return agents.map((agent) =>
    typeof agent === "string"
      ? { name: agent, status: "ok", summary: "" }
      : { name: agent.name, status: agent.status ?? "ok", summary: agent.summary ?? "" },
  );
}

function normaliseReferences(
  refs: ConversationMessage["data_references"],
): DataReference[] {
  if (!Array.isArray(refs)) return [];
  return refs.map((ref) =>
    typeof ref === "string"
      ? { label: ref, value: "", source: "" }
      : { label: ref.label, value: ref.value ?? "", source: ref.source ?? "" },
  );
}

let counter = 0;
export function nextMessageKey(prefix = "m"): string {
  counter += 1;
  return `${prefix}-${Date.now()}-${counter}`;
}

/** Turn a live chat response into a renderable assistant message. */
export function fromChatResponse(
  response: ChatResponse,
  key: string,
): UiMessage {
  return {
    key,
    role: "assistant",
    text: response.reply,
    intent: response.intent ?? null,
    engine: response.engine ?? null,
    agentsUsed: Array.isArray(response.agents_used) ? response.agents_used : [],
    dataReferences: Array.isArray(response.data_references)
      ? response.data_references
      : [],
    suggestedActions: Array.isArray(response.suggested_actions)
      ? response.suggested_actions
      : [],
    requiresHumanConfirmation: response.requires_human_confirmation,
  };
}

/** Turn a stored history entry into a renderable message. */
export function fromHistory(message: ConversationMessage, index: number): UiMessage {
  return {
    key: `h-${message.id ?? index}-${index}`,
    role: message.role === "user" ? "user" : "assistant",
    text: message.message,
    createdAt: message.created_at,
    intent: message.intent ?? null,
    engine: message.engine ?? null,
    agentsUsed: normaliseAgents(message.agents_used),
    dataReferences: normaliseReferences(message.data_references),
    suggestedActions: [],
  };
}
