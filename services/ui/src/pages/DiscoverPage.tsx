import { useMutation, useQuery } from "@tanstack/react-query";
import { useMemo, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { getRun, startDiscover } from "../api/endpoints";
import { RateLimitError } from "../api/errors";
import type { RunState } from "../api/types";
import { DefeatedDebateSection } from "../components/discover/DefeatedDebateSection";
import { Button } from "../components/ui/Button";
import { EmptyState } from "../components/ui/EmptyState";
import { ErrorBanner } from "../components/ui/ErrorBanner";
import { Input } from "../components/ui/Input";
import { RateLimitBanner } from "../components/ui/RateLimitBanner";
import { Select } from "../components/ui/Select";
import { DossierSkeleton } from "../components/ui/Skeleton";
import { VerdictBadge } from "../components/verdict/VerdictBadge";
import { VerdictRuler } from "../components/verdict/VerdictRuler";
import { useAuth } from "../context/AuthContext";
import { formatPercent } from "../lib/format";

export function DiscoverPage() {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();

  const runIdParam = searchParams.get("run") ?? "run_discover_01";
  const verdictFilter = searchParams.get("verdict") ?? "ALL";
  const sortBy = searchParams.get("sort") ?? "rank";
  const [nicheWish, setNicheWish] = useState(searchParams.get("niche") ?? "");
  const [serverError, setServerError] = useState<string | null>(null);
  const [rateLimitSeconds, setRateLimitSeconds] = useState<number | null>(null);

  const navRun =
    (location.state as { run?: RunState } | null)?.run ?? undefined;

  const runQuery = useQuery({
    queryKey: ["run", runIdParam],
    queryFn: () => getRun(runIdParam),
    enabled: Boolean(runIdParam),
    initialData: navRun,
    retry: false,
  });

  const discoverMutation = useMutation({
    mutationFn: async () => {
      if (!profile) {
        throw new Error("Load your profile before running discovery.");
      }
      return startDiscover({
        niche_wish: nicheWish.trim() || null,
        profile,
      });
    },
    onSuccess: (run) => {
      setServerError(null);
      setRateLimitSeconds(null);
      navigate(`/runs/${encodeURIComponent(run.run_id)}`, {
        state: { initialRun: run },
      });
    },
    onError: (err) => {
      if (err instanceof RateLimitError) {
        setRateLimitSeconds(err.retryAfterSeconds);
        return;
      }
      setServerError(
        err instanceof Error ? err.message : "Failed to start discovery run.",
      );
    },
  });

  const updateQueryParam = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams);
    if (!value || value === "ALL" || (key === "sort" && value === "rank")) {
      next.delete(key);
    } else {
      next.set(key, value);
    }
    setSearchParams(next, { replace: true });
  };

  const rankedRows = useMemo(() => {
    const verdicts = runQuery.data?.verdicts ?? [];
    const indexed = verdicts.map((v, idx) => ({ verdict: v, rank: idx + 1 }));
    const filtered =
      verdictFilter === "ALL"
        ? indexed
        : indexed.filter((item) => item.verdict.verdict === verdictFilter);

    return [...filtered].sort((a, b) => {
      if (sortBy === "score") {
        return (b.verdict.score ?? -1) - (a.verdict.score ?? -1);
      }
      if (sortBy === "confidence") {
        return (b.verdict.confidence ?? -1) - (a.verdict.confidence ?? -1);
      }
      return a.rank - b.rank;
    });
  }, [runQuery.data?.verdicts, verdictFilter, sortBy]);

  const totalHours = profile
    ? Math.round(profile.hours_per_week * profile.weeks_available)
    : 0;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    discoverMutation.mutate();
  };

  return (
    <div className="space-y-8">
      <header className="border-b border-line pb-5">
        <span className="eyebrow">Workflow · Discover</span>
        <h1 className="mt-1 font-serif text-36 font-medium text-ink">
          Discover ranked ideas
        </h1>
        <p className="measure mt-2 text-14 text-ink-muted">
          Generate and stress-test project candidates tailored to your profile
          constraints and optional niche focus.
        </p>
      </header>

      <form
        onSubmit={handleSubmit}
        className="space-y-4 rounded-panel border border-line bg-surface p-5"
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-12 sm:items-end">
          <div className="sm:col-span-9">
            <Input
              label="Optional niche focus"
              value={nicheWish}
              onChange={(e) => setNicheWish(e.target.value)}
              placeholder="Search all niches (or enter e.g. developer tools, lab workflows)"
            />
          </div>
          <div className="sm:col-span-3">
            <Button
              type="submit"
              variant="primary"
              className="w-full"
              loading={discoverMutation.isPending}
              loadingLabel="Starting..."
            >
              Run discovery
            </Button>
          </div>
        </div>

        {profile && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-12 text-ink-muted">
            <div className="flex flex-wrap items-center gap-3">
              <span>
                Goal: <strong className="text-ink">{profile.goal}</strong>
              </span>
              <span className="font-mono tabular-nums">
                {totalHours} hrs/person · Team {profile.team_size}
              </span>
              <span>Skills: {profile.skills.slice(0, 4).join(", ")}</span>
            </div>
            <Link to="/profile" className="text-accent underline">
              Edit profile
            </Link>
          </div>
        )}
      </form>

      {rateLimitSeconds !== null && (
        <RateLimitBanner
          retryAfterSeconds={rateLimitSeconds}
          onCountdownDone={() => setRateLimitSeconds(null)}
        />
      )}

      {serverError && (
        <ErrorBanner title="Discovery failed" message={serverError} />
      )}

      {runQuery.isLoading ? (
        <DossierSkeleton />
      ) : runQuery.isError ? (
        <ErrorBanner
          title="Could not load discovery results"
          message={
            runQuery.error instanceof Error
              ? runQuery.error.message
              : "Discovery run unavailable."
          }
          onRetry={() => void runQuery.refetch()}
        />
      ) : (
        <section aria-label="Discovery results" className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <span className="eyebrow block">Ranked candidates</span>
              <p className="mt-0.5 text-13 text-ink-muted">
                {rankedRows.length} idea{rankedRows.length === 1 ? "" : "s"}{" "}
                shown
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <Select
                label="Filter verdict"
                value={verdictFilter}
                onChange={(e) => updateQueryParam("verdict", e.target.value)}
              >
                <option value="ALL">All verdicts</option>
                <option value="GO">GO</option>
                <option value="PIVOT">PIVOT</option>
                <option value="NO-GO">NO-GO</option>
                <option value="INSUFFICIENT_EVIDENCE">
                  INSUFFICIENT EVIDENCE
                </option>
              </Select>
              <Select
                label="Sort by"
                value={sortBy}
                onChange={(e) => updateQueryParam("sort", e.target.value)}
              >
                <option value="rank">Rank</option>
                <option value="score">Score</option>
                <option value="confidence">Confidence</option>
              </Select>
            </div>
          </div>

          {rankedRows.length === 0 ? (
            <EmptyState
              message="No discovered ideas match the current verdict filter."
              action={
                <Button
                  variant="secondary"
                  onClick={() => updateQueryParam("verdict", "ALL")}
                >
                  Clear verdict filter
                </Button>
              }
            />
          ) : (
            <div className="overflow-x-auto rounded-panel border border-line bg-surface">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-line text-12 text-ink-muted">
                    <th className="px-4 py-3 font-medium">Rank</th>
                    <th className="px-4 py-3 font-medium">Idea</th>
                    <th className="px-4 py-3 font-medium">Verdict</th>
                    <th className="px-4 py-3 font-medium">Ruler</th>
                    <th className="px-4 py-3 font-medium text-right">
                      Confidence
                    </th>
                    <th className="px-4 py-3 font-medium">Stability</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {rankedRows.map(({ verdict, rank }) => (
                    <tr
                      key={verdict.idea_id}
                      onClick={() =>
                        navigate(
                          `/ideas/${encodeURIComponent(verdict.idea_id)}`,
                        )
                      }
                      className="cursor-pointer transition-dossier hover:bg-bg/70"
                    >
                      <td className="px-4 py-3.5 align-top font-mono text-13 tabular-nums text-ink-muted">
                        #{rank}
                      </td>
                      <td className="px-4 py-3.5 align-top">
                        <Link
                          to={`/ideas/${encodeURIComponent(verdict.idea_id)}`}
                          onClick={(e) => e.stopPropagation()}
                          className="font-serif text-16 font-medium text-ink hover:text-accent"
                        >
                          {verdict.idea_title ?? verdict.idea_id}
                        </Link>
                        {verdict.reason && (
                          <p className="measure mt-0.5 line-clamp-1 text-13 text-ink-muted">
                            {verdict.reason}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3.5 align-top whitespace-nowrap">
                        <VerdictBadge verdict={verdict.verdict} />
                      </td>
                      <td className="px-4 py-3.5 align-top">
                        {verdict.score !== undefined ? (
                          <div className="flex items-center gap-2">
                            <VerdictRuler
                              score={verdict.score}
                              verdict={verdict.verdict}
                              thresholds={verdict.thresholds}
                              stability={verdict.stability}
                              sensitivity={verdict.sensitivity}
                              size="sm"
                            />
                            <span className="font-mono text-12 tabular-nums text-ink">
                              {verdict.score.toFixed(1)}
                            </span>
                          </div>
                        ) : (
                          <span className="font-mono text-12 text-ink-muted">
                            —
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 align-top text-right font-mono text-13 tabular-nums text-ink">
                        {verdict.confidence !== undefined
                          ? formatPercent(verdict.confidence)
                          : "—"}
                      </td>
                      <td className="px-4 py-3.5 align-top font-mono text-12 text-ink-muted">
                        {verdict.stability ?? "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <DefeatedDebateSection
            ideas={runQuery.data?.defeated_ideas ?? []}
          />
        </section>
      )}
    </div>
  );
}
