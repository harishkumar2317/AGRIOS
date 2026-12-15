"use client";

import { BookOpen, Library } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { AsyncSection, EmptyState } from "@/components/data-states";
import { useApi } from "@/hooks/use-api";
import { api } from "@/lib/api";
import { useLabels } from "@/lib/use-labels";
import { diseaseLabels } from "./labels";

type Knowledge = Awaited<ReturnType<typeof api.disease.knowledge>>;

function Section({ title, body }: { title: string; body?: string | null }) {
  if (!body) return null;
  return (
    <div>
      <h4 className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
        {title}
      </h4>
      <p className="whitespace-pre-line text-[13px] leading-relaxed">{body}</p>
    </div>
  );
}

/** Reference entry for the detected disease, loaded from the bundled knowledge base. */
export function KnowledgePanel({ name }: { name: string | null }) {
  const L = useLabels(diseaseLabels);
  const state = useApi<Knowledge>(
    () => api.disease.knowledge(name as string),
    [name],
    { enabled: Boolean(name) },
  );

  if (!name) {
    return (
      <Card>
        <CardContent className="pt-5">
          <EmptyState
            title={L.knowledgeEmpty}
            description={L.knowledgeEmptyHint}
            icon={<Library className="size-6" />}
          />
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <BookOpen className="size-4 text-primary" /> {state.data?.name ?? name}
        </CardTitle>
        <CardDescription>Bundled reference knowledge — not a live diagnosis.</CardDescription>
      </CardHeader>
      <CardContent>
        <AsyncSection
          loading={state.loading}
          error={state.error}
          data={state.data}
          onRetry={state.reload}
          loadingRows={3}
          isEmpty={(entry) =>
            !entry.symptoms && !entry.causes && !entry.recommendations
          }
          empty={
            <EmptyState
              title="No knowledge entry found"
              description={`Nothing is bundled for “${name}” yet.`}
              icon={<Library className="size-6" />}
            />
          }
        >
          {(entry) => (
            <div className="space-y-3">
              <Section title={L.symptoms} body={entry.symptoms} />
              <Section title={L.causes} body={entry.causes} />
              <Section title={L.nextSteps} body={entry.recommendations} />
            </div>
          )}
        </AsyncSection>
      </CardContent>
    </Card>
  );
}
