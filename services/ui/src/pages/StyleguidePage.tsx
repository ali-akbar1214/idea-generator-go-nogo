import { useState } from "react";
import { Button } from "../components/ui/Button";
import { Dialog } from "../components/ui/Dialog";
import { EmptyState } from "../components/ui/EmptyState";
import { ErrorBanner } from "../components/ui/ErrorBanner";
import { Input } from "../components/ui/Input";
import { Popover } from "../components/ui/Popover";
import { Select } from "../components/ui/Select";
import { DossierSkeleton } from "../components/ui/Skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../components/ui/Tabs";
import { Textarea } from "../components/ui/Textarea";
import { TokenInput } from "../components/ui/TokenInput";
import { Tooltip } from "../components/ui/Tooltip";
import { VerdictBadge } from "../components/verdict/VerdictBadge";
import { VerdictMark, type VerdictLabel } from "../components/verdict/VerdictMark";
import { VerdictRuler } from "../components/verdict/VerdictRuler";
import { ThemeToggle } from "../context/ThemeContext";

const TOKENS = [
  { name: "--bg", role: "Canvas paper / dark ground" },
  { name: "--surface", role: "Primary panel surface" },
  { name: "--ink", role: "Primary text" },
  { name: "--ink-muted", role: "Secondary text & captions" },
  { name: "--line", role: "Hairline rules & borders" },
  { name: "--accent", role: "Links, focus rings, primary action" },
  { name: "--go", role: "GO verdict & passed gates" },
  { name: "--pivot", role: "PIVOT verdict" },
  { name: "--nogo", role: "NO-GO verdict & failed gates" },
  { name: "--insufficient", role: "Insufficient evidence abstention" },
];

const VERDICT_STATES: {
  verdict: VerdictLabel;
  stability?: "STABLE" | "BORDERLINE";
  note: string;
}[] = [
  { verdict: "GO", stability: "STABLE", note: "Filled square + --go" },
  { verdict: "GO", stability: "BORDERLINE", note: "Close to threshold T_go" },
  { verdict: "PIVOT", stability: "STABLE", note: "Half square + --pivot" },
  { verdict: "NO-GO", stability: "STABLE", note: "Crossed square + --nogo" },
  {
    verdict: "INSUFFICIENT_EVIDENCE",
    note: "Hatched square + --insufficient",
  },
];

