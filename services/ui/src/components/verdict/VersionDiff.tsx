import type { Verdict } from "../../api/types";
import { DIMENSION_LABELS } from "../../lib/format";
import { VerdictBadge } from "./VerdictBadge";
import { VerdictRuler } from "./VerdictRuler";

interface VersionDiffProps {
  previous: Verdict;
  current: Verdict;
}

export function VersionDiff({ previous, current }: VersionDiffProps) {
  const prevScores = new Map(
    (previous.scores ?? []).map((s) => [s.dimension, s.score]),
  );
  const changedDimensions = (current.scores ?? [])
    .map((curr) => {
      const oldScore = prevScores.get(curr.dimension);
      if (oldScore === undefined || oldScore === curr.score) return null;
      return {
        dimension: curr.dimension,
        oldScore,
        newScore: curr.score,
        delta: curr.score - oldScore,
      };
    })
    .filter((row): row is NonNullable<typeof row> => row !== null);

  return (
    <section
      aria-label="Version comparison diff"
      data-testid="version-diff"
      className="space-y-4 rounded-panel border border-line bg-surface p-5"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line pb-3">
        <div>
          <span className="eyebrow block">
            Version diff · v{previous.version} to v{current.version}
          </span>
          <h2 className="mt-0.5 font-serif text-20 font-medium text-ink">
            What changed in version {current.version}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-13">
          <VerdictBadge
            verdict={previous.verdict}
            stability={previous.stability}
          />
          <span className="font-mono text-12 text-ink-muted">-&gt;</span>
          <VerdictBadge
            verdict={current.verdict}
            stability={current.stability}
          />
        </div>
      </div>

      {current.score !== undefined && previous.score !== undefined && (
        <VerdictRuler
          score={current.score}
          previousScore={previous.score}
          verdict={current.verdict}
          thresholds={current.thresholds}
          stability={current.stability}
          sensitivity={current.sensitivity}
          size="lg"
        />
      )}

      {changedDimensions.length > 0 ? (
        <div className="space-y-2 border-t border-line pt-3">
          <span className="eyebrow block">Changed dimensions</span>
          <ul className="space-y-1.5">
            {changedDimensions.map((item) => (
              <li
                key={item.dimension}
                className="flex items-center justify-between font-mono text-13 tabular-nums"
              >
                <span className="font-sans text-ink">
                  {DIMENSION_LABELS[item.dimension]}
                </span>
                <span>
                  <span className="text-ink-muted">
                    {item.oldScore.toFixed(1)}
                  </span>
                  <span className="mx-2 text-ink-muted">-&gt;</span>
                  <span className="font-medium text-ink">
                    {item.newScore.toFixed(1)}
                  </span>
                  <span
                    className={`ml-2 ${
                      item.delta >= 0 ? "text-go" : "text-nogo"
                    }`}
                  >
                    ({item.delta >= 0 ? "+" : ""}
                    {item.delta.toFixed(1)})
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="text-13 text-ink-muted">
          No dimension scores changed between v{previous.version} and v
          {current.version}.
        </p>
      )}
    </section>
  );
}
