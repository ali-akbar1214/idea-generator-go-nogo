import { useMutation } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { challengeIdeaClaim } from "../../api/endpoints";
import type { ChallengeResponse, Dimension, Evidence } from "../../api/types";
import { safeExternalUrl } from "../../lib/sanitize";
import { Button } from "../ui/Button";

interface ChallengeControlProps {
  ideaId: string;
  claimId: string;
  dimension: Dimension;
  claimText: string;
  version: number;
  onResult?: (response: ChallengeResponse) => void;
  onSelectEvidence?: (ev: Evidence) => void;
}

export function ChallengeControl({
  ideaId,
  claimId,
  dimension,
  claimText,
  version,
  onResult,
  onSelectEvidence,
}: ChallengeControlProps) {
  const [result, setResult] = useState<ChallengeResponse | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setResult(null);
    setErrorMsg(null);
  }, [ideaId, version]);

  const mutation = useMutation({
    mutationFn: () =>
      challengeIdeaClaim(ideaId, {
        claim_id: claimId,
        dimension,
        claim_text: claimText,
      }),
    onSuccess: (res) => {
      setErrorMsg(null);
      setResult(res);
      onResult?.(res);
    },
    onError: (err) => {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to challenge claim.",
      );
    },
  });

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          size="sm"
          variant="secondary"
          loading={mutation.isPending}
          loadingLabel="Checking claim..."
          onClick={() => mutation.mutate()}
        >
          Challenge
        </Button>

        {result && (
          <span
            className={`rounded-control border px-2 py-0.5 font-mono text-12 font-medium ${
              result.status === "upheld"
                ? "border-go text-go"
                : "border-nogo text-nogo"
            }`}
          >
            {result.status === "upheld" ? "Upheld" : "Removed"}
          </span>
        )}
      </div>

      {errorMsg && (
        <p role="alert" className="text-12 text-nogo">
          {errorMsg}
        </p>
      )}

      {result && (
        <div
          className="space-y-2 rounded-control border border-line bg-surface p-3 text-13"
          data-testid={`challenge-result-${claimId}`}
        >
          {result.status === "removed" && (
            <p className="measure line-through text-ink-muted">{claimText}</p>
          )}

          <p className="measure text-ink">{result.reason}</p>

          {(result.score_delta !== undefined ||
            result.confidence_delta !== undefined) && (
            <div className="flex flex-wrap gap-3 font-mono text-12 tabular-nums text-ink-muted">
              {result.score_delta !== undefined && (
                <span>
                  Score delta:{" "}
                  <strong className="text-ink">
                    {result.score_delta >= 0 ? "+" : ""}
                    {result.score_delta.toFixed(1)}
                  </strong>
                </span>
              )}
              {result.confidence_delta !== undefined && (
                <span>
                  Confidence delta:{" "}
                  <strong className="text-ink">
                    {result.confidence_delta >= 0 ? "+" : ""}
                    {Math.round(result.confidence_delta * 100)}%
                  </strong>
                </span>
              )}
            </div>
          )}

          {result.evidence.length > 0 && (
            <ul className="space-y-1 border-t border-line pt-2 text-12">
              {result.evidence.map((ev) => {
                const href = safeExternalUrl(ev.url);
                return (
                  <li
                    key={ev.evidence_id}
                    className="flex flex-wrap items-baseline justify-between gap-2"
                  >
                    <span className="text-ink-muted">{ev.source}</span>
                    <div className="flex items-center gap-2">
                      {href && (
                        <a
                          href={href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-accent underline"
                        >
                          Source
                        </a>
                      )}
                      {onSelectEvidence && (
                        <button
                          type="button"
                          onClick={() => onSelectEvidence(ev)}
                          className="text-accent underline"
                        >
                          Inspect ({ev.evidence_id})
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