export function StyleguidePage() {
  const [tokens, setTokens] = useState(["TypeScript", "Python", "PostgreSQL"]);
  const [dialogOpen, setDialogOpen] = useState(false);

  return (
    <div className="space-y-12">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-6">
        <div>
          <span className="eyebrow">Design system · Decision Dossier</span>
          <h1 className="mt-1 font-serif text-36 font-medium text-ink">
            Typography, tokens, and instruments
          </h1>
          <p className="measure mt-2 text-14 text-ink-muted">
            Visual primitives for M1 decision support. Language models produce
            evidence-backed scores; deterministic code decides the verdict.
          </p>
        </div>
        <ThemeToggle />
      </header>

      <section className="space-y-4">
        <h2 className="eyebrow">01 · Colour tokens</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {TOKENS.map((t) => (
            <div
              key={t.name}
              className="rounded-panel border border-line bg-surface p-3"
            >
              <div
                className="h-8 w-full rounded-control border border-line"
                style={{ backgroundColor: `var(${t.name})` }}
              />
              <p className="mt-2 font-mono text-12 font-medium text-ink">
                {t.name}
              </p>
              <p className="mt-0.5 text-12 text-ink-muted">{t.role}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-4 border-t border-line pt-8">
        <h2 className="eyebrow">02 · Typography scale & families</h2>
        <div className="space-y-4 rounded-panel border border-line bg-surface p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line pb-3">
            <span className="font-serif text-56 leading-none text-go">
              GO
            </span>
            <span className="font-mono text-12 text-ink-muted">
              56px Newsreader · Verdict word only
            </span>
          </div>
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line pb-3">
            <span className="font-serif text-36 text-ink">
              Page title in Newsreader serif
            </span>
            <span className="font-mono text-12 text-ink-muted">
              36px · 1.15 line-height
            </span>
          </div>
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line pb-3">
            <span className="font-serif text-26 text-ink">
              Idea title in Newsreader
            </span>
            <span className="font-mono text-12 text-ink-muted">26px</span>
          </div>
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line pb-3">
            <span className="font-serif text-20 text-ink">
              Section heading or dialog title
            </span>
            <span className="font-mono text-12 text-ink-muted">20px</span>
          </div>
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line pb-3">
            <span className="measure text-16 text-ink">
              Reading body copy at 16px in IBM Plex Sans capped at a 68ch
              measure for calm long-form evidence inspection.
            </span>
            <span className="font-mono text-12 text-ink-muted">16px</span>
          </div>
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line pb-3">
            <span className="text-14 text-ink">
              Standard UI base at 14px in IBM Plex Sans
            </span>
            <span className="font-mono text-12 text-ink-muted">14px base</span>
          </div>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <span className="font-mono text-13 tabular-nums text-ink">
              run_8f31a2c0 · $0.0042 · 42 ms · 70.5 / 100
            </span>
            <span className="font-mono text-12 text-ink-muted">
              12px / 13px IBM Plex Mono tabular-nums
            </span>
          </div>
        </div>
      </section>

      <section className="space-y-4 border-t border-line pt-8">
        <h2 className="eyebrow">03 · Verdict marks & badges</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {VERDICT_STATES.map((item) => (
            <div
              key={`${item.verdict}-${item.stability ?? "none"}`}
              className="flex items-center justify-between rounded-panel border border-line bg-surface px-4 py-3"
            >
              <VerdictBadge verdict={item.verdict} stability={item.stability} />
              <div className="flex items-center gap-2 text-12 text-ink-muted">
                <span>{item.note}</span>
                <VerdictMark verdict={item.verdict} size={16} />
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-6 border-t border-line pt-8">
        <h2 className="eyebrow">04 · Signature instrument: verdict ruler</h2>

        <div className="space-y-6 rounded-panel border border-line bg-surface p-6">
          <div>
            <p className="mb-2 font-mono text-12 text-ink-muted">
              Worked example · GO · BORDERLINE · 70.5 (T_no 50, T_go 70)
            </p>
            <VerdictRuler
              score={70.5}
              verdict="GO"
              thresholds={{ T_no: 50, T_go: 70, floor: 1.5 }}
              stability="BORDERLINE"
              sensitivity={{ runs: 20, flipped: 4 }}
              confidence={0.74}
              size="lg"
            />
          </div>

          <div className="border-t border-line pt-5">
            <p className="mb-2 font-mono text-12 text-ink-muted">
              What-if version 2 · GO · STABLE · 73.5 (delta from v1 70.5)
            </p>
            <VerdictRuler
              score={73.5}
              previousScore={70.5}
              verdict="GO"
              thresholds={{ T_no: 50, T_go: 70, floor: 1.5 }}
              stability="STABLE"
              confidence={0.78}
              size="lg"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 border-t border-line pt-5 md:grid-cols-3">
            <div>
              <p className="mb-1 font-mono text-12 text-ink-muted">
                Compact GO (81.5)
              </p>
              <VerdictRuler
                score={81.5}
                verdict="GO"
                thresholds={{ T_no: 50, T_go: 70 }}
                size="sm"
              />
            </div>
            <div>
              <p className="mb-1 font-mono text-12 text-ink-muted">
                Compact PIVOT (69.9)
              </p>
              <VerdictRuler
                score={69.9}
                verdict="PIVOT"
                thresholds={{ T_no: 50, T_go: 70 }}
                stability="BORDERLINE"
                sensitivity={{ runs: 20, flipped: 3 }}
                size="sm"
              />
            </div>
            <div>
              <p className="mb-1 font-mono text-12 text-ink-muted">
                Compact NO-GO (49.9)
              </p>
              <VerdictRuler
                score={49.9}
                verdict="NO-GO"
                thresholds={{ T_no: 50, T_go: 70 }}
                size="sm"
              />
            </div>
          </div>
        </div>
      </section>

      <section className="space-y-4 border-t border-line pt-8">
        <h2 className="eyebrow">05 · Controls, overlays & states</h2>

        <Tabs defaultValue="controls">
          <TabsList>
            <TabsTrigger value="controls">Form controls</TabsTrigger>
            <TabsTrigger value="overlays">Overlays</TabsTrigger>
            <TabsTrigger value="states">System states</TabsTrigger>
          </TabsList>

          <TabsContent value="controls">
            <div className="grid grid-cols-1 gap-5 rounded-panel border border-line bg-surface p-6 md:grid-cols-2">
              <Input
                label="Niche focus"
                placeholder="e.g. developer code review workflows"
                helperText="Leave blank to scan across all indexed niches."
              />
              <Select label="Compute tier" defaultValue="laptop">
                <option value="laptop">Laptop only</option>
                <option value="free_gpu">Free GPU tier</option>
                <option value="paid">Paid cloud GPU</option>
              </Select>
              <TokenInput
                label="Skills"
                value={tokens}
                onChange={setTokens}
                helperText="Press Enter or comma to add a skill."
              />
              <Textarea
                label="Idea summary"
                rows={3}
                placeholder="Describe the user pain point, target workflow, and scope."
              />
              <div className="flex flex-wrap items-center gap-2 md:col-span-2">
                <Button variant="primary">Run validation</Button>
                <Button variant="secondary">Save draft</Button>
                <Button variant="ghost">Cancel</Button>
                <Button variant="danger">Decline step</Button>
              </div>
            </div>
          </TabsContent>

          <TabsContent value="overlays">
            <div className="flex flex-wrap items-center gap-4 rounded-panel border border-line bg-surface p-6">
              <Button variant="secondary" onClick={() => setDialogOpen(true)}>
                Open dialog
              </Button>
              <Tooltip content="Deterministic thresholds come from config/verdict_config.yaml.">
                <Button variant="ghost">Hover for tooltip</Button>
              </Tooltip>
              <Popover trigger={<Button variant="ghost">Open popover</Button>}>
                <p className="text-13 text-ink">
                  Overlays are the only elements with elevation shadow.
                </p>
              </Popover>

              <Dialog
                open={dialogOpen}
                onOpenChange={setDialogOpen}
                title="Confirm action"
                description="Overlays use a 6px panel radius and focus trap."
              >
                <p className="text-14 text-ink-muted">
                  Keyboard Escape closes this dialog cleanly.
                </p>
                <div className="mt-4 flex justify-end gap-2">
                  <Button
                    variant="secondary"
                    onClick={() => setDialogOpen(false)}
                  >
                    Close
                  </Button>
                </div>
              </Dialog>
            </div>
          </TabsContent>

          <TabsContent value="states">
            <div className="space-y-4">
              <ErrorBanner
                title="Gateway unavailable (503)"
                message="Could not reach the verdict service. Previous runs remain readable."
                onRetry={() => {}}
              />
              <EmptyState
                message="No idea evaluations recorded for this profile yet."
                action={<Button variant="primary">Validate an idea</Button>}
              />
              <div className="rounded-panel border border-line bg-surface p-6">
                <DossierSkeleton />
              </div>
            </div>
          </TabsContent>
        </Tabs>
      </section>
    </div>
  );
}
