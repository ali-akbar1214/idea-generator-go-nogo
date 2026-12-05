import { ChevronDown, ChevronRight } from "lucide-react";
import { useState } from "react";
import type { DefeatedIdea } from "../../api/types";
import { safeExternalUrl } from "../../lib/sanitize";

interface DefeatedDebateSectionProps {
  ideas: DefeatedIdea[];
}

export function DefeatedDebateSection({ ideas }: DefeatedDebateSectionProps) {
  const [open, setOpen] = useState(false);

  if (ideas.length === 0) {
    return null;
  }

  return (
    <section
      aria-label="Defeated in debate"
      className="rounded-panel border border-line bg-surface"
    >
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className="flex w-full items-center justify-between px-4 py-3 text-left transition-dossier hover:bg-bg/50"
      >
        <div className="flex items-center gap-2">
          {open ? (
            <ChevronDown
              size={16}
              strokeWidth={1.5}
              className="text-ink-muted"
              aria-hidden="true"
            />
          ) : (
            <ChevronRight
              size={16}
              strokeWidth={1.5}
              className="text-ink-muted"
              aria-hidden="true"
            />
          )}
          <span className="text-14 font-medium text-ink">
            Defeated in debate ({ideas.length})
          </span>
        </div>
        <span className="text-12 text-ink-muted">
          Filtered by Skeptic during ideation rounds
        </span>
      </button>

      {open && (
        <ul className="divide-y divide-line border-t border-line">
          {ideas.map((item) => {
            const evItems = Object.values(item.evidence ?? {});
            return (
              <li key={item.idea_id} className="space-y-2 px-4 py-3.5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="font-serif text-16 font-medium text-ink">
                    {item.title}
                  </h3>
                  {item.round !== undefined && (
                    <span className="font-mono text-12 text-ink-muted">
                      Round {item.round}
                    </span>
                  )}
                </div>
                <p className="measure text-13 text-ink-muted">
                  {item.objection}
                </p>
                {evItems.length > 0 && (
                  <ul className="space-y-1 pt-1">
                    {evItems.map((ev) => {
                      const href = safeExternalUrl(ev.url);
                      return (
                        <li
                          key={ev.evidence_id}
                          className="text-12 text-ink-muted"
                        >
                          <span>&ldquo;{ev.quote}&rdquo;</span>{" "}
                          {href ? (
                            <a
                              href={href}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-accent underline"
                            >
                              ({ev.source})
                            </a>
                          ) : (
                            <span>({ev.source})</span>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
