import { Popover } from "../ui/Popover";

export function MockBadge() {
  const isMockActive =
    typeof window !== "undefined" && window.__MSW_ACTIVE__ === true;

  if (!isMockActive) {
    return null;
  }

  return (
    <Popover
      trigger={
        <button
          type="button"
          className="inline-flex items-center gap-1.5 rounded-control border border-line bg-bg px-2 py-1 font-mono text-12 text-ink-muted transition-dossier hover:border-ink-muted hover:text-ink"
          aria-label="Mock data active. View details"
        >
          <span
            className="inline-block h-2 w-2 bg-pivot"
            aria-hidden="true"
          />
          <span>Mock data</span>
        </button>
      }
    >
      <div className="space-y-2">
        <p className="eyebrow">Fixture mode</p>
        <p className="text-12 text-ink">
          API requests are intercepted locally by MSW fixtures. Live gateway
          calls are disabled in this session.
        </p>
        <p className="font-mono text-12 text-ink-muted">
          Set VITE_ENABLE_MOCKS=false to target a live gateway.
        </p>
      </div>
    </Popover>
  );
}
