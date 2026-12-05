import {
  formatCurrencyUsd,
  formatElapsedSeconds,
} from "../../lib/format";

interface SpendMeterProps {
  costUsd: number;
  budgetUsd: number;
  tokensIn: number;
  tokensOut: number;
  elapsedSeconds: number;
}

export function SpendMeter({
  costUsd,
  budgetUsd,
  tokensIn,
  tokensOut,
  elapsedSeconds,
}: SpendMeterProps) {
  const ratio = budgetUsd > 0 ? Math.min(100, (costUsd / budgetUsd) * 100) : 0;

  return (
    <div
      className="rounded-panel border border-line bg-surface px-4 py-3"
      aria-label="Run spend and timing meter"
    >
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div>
          <span className="eyebrow block">Cost / Budget</span>
          <span className="font-mono text-14 tabular-nums text-ink">
            {formatCurrencyUsd(costUsd)} / {formatCurrencyUsd(budgetUsd)}
          </span>
        </div>
        <div>
          <span className="eyebrow block">Tokens</span>
          <span className="font-mono text-14 tabular-nums text-ink">
            {tokensIn.toLocaleString()} in · {tokensOut.toLocaleString()} out
          </span>
        </div>
        <div>
          <span className="eyebrow block">Elapsed</span>
          <span className="font-mono text-14 tabular-nums text-ink">
            {formatElapsedSeconds(elapsedSeconds)}
          </span>
        </div>
        <div className="flex flex-col justify-center">
          <div className="flex items-center justify-between font-mono text-12 tabular-nums text-ink-muted">
            <span>Budget used</span>
            <span>{ratio.toFixed(1)}%</span>
          </div>
          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-control bg-line">
            <div
              className="h-full bg-accent transition-dossier"
              style={{ width: `${ratio}%` }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
