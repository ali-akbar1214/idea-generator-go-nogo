import { ExternalLink, X } from "lucide-react";
import type { Evidence } from "../../api/types";
import { formatDateShort } from "../../lib/format";
import { safeExternalUrl } from "../../lib/sanitize";
import { Drawer } from "../ui/Drawer";

function EvidenceDetailBody({ item }: { item: Evidence }) {
  const safeHref = safeExternalUrl(item.url);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2 font-mono text-12 text-ink-muted">
        <span>{item.evidence_id}</span>
        <span>{item.card_id}</span>
      </div>

      <blockquote className="measure border-l-2 border-line pl-3 text-16 leading-relaxed text-ink">
        {item.quote}
      </blockquote>

      <dl className="space-y-2 border-t border-line pt-3 text-13">
        <div className="flex justify-between gap-2">
          <dt className="text-ink-muted">Source</dt>
          <dd className="font-medium text-ink">{item.source}</dd>
        </div>
        <div className="flex justify-between gap-2">
          <dt className="text-ink-muted">Retrieved</dt>
          <dd className="font-mono tabular-nums text-ink">
            {formatDateShort(item.retrieved_at)}
          </dd>
        </div>
      </dl>

      <div className="border-t border-line pt-3">
        {safeHref ? (
          <a
            href={safeHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-13 text-accent underline"
          >
            <span>Open source citation</span>
            <ExternalLink size={14} strokeWidth={1.5} aria-hidden="true" />
          </a>
        ) : (
          <span className="font-mono text-12 text-ink-muted">
            External link unavailable (unsupported URL scheme)
          </span>
        )}
      </div>
    </div>
  );
}

interface EvidenceDrawerProps {
  selected: Evidence | null;
  onClose: () => void;
}

export function EvidenceDrawer({ selected, onClose }: EvidenceDrawerProps) {
  if (!selected) return null;

  return (
    <>
      {/* Desktop docked right-side drawer keeping the verdict card in view */}
      <aside
        aria-label="Evidence inspector"
        className="hidden lg:sticky lg:top-6 lg:block lg:self-start lg:rounded-panel lg:border lg:border-line lg:bg-surface lg:p-5"
      >
        <div className="mb-4 flex items-start justify-between gap-3 border-b border-line pb-3">
          <div>
            <span className="eyebrow block">Evidence detail</span>
            <h3 className="mt-0.5 font-serif text-20 font-medium text-ink">
              {selected.source}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close evidence panel"
            className="rounded-control p-1 text-ink-muted transition-dossier hover:text-ink"
          >
            <X size={16} strokeWidth={1.5} aria-hidden="true" />
          </button>
        </div>
        <EvidenceDetailBody item={selected} />
      </aside>

      {/* Mobile overlay drawer */}
      <div className="lg:hidden">
        <Drawer
          open={Boolean(selected)}
          onOpenChange={(open) => {
            if (!open) onClose();
          }}
          title={selected.source}
          subtitle={`Evidence ${selected.evidence_id}`}
        >
          <EvidenceDetailBody item={selected} />
        </Drawer>
      </div>
    </>
  );
}

export function EvidenceList({
  evidence,
  onInspect,
}: {
  evidence: Evidence[];
  onInspect?: (item: Evidence) => void;
}) {
  if (evidence.length === 0) {
    return (
      <p className="text-13 text-ink-muted">
        No retrieved evidence records attached.
      </p>
    );
  }

  return (
    <ul className="divide-y divide-line rounded-panel border border-line bg-surface">
      {evidence.map((item) => {
        const safeHref = safeExternalUrl(item.url);
        return (
          <li key={item.evidence_id} className="space-y-2 px-4 py-3.5">
            <p className="measure text-14 text-ink">{item.quote}</p>
            <div className="flex flex-wrap items-center justify-between gap-3 text-12 text-ink-muted">
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-medium text-ink">{item.source}</span>
                <span className="font-mono tabular-nums">
                  {formatDateShort(item.retrieved_at)}
                </span>
                <span className="font-mono">{item.evidence_id}</span>
              </div>
              <div className="flex items-center gap-3">
                {safeHref ? (
                  <a
                    href={safeHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-accent underline"
                  >
                    <span>Source</span>
                    <ExternalLink
                      size={12}
                      strokeWidth={1.5}
                      aria-hidden="true"
                    />
                  </a>
                ) : (
                  <span className="font-mono text-ink-muted">
                    Link withheld
                  </span>
                )}
                {onInspect && (
                  <button
                    type="button"
                    onClick={() => onInspect(item)}
                    className="text-accent underline"
                  >
                    Inspect
                  </button>
                )}
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
