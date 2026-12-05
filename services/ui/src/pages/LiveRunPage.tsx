import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { answerRunQuestion, approveRunAction, getRun } from "../api/endpoints";
import { subscribeRunEvents, type StreamConnectionMode } from "../api/sse";
import type {
  ApprovalPayload,
  QuestionPayload,
  RunState,
  SseEvent,
} from "../api/types";
import {
  ActivityLog,
  type ActivityLogEntry,
} from "../components/run/ActivityLog";
import { ApprovalDialog } from "../components/run/ApprovalDialog";
import { ClarifyingQuestion } from "../components/run/ClarifyingQuestion";
import { SpendMeter } from "../components/run/SpendMeter";
import {
  DISCOVER_STAGES,
  VALIDATE_STAGES,
  WorkflowPipeline,
  type StageStatus,
} from "../components/run/WorkflowPipeline";
import { Button } from "../components/ui/Button";
import { ErrorBanner } from "../components/ui/ErrorBanner";
import { DossierSkeleton } from "../components/ui/Skeleton";

function mapAgentToStage(
  workflow: "discover" | "validate",
  agent: string,
): string | null {
  const lower = agent.toLowerCase();
  if (workflow === "discover") {
    if (lower.includes("request") || lower.includes("guard")) return "Request";
    if (lower.includes("niche")) return "Niches";
    if (lower.includes("ideat")) return "Ideator";
    if (lower.includes("gap") || lower.includes("analyst"))
      return "Gap Analyst";
    if (lower.includes("skeptic")) return "Skeptic";
    if (lower.includes("critic")) return "Critic";
    if (lower.includes("validat")) return "Validate";
    if (lower.includes("result") || lower.includes("verdict")) return "Result";
    return null;
  }

  if (lower.includes("intake") || lower.includes("guard")) return "Intake";
  if (lower.includes("evidence") || lower.includes("kb")) return "Evidence";
  if (lower.includes("scorer")) return "Scorers";
  if (lower.includes("feature")) return "Features";
  if (lower.includes("verdict")) return "Verdict";
  if (lower.includes("challenge")) return "Challenge";
  if (lower.includes("stabil")) return "Stability";
  if (lower.includes("card")) return "Card";
  return null;
}

function initialStageStatuses(run: RunState): Record<string, StageStatus> {
  const stages = run.workflow === "discover" ? DISCOVER_STAGES : VALIDATE_STAGES;
  const map: Record<string, StageStatus> = {};
  for (const s of stages) {
    map[s] = run.status === "completed" ? "completed" : "pending";
  }
  if (run.status === "blocked" || run.status === "failed") {
    map[stages[0]!] = "blocked";
  } else if (run.status === "awaiting_question" || run.status === "awaiting_approval") {
    map[stages[0]!] = "completed";
    if (stages[1]) map[stages[1]] = "waiting";
  }
  return map;
}

