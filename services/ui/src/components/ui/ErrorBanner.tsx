import { AlertCircle } from "lucide-react";
import { Button } from "./Button";

interface ErrorBannerProps {
  title?: string;
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
}

export function ErrorBanner({
  title = "Request failed",
  message,
  onRetry,
  retryLabel = "Retry",
}: ErrorBannerProps) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-start justify-between gap-4 rounded-panel border border-nogo bg-surface px-4 py-3"
    >
      <div className="flex items-start gap-2.5">
        <AlertCircle
          size={16}
          strokeWidth={1.5}
          className="mt-0.5 shrink-0 text-nogo"
          aria-hidden="true"
        />
        <div>
          <p className="text-13 font-medium text-ink">{title}</p>
          <p className="measure mt-0.5 text-13 text-ink-muted">{message}</p>
        </div>
      </div>
      {onRetry && (
        <Button variant="secondary" size="sm" onClick={onRetry}>
          {retryLabel}
        </Button>
      )}
    </div>
  );
}
