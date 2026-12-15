"use client";

/**
 * Daily action planner: generates a plan from real farm data, tracks the
 * day's tasks by priority, and keeps a 30-day completion history.
 */
import * as React from "react";
import {
  CalendarCheck,
  Database,
  ListChecks,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { useApi, useMutation } from "@/hooks/use-api";
import { api } from "@/lib/api";
import { useFarm } from "@/lib/farm-context";
import { useT } from "@/lib/i18n";
import type { ActionPlanResponse, Task } from "@/lib/types";
import { percent, todayISO } from "@/lib/utils";
import { AsyncSection, EmptyState, InlineError } from "@/components/data-states";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Select } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast";
import { DeleteTaskDialog } from "@/components/planner/delete-task-dialog";
import { HistoryTable } from "@/components/planner/history-table";
import { TaskDialog } from "@/components/planner/task-dialog";
import { TaskItem } from "@/components/planner/task-item";
import {
  CATEGORIES,
  PRIORITIES,
  STATUSES,
  type TaskStatusFilter,
} from "@/components/planner/constants";

/** The generate endpoint historically returned `source`; action-plan returns `sources`. */
function extractSources(payload: ActionPlanResponse): string[] {
  const sources = (payload as { sources?: unknown }).sources;
  if (Array.isArray(sources) && sources.length > 0) {
    return sources.filter((s): s is string => typeof s === "string");
  }
  const single = (payload as { source?: unknown }).source;
  if (typeof single === "string" && single) return [single];
  return [];
}

function isPriority(value: string): value is (typeof PRIORITIES)[number] {
  return (PRIORITIES as readonly string[]).includes(value);
}

