import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { applyWhatIf, getIdeaVersions, startValidate } from "../api/endpoints";
import type { Evidence, Verdict, WhatIfSuggestion } from "../api/types";
import { ErrorBanner } from "../components/ui/ErrorBanner";
import { Select } from "../components/ui/Select";
import { DossierSkeleton } from "../components/ui/Skeleton";
import { ChallengeControl } from "../components/verdict/ChallengeControl";
import { DimensionRows } from "../components/verdict/DimensionRows";
import {
  EvidenceDrawer,
  EvidenceList,
} from "../components/verdict/EvidenceDrawer";
import { GateList } from "../components/verdict/GateList";
import { InsufficientEvidenceView } from "../components/verdict/InsufficientEvidenceView";
import {
  VERDICT_COLOR_VAR,
  VERDICT_DISPLAY_TEXT,
  VerdictMark,
} from "../components/verdict/VerdictMark";
import { VerdictRuler } from "../components/verdict/VerdictRuler";
import { VersionDiff } from "../components/verdict/VersionDiff";
import { WhatIfPanel } from "../components/verdict/WhatIfPanel";
import { useAuth } from "../context/AuthContext";

interface VerdictPageProps {
  initialVersions?: Verdict[];
}

export function VerdictPage({ initialVersions }: VerdictPageProps) {
  const { ideaId = "idea_worked_example", version: versionParam } = useParams<{
    ideaId: string;
    version?: string;
  }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { profile } = useAuth();

  const versionsQuery = useQuery({
    queryKey: ["ideaVersions", ideaId],
    queryFn: () => getIdeaVersions(ideaId),
    enabled: Boolean(ideaId) && !initialVersions,
    initialData: initialVersions,
  });

  const versions = useMemo(
    () =>
      [...(versionsQuery.data ?? [])].sort((a, b) => a.version - b.version),
    [versionsQuery.data],
  );

  const requestedVersion = versionParam ? Number(versionParam) : undefined;
  const activeVerdict = useMemo(() => {
    if (versions.length === 0) return null;
    if (requestedVersion !== undefined) {
      const match = versions.find((v) => v.version === requestedVersion);
      if (match) return match;
    }
    return versions[versions.length - 1] ?? null;
  }, [versions, requestedVersion]);

  const previousVerdict = useMemo(() => {
    if (!activeVerdict || activeVerdict.version <= 1) return null;
    return (
      versions.find((v) => v.version === activeVerdict.version - 1) ?? null
    );
  }, [activeVerdict, versions]);

  const [selectedEvidence, setSelectedEvidence] = useState<Evidence | null>(
    null,
  );
  const [applyingSuggestionId, setApplyingSuggestionId] = useState<
    string | null
  >(null);
  const [whatIfError, setWhatIfError] = useState<string | null>(null);

  useEffect(() => {
    setSelectedEvidence(null);
    setWhatIfError(null);
  }, [ideaId, activeVerdict?.version]);

  const whatIfMutation = useMutation({
    mutationFn: (suggestion: WhatIfSuggestion) => {
      const overrides =
        suggestion.dimension && suggestion.target_score !== undefined
          ? { [suggestion.dimension]: suggestion.target_score }
          : undefined;
      return applyWhatIf(ideaId, {
        suggestion_id: suggestion.id,
        change: suggestion.change,
        overrides,
      });
    },
    onSuccess: (nextVerdict) => {
      setApplyingSuggestionId(null);
      setWhatIfError(null);
      queryClient.setQueryData<Verdict[]>(
        ["ideaVersions", ideaId],
        (prev = []) => {
          const withoutSame = prev.filter(
            (v) => v.version !== nextVerdict.version,
          );
          return [...withoutSame, nextVerdict];
        },
      );
      navigate(
        `/ideas/${encodeURIComponent(ideaId)}/versions/${nextVerdict.version}`,
      );
    },
    onError: (err) => {
      setApplyingSuggestionId(null);
      setWhatIfError(
        err instanceof Error ? err.message : "What-if evaluation failed.",
      );
    },
  });

  const deeperSearchMutation = useMutation({
    mutationFn: async () => {
      if (!profile || !activeVerdict) {
        throw new Error("Profile is required to start a deeper search.");
      }
      return startValidate({
        idea_id: activeVerdict.idea_id,
        idea_title: activeVerdict.idea_title,
        idea_summary:
          activeVerdict.reason ??
          activeVerdict.idea_title ??
          activeVerdict.idea_id,
        profile,
        deeper_search: true,
      });
    },
    onSuccess: (run) => {
      navigate(`/runs/${encodeURIComponent(run.run_id)}`, {
        state: { initialRun: run },
      });
    },
  });

  if (versionsQuery.isLoading) {
    return <DossierSkeleton />;
  }

  if (versionsQuery.isError) {
    return (
      <ErrorBanner
        title="Could not load verdict dossier"
        message={
          versionsQuery.error instanceof Error
            ? versionsQuery.error.message
            : "Verdict data unavailable."
        }
        onRetry={() => void versionsQuery.refetch()}
      />
    );
  }

  if (!activeVerdict) {
    return (
      <ErrorBanner
        title="Verdict not found"
        message={`No verdict versions exist for ${ideaId}.`}
      />
    );
  }

  const evidenceList = Object.values(activeVerdict.evidence ?? {});
  const isInsufficient = activeVerdict.verdict === "INSUFFICIENT_EVIDENCE";

  return (
    <div
      className={`grid grid-cols-1 gap-8 ${
        selectedEvidence ? "lg:grid-cols-12" : ""
      }`}
    >
      <article
        className={`space-y-8 ${
          selectedEvidence ? "lg:col-span-8" : "w-full"
        }`}
      >
        {/* 1. Idea title, version selector, run id */}
        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-5">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-3">
              <span className="eyebrow">Decision dossier</span>
              <Link
                to={`/ops?tab=traces&run=${encodeURIComponent(activeVerdict.run_id)}`}
                className="font-mono text-12 text-ink-muted underline hover:text-accent"
              >
                {activeVerdict.run_id}
              </Link>
              <span className="font-mono text-12 text-ink-muted">
                {activeVerdict.idea_id}
              </span>
            </div>
            <h1 className="font-serif text-36 font-medium text-ink">
              {activeVerdict.idea_title ?? activeVerdict.idea_id}
            </h1>
          </div>

          <div className="w-40">
            <Select
              label="Version"
              aria-label="Verdict version"
              value={String(activeVerdict.version)}
              onChange={(e) =>
                navigate(
                  `/ideas/${encodeURIComponent(ideaId)}/versions/${e.target.value}`,
                )
              }
            >
              {versions.map((v) => (
                <option key={v.version} value={String(v.version)}>
                  v{v.version} ({v.verdict})
                </option>
              ))}
            </Select>
          </div>
        </header>

        {isInsufficient ? (
          <InsufficientEvidenceView
            verdict={activeVerdict}
            onRefineIdea={() =>
              navigate("/validate", {
                state: {
                  idea_title: activeVerdict.idea_title,
                  idea_summary: activeVerdict.reason ?? "",
                },
              })
            }
            onRequestDeeperSearch={() => deeperSearchMutation.mutate()}
            isRequestingDeeperSearch={deeperSearchMutation.isPending}
            onInspectEvidence={(ev) => setSelectedEvidence(ev)}
          />
        ) : (
          <>
            {/* 2. Verdict word at 56px serif, mark, stability label, one-sentence reason */}
            <section
              aria-label="Verdict summary"
              className="space-y-3 border-b border-line pb-6"
            >
              <div className="flex flex-wrap items-center gap-4">
                <VerdictMark verdict={activeVerdict.verdict} size={28} />
                <span
                  className="font-serif text-56 leading-none"
                  style={{ color: VERDICT_COLOR_VAR[activeVerdict.verdict] }}
                  data-testid="verdict-word"
                >
                  {VERDICT_DISPLAY_TEXT[activeVerdict.verdict]}
                </span>
                {activeVerdict.stability && (
                  <span
                    className="rounded-control border border-line bg-surface px-2.5 py-1 font-mono text-13 text-ink"
                    data-testid="verdict-stability"
                  >
                    {activeVerdict.stability}
                  </span>
                )}
              </div>

              {activeVerdict.reason && (
                <p className="measure text-16 text-ink">
                  {activeVerdict.reason}
                </p>
              )}

              {activeVerdict.sensitivity?.note && (
                <p className="measure font-mono text-12 text-ink-muted">
                  Sensitivity: {activeVerdict.sensitivity.note}
                </p>
              )}
            </section>

            {/* 3. Large verdict ruler with score and confidence */}
            {activeVerdict.score !== undefined && (
              <section className="rounded-panel border border-line bg-surface p-6">
                <VerdictRuler
                  score={activeVerdict.score}
                  previousScore={previousVerdict?.score}
                  verdict={activeVerdict.verdict}
                  thresholds={activeVerdict.thresholds}
                  stability={activeVerdict.stability}
                  sensitivity={activeVerdict.sensitivity}
                  confidence={activeVerdict.confidence}
                  size="lg"
                />
              </section>
            )}

            {/* 4. Gates in decision order */}
            <GateList
              gates={activeVerdict.gates}
              gateDetails={activeVerdict.gate_details}
              gateReasons={activeVerdict.gate_reasons}
            />

            {/* 5 & 6. Six dimensions + expandable details + Challenge */}
            {activeVerdict.scores && activeVerdict.scores.length > 0 && (
              <DimensionRows
                scores={activeVerdict.scores}
                weights={activeVerdict.weights}
                floor={activeVerdict.thresholds.floor}
                weakestDimension={activeVerdict.weakest_dimension}
                evidenceMap={activeVerdict.evidence}
                onSelectEvidence={(ev) => setSelectedEvidence(ev)}
                renderChallenge={(dimScore) => (
                  <ChallengeControl
                    ideaId={activeVerdict.idea_id}
                    claimId={`${activeVerdict.idea_id}_${dimScore.dimension}_v${activeVerdict.version}`}
                    dimension={dimScore.dimension}
                    claimText={dimScore.reason}
                    version={activeVerdict.version}
                    onSelectEvidence={(ev) => setSelectedEvidence(ev)}
                  />
                )}
              />
            )}

            {/* 7. Evidence list */}
            {evidenceList.length > 0 && (
              <section aria-label="Evidence citations" className="space-y-3">
                <h2 className="eyebrow">Retrieved evidence ({evidenceList.length})</h2>
                <EvidenceList
                  evidence={evidenceList}
                  onInspect={(ev) => setSelectedEvidence(ev)}
                />
              </section>
            )}

            {/* v1 -> v2 diff when viewing v2+ */}
            {previousVerdict && (
              <VersionDiff
                previous={previousVerdict}
                current={activeVerdict}
              />
            )}

            {/* 8. What would make this GO */}
            <WhatIfPanel
              verdict={activeVerdict}
              onApply={(suggestion) => {
                const key = suggestion.id ?? suggestion.change;
                setApplyingSuggestionId(key);
                whatIfMutation.mutate(suggestion);
              }}
              applyingId={applyingSuggestionId}
              error={whatIfError}
            />
          </>
        )}

        {/* 9. Footer */}
        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4 text-12 text-ink-muted">
          <div className="flex flex-wrap items-center gap-3 font-mono">
            <span>Engine: {activeVerdict.versions.engine}</span>
            <span>Rubric: {activeVerdict.versions.rubrics}</span>
            <span>Weights: {activeVerdict.versions.profile_weights}</span>
            {activeVerdict.cache_hit && (
              <span className="rounded-control border border-line bg-surface px-2 py-0.5 text-ink">
                Cache hit
              </span>
            )}
          </div>
          <p>Decision support, not a prediction of success.</p>
        </footer>
      </article>

      {selectedEvidence && (
        <div className="lg:col-span-4">
          <EvidenceDrawer
            selected={selectedEvidence}
            onClose={() => setSelectedEvidence(null)}
          />
        </div>
      )}
    </div>
  );
}
