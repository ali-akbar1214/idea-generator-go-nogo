export type StageStatus =
  | "pending"
  | "running"
  | "completed"
  | "waiting"
  | "blocked";

export const DISCOVER_STAGES = [
  "Request",
  "Niches",
  "Ideator",
  "Gap Analyst",
  "Skeptic",
  "Critic",
  "Validate",
  "Result",
] as const;

export const VALIDATE_STAGES = [
  "Intake",
  "Evidence",
  "Scorers",
  "Features",
  "Verdict",
  "Challenge",
  "Stability",
  "Card",
] as const;

const PARALLEL_SCORER_LANES = [
  "Demand & competition",
  "Differentiation",
  "Feasibility",
  "Risk & learning",
] as const;

interface WorkflowPipelineProps {
  workflow: "discover" | "validate";
  stageStatuses: Record<string, StageStatus>;
  debateRound?: number;
  debateMaxRounds?: number;
}

const STATUS_LABEL: Record<StageStatus, string> = {
  pending: "Pending",
  running: "Active",
  completed: "Done",
  waiting: "Waiting",
  blocked: "Blocked",
};

function statusDotClass(status: StageStatus): string {
  switch (status) {
    case "completed":
      return "bg-go border-go";
    case "running":
      return "bg-accent border-accent";
    case "waiting":
      return "bg-pivot border-pivot";
    case "blocked":
      return "bg-nogo border-nogo";
    default:
      return "bg-surface border-line";
  }
}

export function WorkflowPipeline({
  workflow,
  stageStatuses,
  debateRound,
  debateMaxRounds = 3,
}: WorkflowPipelineProps) {
  const stages = workflow === "discover" ? DISCOVER_STAGES : VALIDATE_STAGES;

  return (
    <div className="rounded-panel border border-line bg-surface p-5">
      <div className="mb-4 flex items-center justify-between gap-2 border-b border-line pb-3">
        <span className="eyebrow">
          {workflow === "discover" ? "Discover pipeline" : "Validate pipeline"}
        </span>
        {workflow === "discover" && debateRound !== undefined && (
          <span className="font-mono text-12 tabular-nums text-ink-muted">
            Round {debateRound} of {debateMaxRounds}
          </span>
        )}
      </div>

      <ol className="space-y-0">
        {stages.map((stage, index) => {
          const status = stageStatuses[stage] ?? "pending";
          const isLast = index === stages.length - 1;
          const showParallelLanes =
            workflow === "validate" && stage === "Scorers";

          return (
            <li key={stage} className="relative flex gap-3 pb-4 last:pb-0">
              {!isLast && (
                <span
                  aria-hidden="true"
                  className="absolute left-[7px] top-4 bottom-0 w-px bg-line"
                />
              )}
              <span
                aria-hidden="true"
                className={`relative z-10 mt-1 h-[15px] w-[15px] shrink-0 rounded-control border transition-dossier ${statusDotClass(status)}`}
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-2">
                  <span
                    className={`text-14 ${
                      status === "pending"
                        ? "text-ink-muted"
                        : "font-medium text-ink"
                    }`}
                  >
                    {stage}
                  </span>
                  <span className="font-mono text-12 text-ink-muted">
                    {STATUS_LABEL[status]}
                  </span>
                </div>

                {showParallelLanes && (
                  <div
                    className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2"
                    aria-label="Parallel scorer lanes"
                  >
                    {PARALLEL_SCORER_LANES.map((lane) => (
                      <div
                        key={lane}
                        className="flex items-center justify-between rounded-control border border-line bg-bg px-2.5 py-1.5 text-12"
                      >
                        <span className="truncate text-ink">{lane}</span>
                        <span className="font-mono text-ink-muted">
                          {STATUS_LABEL[status]}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
