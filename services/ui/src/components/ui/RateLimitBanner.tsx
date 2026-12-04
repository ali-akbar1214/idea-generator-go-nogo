import { useEffect, useState } from "react";
import { AlertCircle } from "lucide-react";

interface RateLimitBannerProps {
  retryAfterSeconds: number;
  message?: string;
  onCountdownDone?: () => void;
}

export function RateLimitBanner({
  retryAfterSeconds,
  message,
  onCountdownDone,
}: RateLimitBannerProps) {
  const [remaining, setRemaining] = useState(retryAfterSeconds);

  useEffect(() => {
    setRemaining(retryAfterSeconds);
  }, [retryAfterSeconds]);

  useEffect(() => {
    if (remaining <= 0) {
      onCountdownDone?.();
      return;
    }
    const timer = setTimeout(() => {
      setRemaining((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearTimeout(timer);
  }, [remaining, onCountdownDone]);

  return (
    <div
      role="alert"
      className="flex items-start gap-2.5 rounded-panel border border-pivot bg-surface px-4 py-3"
    >
      <AlertCircle
        size={16}
        strokeWidth={1.5}
        className="mt-0.5 shrink-0 text-pivot"
        aria-hidden="true"
      />
      <div className="text-13 text-ink">
        <p className="font-medium">Rate limit reached (429)</p>
        <p className="mt-0.5 text-ink-muted">
          {message ?? "Too many requests sent to the gateway."}{" "}
          {remaining > 0 ? (
            <span className="font-mono tabular-nums text-ink">
              Retry available in {remaining}s.
            </span>
          ) : (
            <span>You can retry now.</span>
          )}
        </p>
      </div>
    </div>
  );
}