export default function PlannerPage() {
  const t = useT();
  const toast = useToast();
  const { selectedFarm, selectedFarmId } = useFarm();

  const [date, setDate] = React.useState<string>("");
  React.useEffect(() => { setDate((d) => d || todayISO()); }, []);
  const [statusFilter, setStatusFilter] = React.useState<TaskStatusFilter>("all");
  const [categoryFilter, setCategoryFilter] = React.useState<string>("all");
  const [createOpen, setCreateOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<Task | null>(null);
  const [deleting, setDeleting] = React.useState<Task | null>(null);
  const [busyId, setBusyId] = React.useState<number | null>(null);
  const [planSources, setPlanSources] = React.useState<string[]>([]);

  const tasksState = useApi<Task[]>(
    () => api.task.list({ farm_id: selectedFarmId ?? undefined, date }),
    [selectedFarmId, date],
  );
  const historyState = useApi<Task[]>(
    () => api.task.list({ farm_id: selectedFarmId ?? undefined, status: "completed" }),
    [selectedFarmId],
  );

  const generate = useMutation(() =>
    api.task.generate({ farm_id: selectedFarmId ?? undefined, date }),
  );

  const handleGenerate = async () => {
    const result = await generate.run();
    if (result) {
      setPlanSources(extractSources(result));
      toast.success(
        t("planner.generated", "Plan generated"),
        t("planner.generatedCount", `${result.count} tasks added for this day.`),
      );
      tasksState.reload();
      historyState.reload();
    }
  };

  const toggleComplete = async (task: Task) => {
    if (task.status === "completed" || busyId !== null) return;
    setBusyId(task.id);
    try {
      await api.task.complete(task.id);
      toast.success(t("planner.completed", "Task marked complete"));
      tasksState.reload();
      historyState.reload();
    } catch (err) {
      toast.error(
        t("planner.completeFail", "Could not update the task"),
        err instanceof Error ? err.message : undefined,
      );
    } finally {
      setBusyId(null);
    }
  };

  const tasks = tasksState.data ?? [];
  const filtered = tasks.filter(
    (task) =>
      (statusFilter === "all" || task.status === statusFilter) &&
      (categoryFilter === "all" || task.category === categoryFilter),
  );

  const pending = tasks.filter((task) => task.status === "pending").length;
  const completed = tasks.filter((task) => task.status === "completed").length;
  const urgent = tasks.filter(
    (task) => task.priority === "urgent" && task.status !== "completed",
  ).length;
  const total = tasks.length;
  const completionRate = total > 0 ? (completed / total) * 100 : 0;

  // group filtered tasks: urgent → high → medium → low → other
  const groups: { key: string; items: Task[] }[] = [];
  for (const key of [...PRIORITIES, "other"]) {
    const items = filtered.filter((task) =>
      key === "other" ? !isPriority(task.priority) : task.priority === key,
    );
    if (items.length > 0) groups.push({ key, items });
  }

  const [cutoff, setCutoff] = React.useState("");
  React.useEffect(() => { setCutoff(todayISO(-30)); }, []);
  const history = (historyState.data ?? [])
    .filter((task) => task.task_date >= cutoff)
    .sort((a, b) => b.task_date.localeCompare(a.task_date))
    .slice(0, 40);

  const generateButton = (
    <Button
      onClick={() => void handleGenerate()}
      disabled={generate.pending || selectedFarmId === null}
    >
      {generate.pending ? (
        <>
          <Sparkles className="animate-spin" /> {t("planner.generating", "Generating…")}
        </>
      ) : (
        <>
          <Sparkles /> {t("planner.generate", "Generate plan for this day")}
        </>
      )}
    </Button>
  );

  return (
    <div className="space-y-4">
      {/* header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-lg font-semibold tracking-tight">
            <CalendarCheck className="size-5 text-primary" />{" "}
            {t("nav.planner", "Daily Planner")}
          </h1>
          <p className="text-xs text-muted-foreground">
            {selectedFarm
              ? t("planner.subtitle", `Plan for ${selectedFarm.name}`)
              : t("planner.subtitleGeneric", "Plan your farm day")}
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => setCreateOpen(true)}>
          <ListChecks /> {t("planner.newTask", "New task")}
        </Button>
      </div>

      {/* controls */}
      <Card>
        <CardContent className="space-y-3 p-4">
          <div className="flex flex-wrap items-end gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="planner-date">{t("common.date", "Date")}</Label>
              <Input
                id="planner-date"
                type="date"
                value={date}
                onChange={(event) => setDate(event.target.value)}
                className="w-44"
              />
            </div>
            <div className="space-y-1.5">
              <Label>{t("nav.farms", "Farm")}</Label>
              <p className="flex h-9 items-center rounded-md border border-border bg-muted/40 px-3 text-sm text-foreground">
                {selectedFarm ? selectedFarm.name : "—"}
              </p>
            </div>
            <div className="ml-auto">{generateButton}</div>
          </div>

          {generate.error ? <InlineError message={generate.error} /> : null}

          {planSources.length > 0 ? (
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted-foreground">
              <span className="flex items-center gap-1 font-medium text-foreground">
                <Database className="size-3" />
                {t("planner.builtFrom", "Plan built from")}
              </span>
              {planSources.map((source) => (
                <Badge key={source} variant="outline">
                  {source}
                </Badge>
              ))}
            </p>
          ) : null}
        </CardContent>
      </Card>

      {/* stats */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
              {t("status.pending", "Pending")}
            </p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">{pending}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
              {t("status.completed", "Completed")}
            </p>
            <p className="mt-1 text-2xl font-semibold tabular-nums text-success">
              {completed}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
              {t("priority.urgent", "Urgent")}
            </p>
            <p className="mt-1 text-2xl font-semibold tabular-nums text-destructive">
              {urgent}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="space-y-2 p-4">
            <p className="flex items-center gap-1.5 text-[11px] uppercase tracking-wide text-muted-foreground">
              <TrendingUp className="size-3.5" />
              {t("planner.completion", "Completion rate")}
            </p>
            <Progress value={completionRate} />
            <p className="text-xs text-muted-foreground">
              {completed}/{total} · {percent(completionRate)}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* filters */}
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-40 space-y-1.5">
          <Label htmlFor="filter-status">{t("common.status", "Status")}</Label>
          <Select
            id="filter-status"
            value={statusFilter}
            onChange={(event) =>
              setStatusFilter(event.target.value as TaskStatusFilter)
            }
            options={STATUSES.map((value) => ({
              value,
              label:
                value === "all"
                  ? t("common.all", "All")
                  : t(`status.${value}`, value),
            }))}
          />
        </div>
        <div className="w-48 space-y-1.5">
          <Label htmlFor="filter-category">{t("common.filter", "Category")}</Label>
          <Select
            id="filter-category"
            value={categoryFilter}
            onChange={(event) => setCategoryFilter(event.target.value)}
            options={[
              { value: "all", label: t("common.all", "All") },
              ...CATEGORIES.map((category) => ({
                value: category,
                label: t(`category.${category}`, category),
              })),
            ]}
          />
        </div>
        {(statusFilter !== "all" || categoryFilter !== "all") && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setStatusFilter("all");
              setCategoryFilter("all");
            }}
          >
            {t("planner.clearFilters", "Clear filters")}
          </Button>
        )}
      </div>

      {/* task list */}
      <AsyncSection
        loading={tasksState.loading}
        error={tasksState.error}
        data={tasksState.data}
        onRetry={tasksState.reload}
        loadingRows={5}
        label={t("nav.planner", "Daily Planner")}
        isEmpty={() => tasks.length === 0}
        empty={
          <EmptyState
            title={t("planner.empty", "No tasks yet — generate a plan")}
            description={t(
              "planner.emptyHint",
              "The plan is built from your weather forecast, crop growth stages and soil data.",
            )}
            icon={<CalendarCheck className="size-6" />}
            action={generateButton}
          />
        }
      >
        {() =>
          filtered.length === 0 ? (
            <EmptyState
              title={t("planner.filteredEmpty", "No tasks match these filters")}
              description={t(
                "planner.filteredEmptyHint",
                "Change the status or category filter to see more.",
              )}
              action={
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setStatusFilter("all");
                    setCategoryFilter("all");
                  }}
                >
                  {t("planner.clearFilters", "Clear filters")}
                </Button>
              }
            />
          ) : (
            <div className="space-y-4">
              {groups.map((group) => (
                <section key={group.key} aria-label={group.key}>
                  <h2 className="mb-2 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    {group.key === "other"
                      ? t("planner.otherPriority", "Other")
                      : t(`priority.${group.key}`, group.key)}
                    <Badge variant="outline">{group.items.length}</Badge>
                  </h2>
                  <ul className="space-y-2">
                    {group.items.map((task) => (
                      <TaskItem
                        key={task.id}
                        task={task}
                        busy={busyId === task.id}
                        onToggle={(item) => void toggleComplete(item)}
                        onEdit={setEditing}
                        onDelete={setDeleting}
                      />
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          )
        }
      </AsyncSection>

      {/* history */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ListChecks className="size-4 text-muted-foreground" />
            {t("planner.history", "Completed in the last 30 days")}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <AsyncSection
            loading={historyState.loading}
            error={historyState.error}
            data={historyState.data}
            onRetry={historyState.reload}
            loadingRows={3}
            label={t("planner.history", "Completed in the last 30 days")}
            isEmpty={() => history.length === 0}
            empty={
              <EmptyState
                title={t("planner.historyEmpty", "Nothing completed yet")}
                description={t(
                  "planner.historyEmptyHint",
                  "Tasks you complete in the last 30 days will be listed here.",
                )}
              />
            }
          >
            {() => <HistoryTable tasks={history} />}
          </AsyncSection>
        </CardContent>
      </Card>

      {/* dialogs */}
      <TaskDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        defaultDate={date}
        farmId={selectedFarmId}
        onSaved={() => {
          tasksState.reload();
          historyState.reload();
        }}
      />
      <TaskDialog
        open={editing !== null}
        onOpenChange={(open) => {
          if (!open) setEditing(null);
        }}
        task={editing}
        defaultDate={date}
        farmId={selectedFarmId}
        onSaved={() => {
          tasksState.reload();
          historyState.reload();
        }}
      />
      <DeleteTaskDialog
        open={deleting !== null}
        onOpenChange={(open) => {
          if (!open) setDeleting(null);
        }}
        task={deleting}
        onDeleted={() => {
          tasksState.reload();
          historyState.reload();
        }}
      />
    </div>
  );
}
