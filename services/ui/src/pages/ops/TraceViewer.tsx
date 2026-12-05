import { useQuery } from "@tanstack/react-query";
import { ChevronDown, ChevronRight } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { getRunTrace } from "../../api/endpoints";
import type { TraceStep } from "../../api/types";
import { Button } from "../../components/ui/Button";
import { EmptyState } from "../../components/ui/EmptyState";
import { ErrorBanner } from "../../components/ui/ErrorBanner";
import { Input } from "../../components/ui/Input";
import { DossierSkeleton } from "../../components/ui/Skeleton";
import { formatCurrencyUsd, formatLatencyMs } from "../../lib/format";

interface TraceNode {
  step: TraceStep;
  children: TraceNode[];
}

function buildTraceTree(steps: TraceStep[]): TraceNode[] {
  const map = new Map<string, TraceNode>();
  const roots: TraceNode[] = [];

  for (const step of steps) {
    map.set(String(step.step_id), { step, children: [] });
  }

  for (const step of steps) {
    const node = map.get(String(step.step_id))!;
    const parentId =
      step.parent_step !== null && step.parent_step !== undefined
        ? String(step.parent_step)
        : null;
    const parentNode = parentId ? map.get(parentId) : undefined;
    if (parentNode && parentId !== String(step.step_id)) {
      parentNode.children.push(node);
    } else {
      roots.push(node);
    }
  }

  return roots;
}

function formatPayload(value: unknown): string {
  if (value === undefined || value === null) return "null";
  if (typeof value === "string") return value;
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

function TraceNodeRow({
  node,
  depth,
}: {
  node: TraceNode;
  depth: number;
}) {
  const [expanded, setExpanded] = useState(false);
  const s = node.step;

  return (
    <li className="space-y-2">
      <div
        style={{ marginLeft: `${depth * 20}px` }}
        className={`rounded-panel border bg-surface ${
          s.error ? "border-nogo" : "border-line"
        }`}
      >
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded((prev) => !prev)}
          className="flex w-full flex-wrap items-center justify-between gap-3 px-4 py-3 text-left transition-dossier hover:bg-bg/50"
        >
          <div className="flex items-center gap-2.5">
            {expanded ? (
              <ChevronDown
                size={16}
                strokeWidth={1.5}
                className="text-ink-muted"
                aria-hidden="true"
              />
            ) : (
              <ChevronRight
                size={16}
                strokeWidth={1.5}
                className="text-ink-muted"
                aria-hidden="true"
              />
            )}
            <span className="font-mono text-12 text-ink-muted">
              #{String(s.step_id)}
            </span>
            <span className="text-14 font-medium text-ink">{s.agent}</span>
            <span className="rounded-control border border-line bg-bg px-1.5 py-0.5 font-mono text-12 text-ink-muted">
              {s.kind}
            </span>
            {s.model && (
              <span className="font-mono text-12 text-ink-muted">
                {s.model}
              </span>
            )}
            {s.cache_hit && (
              <span className="rounded-control border border-line bg-bg px-1.5 py-0.5 font-mono text-12 text-ink">
                cache hit
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-4 font-mono text-12 tabular-nums text-ink-muted">
            <span>
              {s.tokens_in}/{s.tokens_out} tok
            </span>
            <span>{formatCurrencyUsd(s.cost_usd)}</span>
            <span>{formatLatencyMs(s.latency_ms)}</span>
            {s.retries > 0 && (
              <span className="text-pivot">{s.retries} retry</span>
            )}
            {s.error && <span className="text-nogo">error</span>}
          </div>
        </button>

        {expanded && (
          <div className="grid grid-cols-1 gap-4 border-t border-line bg-bg/60 p-4 md:grid-cols-2">
            <div>
              <span className="eyebrow block">Input</span>
              <pre className="mt-1.5 max-h-60 overflow-auto rounded-control border border-line bg-surface p-3 font-mono text-12 text-ink">
                {formatPayload(s.input)}
              </pre>
            </div>
            <div>
              <span className="eyebrow block">
                {s.error ? "Output / Error" : "Output"}
              </span>
              <pre className="mt-1.5 max-h-60 overflow-auto rounded-control border border-line bg-surface p-3 font-mono text-12 text-ink">
                {s.error
                  ? `${s.error}\n\n${formatPayload(s.output)}`
                  : formatPayload(s.output)}
              </pre>
            </div>
          </div>
        )}
      </div>

      {node.children.length > 0 && (
        <ul className="space-y-2">
          {node.children.map((child) => (
            <TraceNodeRow
              key={String(child.step.step_id)}
              node={child}
              depth={depth + 1}
            />
          ))}
        </ul>
      )}
    </li>
  );
}

export function TraceViewer({ initialRunId }: { initialRunId?: string }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeRunId =
    initialRunId ?? searchParams.get("run") ?? "run_worked_v1";
  const [draftRunId, setDraftRunId] = useState(activeRunId);

  const traceQuery = useQuery({
    queryKey: ["runTrace", activeRunId],
    queryFn: () => getRunTrace(activeRunId),
    enabled: Boolean(activeRunId),
  });

  const tree = useMemo(
    () => buildTraceTree(traceQuery.data ?? []),
    [traceQuery.data],
  );

  const handleLoadRun = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = draftRunId.trim();
    if (!cleaned) return;
    const next = new URLSearchParams(searchParams);
    next.set("tab", "traces");
    next.set("run", cleaned);
    setSearchParams(next, { replace: true });
  };

  return (
    <div className="space-y-5">
      <form
        onSubmit={handleLoadRun}
        className="flex flex-wrap items-end gap-3 rounded-panel border border-line bg-surface p-4"
      >
        <div className="min-w-[240px] flex-1">
          <Input
            label="Run ID"
            value={draftRunId}
            onChange={(e) => setDraftRunId(e.target.value)}
            placeholder="e.g. run_worked_v1"
          />
        </div>
        <Button type="submit" variant="secondary">
          Load trace
        </Button>
      </form>

      {traceQuery.isLoading ? (
        <DossierSkeleton />
      ) : traceQuery.isError ? (
        <ErrorBanner
          title="Could not load trace"
          message={
            traceQuery.error instanceof Error
              ? traceQuery.error.message
              : "Trace records unavailable."
          }
          onRetry={() => void traceQuery.refetch()}
        />
      ) : tree.length === 0 ? (
        <EmptyState message={`No trace steps recorded for ${activeRunId}.`} />
      ) : (
        <ul className="space-y-2" aria-label="Trace step tree">
          {tree.map((root) => (
            <TraceNodeRow
              key={String(root.step.step_id)}
              node={root}
              depth={0}
            />
          ))}
        </ul>
      )}
    </div>
  );
}
