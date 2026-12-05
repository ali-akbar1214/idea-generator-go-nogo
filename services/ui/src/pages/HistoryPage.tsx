import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { listIdeas } from "../api/endpoints";
import { Button } from "../components/ui/Button";
import { EmptyState } from "../components/ui/EmptyState";
import { ErrorBanner } from "../components/ui/ErrorBanner";
import { Input } from "../components/ui/Input";
import { Select } from "../components/ui/Select";
import { DossierSkeleton } from "../components/ui/Skeleton";
import { VerdictBadge } from "../components/verdict/VerdictBadge";
import { VerdictRuler } from "../components/verdict/VerdictRuler";
import { formatDateShort } from "../lib/format";

export function HistoryPage() {
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [originFilter, setOriginFilter] = useState<"ALL" | "own" | "generated">(
    "ALL",
  );
  const [verdictFilter, setVerdictFilter] = useState("ALL");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const ideasQuery = useQuery({
    queryKey: ["ideas"],
    queryFn: listIdeas,
  });

  const filteredIdeas = useMemo(() => {
    const items = ideasQuery.data ?? [];
    const q = search.trim().toLowerCase();

    return items.filter((item) => {
      if (originFilter !== "ALL" && item.origin !== originFilter) return false;
      if (verdictFilter !== "ALL" && item.latest_verdict !== verdictFilter)
        return false;
      if (
        q &&
        !item.title.toLowerCase().includes(q) &&
        !item.idea_id.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [ideasQuery.data, search, originFilter, verdictFilter]);

  const toggleSelected = (ideaId: string) => {
    setSelectedIds((prev) => {
      if (prev.includes(ideaId)) {
        return prev.filter((id) => id !== ideaId);
      }
      if (prev.length >= 2) {
        return [prev[1]!, ideaId];
      }
      return [...prev, ideaId];
    });
  };

  if (ideasQuery.isLoading) {
    return <DossierSkeleton />;
  }

  if (ideasQuery.isError) {
    return (
      <ErrorBanner
        title="Could not load idea history"
        message={
          ideasQuery.error instanceof Error
            ? ideasQuery.error.message
            : "History endpoint unavailable."
        }
        onRetry={() => void ideasQuery.refetch()}
      />
    );
  }

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-5">
        <div>
          <span className="eyebrow">Archive · History</span>
          <h1 className="mt-1 font-serif text-36 font-medium text-ink">
            Evaluated ideas
          </h1>
          <p className="measure mt-2 text-14 text-ink-muted">
            All ideas discovered or submitted for validation. Select any two
            ideas to compare side-by-side.
          </p>
        </div>

        <Button
          variant="primary"
          disabled={selectedIds.length !== 2}
          onClick={() => {
            if (selectedIds.length === 2) {
              navigate(
                `/compare?a=${encodeURIComponent(selectedIds[0]!)}&b=${encodeURIComponent(selectedIds[1]!)}`,
              );
            }
          }}
        >
          Compare selected ({selectedIds.length}/2)
        </Button>
      </header>

      <div className="grid grid-cols-1 gap-4 rounded-panel border border-line bg-surface p-4 sm:grid-cols-12">
        <div className="sm:col-span-6">
          <Input
            label="Search ideas"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by title or idea ID"
          />
        </div>
        <div className="sm:col-span-3">
          <Select
            label="Origin"
            value={originFilter}
            onChange={(e) =>
              setOriginFilter(e.target.value as "ALL" | "own" | "generated")
            }
          >
            <option value="ALL">All origins</option>
            <option value="own">Own submission</option>
            <option value="generated">Generated (Discover)</option>
          </Select>
        </div>
        <div className="sm:col-span-3">
          <Select
            label="Verdict"
            value={verdictFilter}
            onChange={(e) => setVerdictFilter(e.target.value)}
          >
            <option value="ALL">All verdicts</option>
            <option value="GO">GO</option>
            <option value="PIVOT">PIVOT</option>
            <option value="NO-GO">NO-GO</option>
            <option value="INSUFFICIENT_EVIDENCE">
              INSUFFICIENT EVIDENCE
            </option>
          </Select>
        </div>
      </div>

      {filteredIdeas.length === 0 ? (
        <EmptyState
          message="No evaluated ideas match your search or filters."
          action={
            <Button
              variant="secondary"
              onClick={() => {
                setSearch("");
                setOriginFilter("ALL");
                setVerdictFilter("ALL");
              }}
            >
              Reset filters
            </Button>
          }
        />
      ) : (
        <div className="overflow-x-auto rounded-panel border border-line bg-surface">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-line text-12 text-ink-muted">
                <th className="px-3 py-3 font-medium">
                  <span className="sr-only">Select for compare</span>
                </th>
                <th className="px-4 py-3 font-medium">Idea</th>
                <th className="px-4 py-3 font-medium">Origin</th>
                <th className="px-4 py-3 font-medium">Latest verdict</th>
                <th className="px-4 py-3 font-medium">Ruler</th>
                <th className="px-4 py-3 font-medium text-right">Versions</th>
                <th className="px-4 py-3 font-medium text-right">Updated</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {filteredIdeas.map((item) => {
                const checked = selectedIds.includes(item.idea_id);
                return (
                  <tr
                    key={item.idea_id}
                    className={`transition-dossier hover:bg-bg/70 ${
                      checked ? "bg-bg/60" : ""
                    }`}
                  >
                    <td className="px-3 py-3.5 align-middle">
                      <input
                        type="checkbox"
                        checked={checked}
                        aria-label={`Select ${item.title} for comparison`}
                        onChange={() => toggleSelected(item.idea_id)}
                      />
                    </td>
                    <td className="px-4 py-3.5 align-middle">
                      <Link
                        to={`/ideas/${encodeURIComponent(item.idea_id)}`}
                        className="font-serif text-16 font-medium text-ink hover:text-accent"
                      >
                        {item.title}
                      </Link>
                      <div className="font-mono text-12 text-ink-muted">
                        {item.idea_id}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 align-middle font-mono text-12 text-ink-muted">
                      {item.origin === "generated" ? "Generated" : "Own"}
                    </td>
                    <td className="px-4 py-3.5 align-middle whitespace-nowrap">
                      <VerdictBadge
                        verdict={item.latest_verdict}
                        stability={item.stability}
                      />
                    </td>
                    <td className="px-4 py-3.5 align-middle">
                      {item.score !== undefined && item.thresholds ? (
                        <div className="flex items-center gap-2">
                          <VerdictRuler
                            score={item.score}
                            verdict={item.latest_verdict}
                            thresholds={item.thresholds}
                            size="sm"
                          />
                          <span className="font-mono text-12 tabular-nums text-ink">
                            {item.score.toFixed(1)}
                          </span>
                        </div>
                      ) : (
                        <span className="font-mono text-12 text-ink-muted">
                          —
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 align-middle text-right font-mono text-13 tabular-nums text-ink">
                      v{item.latest_version} ({item.versions_count})
                    </td>
                    <td className="px-4 py-3.5 align-middle text-right font-mono text-12 tabular-nums text-ink-muted whitespace-nowrap">
                      {formatDateShort(item.updated_at)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