export function LiveRunPage() {
  const { runId = "" } = useParams<{ runId: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const initialFromNav =
    (location.state as { initialRun?: RunState } | null)?.initialRun ?? null;

  const runQuery = useQuery({
    queryKey: ["run", runId],
    queryFn: () => getRun(runId),
    enabled: Boolean(runId),
    initialData: initialFromNav ?? undefined,
  });

  const [runSnapshot, setRunSnapshot] = useState<RunState | null>(
    initialFromNav,
  );
  const [streamMode, setStreamMode] =
    useState<StreamConnectionMode>("connecting");
  const [logEntries, setLogEntries] = useState<ActivityLogEntry[]>([]);
  const [stageStatuses, setStageStatuses] = useState<
    Record<string, StageStatus>
  >({});
  const [pendingQuestion, setPendingQuestion] =
    useState<QuestionPayload | null>(null);
  const [pendingApproval, setPendingApproval] =
    useState<ApprovalPayload | null>(null);
  const [debateRound, setDebateRound] = useState<number | undefined>(undefined);
  const [spend, setSpend] = useState({
    costUsd: 0,
    budgetUsd: 0.5,
    tokensIn: 0,
    tokensOut: 0,
  });
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [milestoneText, setMilestoneText] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    if (!runQuery.data) return;
    const data = runQuery.data;
    setRunSnapshot(data);
    setStageStatuses(initialStageStatuses(data));
    setPendingQuestion(data.pending_question ?? null);
    setPendingApproval(data.pending_approval ?? null);
    setDebateRound(data.debate_round);
    setSpend({
      costUsd: data.cost_usd,
      budgetUsd: data.budget_usd,
      tokensIn: data.tokens_in,
      tokensOut: data.tokens_out,
    });

    if (data.traces.length > 0) {
      setLogEntries((prev) => {
        if (prev.length > 0) return prev;
        return data.traces.map((t) => ({
          id: `trace_${t.step_id}`,
          ts: t.ts,
          agent: t.agent,
          kind: "tool_call",
          tool: t.tool ?? undefined,
          summary: t.error ? t.error : `${t.kind} completed`,
          latencyMs: t.latency_ms,
          cacheHit: t.cache_hit,
          error: t.error,
        }));
      });
    }
  }, [runQuery.data]);

  const isTerminal =
    runSnapshot?.status === "completed" ||
    runSnapshot?.status === "failed" ||
    runSnapshot?.status === "blocked";

  useEffect(() => {
    if (isTerminal) return;
    const timer = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [isTerminal]);

  const handleSseEvent = useCallback(
    (evt: SseEvent) => {
      const workflow = runSnapshot?.workflow ?? "validate";

      if (evt.type === "agent_started") {
        const stage = mapAgentToStage(workflow, evt.agent);
        if (stage) {
          setStageStatuses((prev) => ({ ...prev, [stage]: "running" }));
          setMilestoneText(`Stage ${stage} started.`);
        }
        if (evt.debate_round !== undefined) {
          setDebateRound(evt.debate_round);
        }
        return;
      }

      if (evt.type === "agent_finished") {
        const stage = mapAgentToStage(workflow, evt.agent);
        if (stage) {
          setStageStatuses((prev) => ({ ...prev, [stage]: "completed" }));
        }
        return;
      }

      if (evt.type === "tool_call") {
        setLogEntries((prev) => [
          ...prev,
          {
            id: evt.id,
            ts: evt.ts,
            agent: evt.agent,
            kind: "tool_call",
            tool: evt.tool,
            summary: evt.summary,
            latencyMs: evt.latency_ms,
            cacheHit: evt.cache_hit,
            error: evt.error,
          },
        ]);
        return;
      }

      if (evt.type === "spend") {
        setSpend({
          costUsd: evt.cost_usd,
          budgetUsd: evt.budget_usd,
          tokensIn: evt.tokens_in,
          tokensOut: evt.tokens_out,
        });
        return;
      }

      if (evt.type === "question") {
        setPendingQuestion({
          question_id: evt.question_id,
          text: evt.text,
          why_it_matters: evt.why_it_matters,
          input_type: evt.input_type,
          options: evt.options,
        });
        setMilestoneText("Clarifying question requires your input.");
        return;
      }

      if (evt.type === "approval_required") {
        setPendingApproval({
          approval_id: evt.approval_id,
          action: evt.action,
          estimated_cost_usd: evt.estimated_cost_usd,
          spent_usd: evt.spent_usd,
          budget_usd: evt.budget_usd,
        });
        setMilestoneText("Budget approval required before continuing.");
        return;
      }

      if (
        evt.type === "retry" ||
        evt.type === "fallback" ||
        evt.type === "injection_blocked"
      ) {
        setLogEntries((prev) => [
          ...prev,
          {
            id: evt.id,
            ts: evt.ts,
            agent: evt.agent,
            kind: evt.type,
            summary: evt.detail,
          },
        ]);
        if (evt.type === "injection_blocked") {
          setMilestoneText("Input blocked by guardrail.");
        }
        return;
      }

      if (evt.type === "completed") {
        setMilestoneText("Run completed.");
        void queryClient.invalidateQueries({ queryKey: ["run", runId] });
        return;
      }

      if (evt.type === "failed") {
        setMilestoneText(`Run failed: ${evt.message}`);
        void queryClient.invalidateQueries({ queryKey: ["run", runId] });
      }
    },
    [queryClient, runId, runSnapshot?.workflow],
  );

  useEffect(() => {
    if (!runId || !runSnapshot) return;
    if (
      runSnapshot.status === "completed" ||
      runSnapshot.status === "failed" ||
      runSnapshot.status === "blocked"
    ) {
      setStreamMode("closed");
      return;
    }

    const close = subscribeRunEvents(runId, {
      onEvent: handleSseEvent,
      onModeChange: setStreamMode,
      onPollState: (polled) => {
        setRunSnapshot(polled);
        queryClient.setQueryData(["run", runId], polled);
      },
    });
    return () => close();
  }, [handleSseEvent, queryClient, runId, runSnapshot]);

  const answerMutation = useMutation({
    mutationFn: ({
      questionId,
      answer,
    }: {
      questionId: string;
      answer: string;
    }) => answerRunQuestion(runId, { question_id: questionId, answer }),
    onSuccess: (updated) => {
      setActionError(null);
      setPendingQuestion(null);
      setRunSnapshot(updated);
      queryClient.setQueryData(["run", runId], updated);
      setMilestoneText("Clarification submitted; run resumed.");
    },
    onError: (err) => {
      setActionError(
        err instanceof Error ? err.message : "Failed to submit answer.",
      );
    },
  });

  const approveMutation = useMutation({
    mutationFn: ({
      approvalId,
      approved,
    }: {
      approvalId: string;
      approved: boolean;
    }) => approveRunAction(runId, { approval_id: approvalId, approved }),
    onSuccess: (updated) => {
      setActionError(null);
      setPendingApproval(null);
      setRunSnapshot(updated);
      queryClient.setQueryData(["run", runId], updated);
      setMilestoneText(
        updated.status === "blocked"
          ? "Deep search declined."
          : "Deep search approved; run completed.",
      );
    },
    onError: (err) => {
      setActionError(
        err instanceof Error ? err.message : "Failed to submit approval.",
      );
    },
  });

  const primaryIdeaId = useMemo(() => {
    if (!runSnapshot) return null;
    if (runSnapshot.verdicts.length > 0) {
      return runSnapshot.verdicts[0]!.idea_id;
    }
    if (runSnapshot.result_ref && runSnapshot.workflow === "validate") {
      return runSnapshot.result_ref;
    }
    return null;
  }, [runSnapshot]);

  if (runQuery.isLoading && !runSnapshot) {
    return <DossierSkeleton />;
  }

  if (runQuery.isError && !runSnapshot) {
    return (
      <ErrorBanner
        title="Could not load run"
        message={
          runQuery.error instanceof Error
            ? runQuery.error.message
            : "Run record unavailable."
        }
        onRetry={() => void runQuery.refetch()}
      />
    );
  }

  if (!runSnapshot) {
    return null;
  }

  const connectionLabel =
    streamMode === "live"
      ? "Live stream"
      : streamMode === "reconnecting"
        ? "Reconnecting..."
        : streamMode === "polling"
          ? "Polling fallback"
          : isTerminal
            ? "Run settled"
            : "Connecting";

  return (
    <div className="space-y-6">
      {/* ARIA live region strictly for milestones, never every log line */}
      <div role="status" aria-live="polite" className="sr-only">
        {milestoneText}
      </div>

      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-5">
        <div>
          <div className="flex items-center gap-3">
            <span className="eyebrow">
              {runSnapshot.workflow === "discover"
                ? "Discover run"
                : "Validate run"}
            </span>
            <span className="font-mono text-12 text-ink-muted">{runId}</span>
          </div>
          <h1 className="mt-1 font-serif text-36 font-medium text-ink">
            {runSnapshot.status === "awaiting_approval"
              ? "Waiting for budget approval"
              : runSnapshot.status === "awaiting_question"
                ? "Waiting for clarification"
                : runSnapshot.status === "completed"
                  ? "Evaluation complete"
                  : runSnapshot.status === "blocked" ||
                      runSnapshot.status === "failed"
                    ? "Run halted"
                    : "Evaluating project"}
          </h1>
          {runSnapshot.message && (
            <p className="measure mt-1 text-14 text-ink-muted">
              {runSnapshot.message}
            </p>
          )}
        </div>

        <div className="flex items-center gap-3">
          <span className="rounded-control border border-line bg-surface px-2.5 py-1 font-mono text-12 text-ink-muted">
            {connectionLabel}
          </span>
          <Link
            to={`/ops?tab=traces&run=${encodeURIComponent(runId)}`}
            className="text-13 text-accent underline"
          >
            Inspect trace
          </Link>
        </div>
      </header>

      <SpendMeter
        costUsd={spend.costUsd}
        budgetUsd={spend.budgetUsd}
        tokensIn={spend.tokensIn}
        tokensOut={spend.tokensOut}
        elapsedSeconds={elapsedSeconds}
      />

      {runSnapshot.status === "completed" && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-panel border border-go bg-surface px-4 py-3">
          <p className="text-14 text-ink">
            {runSnapshot.workflow === "discover"
              ? `${runSnapshot.verdicts.length} ranked ideas ready to review.`
              : "Verdict dossier is ready."}
          </p>
          {runSnapshot.workflow === "discover" ? (
            <Button
              variant="primary"
              onClick={() =>
                navigate(`/discover?run=${encodeURIComponent(runId)}`, {
                  state: { run: runSnapshot },
                })
              }
            >
              Open discovery table
            </Button>
          ) : (
            primaryIdeaId && (
              <Button
                variant="primary"
                onClick={() =>
                  navigate(`/ideas/${encodeURIComponent(primaryIdeaId)}`, {
                    state: { verdict: runSnapshot.verdicts[0] },
                  })
                }
              >
                Open verdict card
              </Button>
            )
          )}
        </div>
      )}

      {(runSnapshot.status === "blocked" || runSnapshot.status === "failed") && (
        <ErrorBanner
          title={
            runSnapshot.status === "blocked" ? "Run stopped" : "Run failed"
          }
          message={
            runSnapshot.message ||
            "The run did not complete. Review the activity log or adjust your input."
          }
          onRetry={() => navigate("/validate")}
          retryLabel="Back to Validate"
        />
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-5">
          <WorkflowPipeline
            workflow={runSnapshot.workflow}
            stageStatuses={stageStatuses}
            debateRound={debateRound ?? runSnapshot.debate_round}
            debateMaxRounds={runSnapshot.debate_max_rounds ?? 3}
          />

          {pendingQuestion && (
            <ClarifyingQuestion
              question={pendingQuestion}
              onSubmitAnswer={(questionId, answer) =>
                answerMutation.mutate({ questionId, answer })
              }
              isSubmitting={answerMutation.isPending}
              error={actionError}
            />
          )}

          {pendingApproval && (
            <div className="rounded-panel border border-pivot bg-surface p-4 text-13 text-ink">
              Run paused pending your approval decision in the dialog.
            </div>
          )}
        </div>

        <div className="lg:col-span-7">
          <ActivityLog entries={logEntries} />
        </div>
      </div>

      {pendingApproval && (
        <ApprovalDialog
          open={Boolean(pendingApproval)}
          approval={pendingApproval}
          onDecision={(approved) =>
            approveMutation.mutate({
              approvalId: pendingApproval.approval_id,
              approved,
            })
          }
          isSubmitting={approveMutation.isPending}
          error={actionError}
        />
      )}
    </div>
  );
}
