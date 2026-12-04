import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { compareIdeas, getIdeaVersions, listIdeas } from "../api/endpoints";
import { DumbbellChart } from "../components/compare/DumbbellChart";
import { ErrorBanner } from "../components/ui/ErrorBanner";
import { Select } from "../components/ui/Select";
import { DossierSkeleton } from "../components/ui/Skeleton";
import { VerdictBadge } from "../components/verdict/VerdictBadge";
import { VerdictRuler } from "../components/verdict/VerdictRuler";
import { DIMENSION_LABELS, ORDERED_DIMENSIONS } from "../lib/format";

export function ComparePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const ideasQuery = useQuery({
    queryKey: ["ideas"],
    queryFn: listIdeas,
  });

  const ideas = useMemo(() => ideasQuery.data ?? [], [ideasQuery.data]);
  const paramA = searchParams.get("a") ?? ideas[0]?.idea_id ?? "idea_worked_example";
  const paramB = searchParams.get("b") ?? ideas[1]?.idea_id ?? "idea_pivot";
  const vaParam = searchParams.get("va");
  const vbParam = searchParams.get("vb");

  useEffect(() => {
    if (!searchParams.get("a") && ideas.length >= 2) {
      const next = new URLSearchParams(searchParams);
      next.set("a", ideas[0]!.idea_id);
      next.set("b", ideas[1]!.idea_id);
      setSearchParams(next, { replace: true });
    }
  }, [ideas, searchParams, setSearchParams]);

  const versionsAQuery = useQuery({
    queryKey: ["ideaVersions", paramA],
    queryFn: () => getIdeaVersions(paramA),
    enabled: Boolean(paramA),
  });

  const versionsBQuery = useQuery({
    queryKey: ["ideaVersions", paramB],
    queryFn: () => getIdeaVersions(paramB),
    enabled: Boolean(paramB),
  });

  const compareQuery = useQuery({
    queryKey: ["compare", paramA, paramB, vaParam, vbParam],
    queryFn: () =>
      compareIdeas({
        a: paramA,
        b: paramB,
        va: vaParam ? Number(vaParam) : undefined,
        vb: vbParam ? Number(vbParam) : undefined,
      }),
    enabled: Boolean(paramA && paramB),
  });

  const updateParam = (key: string, val: string) => {
    const next = new URLSearchParams(searchParams);
    if (val) next.set(key, val);
    else next.delete(key);
    if (key === "a") next.delete("va");
    if (key === "b") next.delete("vb");
    setSearchParams(next, { replace: true });
  };

  if (ideasQuery.isLoading || compareQuery.isLoading) {
    return <DossierSkeleton />;
  }

  if (compareQuery.isError) {
    return (
      <ErrorBanner
        title="Comparison failed"
        message={
          compareQuery.error instanceof Error
            ? compareQuery.error.message
            : "Could not load ideas for comparison."
        }
        onRetry={() => void compareQuery.refetch()}
      />
    );
  }

  const ideaA = compareQuery.data?.idea_a;
  const ideaB = compareQuery.data?.idea_b;

  if (!ideaA || !ideaB) {
    return (
      <ErrorBanner
        title="Select two ideas"
        message="Choose two evaluated ideas or versions to compare."
      />
    );
  }

  const notLikeForLike =
    ideaA.versions.rubrics !== ideaB.versions.rubrics ||
    ideaA.versions.profile_weights !== ideaB.versions.profile_weights;

  const scoresA = new Map(
    (ideaA.scores ?? []).map((s) => [s.dimension, s.score]),
  );
  const scoresB = new Map(
    (ideaB.scores ?? []).map((s) => [s.dimension, s.score]),
  );

  return (
    <div className="space-y-8">
      <header className="border-b border-line pb-5">
        <span className="eyebrow">Side-by-side analysis · Compare</span>
        <h1 className="mt-1 font-serif text-36 font-medium text-ink">
          Compare two evaluations
        </h1>
        <p className="measure mt-2 text-14 text-ink-muted">
          Align six dimension scores, weights, and verdict rulers across two
          ideas or two versions of the same idea.
        </p>
      </header>

      <div className="grid grid-cols-1 gap-4 rounded-panel border border-line bg-surface p-5 md:grid-cols-2">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <Select
              label="Idea A (filled dot)"
              value={paramA}
              onChange={(e) => updateParam("a", e.target.value)}
            >
              {ideas.map((item) => (
                <option key={item.idea_id} value={item.idea_id}>
                  {item.title}
                </option>
              ))}
            </Select>
          </div>
          <Select
            label="Version A"
            value={String(ideaA.version)}
            onChange={(e) => updateParam("va", e.target.value)}
          >
            {(versionsAQuery.data ?? [ideaA]).map((v) => (
              <option key={v.version} value={String(v.version)}>
                v{v.version}
              </option>
            ))}
          </Select>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <Select
              label="Idea B (hollow dot)"
              value={paramB}
              onChange={(e) => updateParam("b", e.target.value)}
            >
              {ideas.map((item) => (
                <option key={item.idea_id} value={item.idea_id}>
                  {item.title}
                </option>
              ))}
            </Select>
          </div>
          <Select
            label="Version B"
            value={String(ideaB.version)}
            onChange={(e) => updateParam("vb", e.target.value)}
          >
            {(versionsBQuery.data ?? [ideaB]).map((v) => (
              <option key={v.version} value={String(v.version)}>
                v{v.version}
              </option>
            ))}
          </Select>
        </div>
      </div>

      {notLikeForLike && (
        <div
          role="alert"
          data-testid="compare-version-mismatch"
          className="rounded-panel border border-pivot bg-surface px-4 py-3 text-13 text-ink"
        >
          <strong>Not like-for-like:</strong> rubric or profile weight versions
          differ between these two evaluations (A:{" "}
          <span className="font-mono">
            {ideaA.versions.rubrics} / {ideaA.versions.profile_weights}
          </span>
          , B:{" "}
          <span className="font-mono">
            {ideaB.versions.rubrics} / {ideaB.versions.profile_weights}
          </span>
          ).
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <section className="space-y-4 rounded-panel border border-line bg-surface p-5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className="eyebrow block">Idea A · v{ideaA.version}</span>
              <h2 className="mt-0.5 font-serif text-20 font-medium text-ink">
                {ideaA.idea_title ?? ideaA.idea_id}
              </h2>
            </div>
            <VerdictBadge verdict={ideaA.verdict} stability={ideaA.stability} />
          </div>
          <VerdictRuler
            score={ideaA.score}
            verdict={ideaA.verdict}
            thresholds={ideaA.thresholds}
            stability={ideaA.stability}
            sensitivity={ideaA.sensitivity}
            confidence={ideaA.confidence}
            size="lg"
          />
        </section>

        <section className="space-y-4 rounded-panel border border-line bg-surface p-5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className="eyebrow block">Idea B · v{ideaB.version}</span>
              <h2 className="mt-0.5 font-serif text-20 font-medium text-ink">
                {ideaB.idea_title ?? ideaB.idea_id}
              </h2>
            </div>
            <VerdictBadge verdict={ideaB.verdict} stability={ideaB.stability} />
          </div>
          <VerdictRuler
            score={ideaB.score}
            verdict={ideaB.verdict}
            thresholds={ideaB.thresholds}
            stability={ideaB.stability}
            sensitivity={ideaB.sensitivity}
            confidence={ideaB.confidence}
            size="lg"
          />
        </section>
      </div>

      <section aria-label="Aligned dimension comparison" className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="eyebrow">Six aligned dimensions (0–5)</h2>
          <span className="font-mono text-12 text-ink-muted">
            Delta shows B minus A
          </span>
        </div>

        <div className="overflow-x-auto rounded-panel border border-line bg-surface">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-line text-12 text-ink-muted">
                <th className="px-4 py-3 font-medium">Dimension</th>
                <th className="px-4 py-3 font-medium text-right">A score (wt)</th>
                <th className="px-4 py-3 font-medium">Dumbbell (0–5)</th>
                <th className="px-4 py-3 font-medium text-right">B score (wt)</th>
                <th className="px-4 py-3 font-medium text-right">Delta</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {ORDERED_DIMENSIONS.map((dim) => {
                const sA = scoresA.get(dim);
                const sB = scoresB.get(dim);
                const wA = ideaA.weights[dim] ?? 0;
                const wB = ideaB.weights[dim] ?? 0;
                const delta =
                  sA !== undefined && sB !== undefined ? sB - sA : undefined;

                return (
                  <tr key={dim}>
                    <td className="px-4 py-3 text-14 font-medium text-ink">
                      {DIMENSION_LABELS[dim]}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-13 tabular-nums text-ink">
                      {sA !== undefined ? sA.toFixed(1) : "—"}{" "}
                      <span className="text-ink-muted">
                        ({Math.round(wA * 100)}%)
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {sA !== undefined && sB !== undefined ? (
                        <DumbbellChart
                          label={DIMENSION_LABELS[dim]}
                          scoreA={sA}
                          scoreB={sB}
                        />
                      ) : (
                        <span className="font-mono text-12 text-ink-muted">
                          Score omitted
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-13 tabular-nums text-ink">
                      {sB !== undefined ? sB.toFixed(1) : "—"}{" "}
                      <span className="text-ink-muted">
                        ({Math.round(wB * 100)}%)
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-13 tabular-nums">
                      {delta !== undefined ? (
                        <span
                          className={
                            delta > 0
                              ? "text-go"
                              : delta < 0
                                ? "text-nogo"
                                : "text-ink-muted"
                          }
                        >
                          {delta > 0 ? "+" : ""}
                          {delta.toFixed(1)}
                        </span>
                      ) : (
                        <span className="text-ink-muted">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
