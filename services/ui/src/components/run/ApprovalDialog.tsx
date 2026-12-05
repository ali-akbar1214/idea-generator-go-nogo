import * as RadixDialog from "@radix-ui/react-dialog";
import type { ApprovalPayload } from "../../api/types";
import { formatCurrencyUsd } from "../../lib/format";
import { Button } from "../ui/Button";

interface ApprovalDialogProps {
  open: boolean;
  approval: ApprovalPayload;
  onDecision: (approved: boolean) => void;
  isSubmitting?: boolean;
  error?: string | null;
}

export function ApprovalDialog({
  open,
  approval,
  onDecision,
  isSubmitting = false,
  error = null,
}: ApprovalDialogProps) {
  return (
    <RadixDialog.Root open={open}>
      <RadixDialog.Portal>
        <RadixDialog.Overlay className="fixed inset-0 z-40 bg-ink/35" />
        <RadixDialog.Content
          onEscapeKeyDown={(e) => e.preventDefault()}
          onInteractOutside={(e) => e.preventDefault()}
          className="fixed left-1/2 top-1/2 z-50 w-[calc(100vw-2rem)] max-w-[500px] -translate-x-1/2 -translate-y-1/2 rounded-panel border border-line bg-surface p-6 text-ink shadow-overlay focus:outline-none"
        >
          <span className="eyebrow block">Budget approval required</span>
          <RadixDialog.Title className="mt-1 font-serif text-20 font-medium text-ink">
            Run paused before deeper search
          </RadixDialog.Title>
          <RadixDialog.Description className="measure mt-2 text-14 text-ink-muted">
            {approval.action}
          </RadixDialog.Description>

          <dl className="mt-4 grid grid-cols-3 gap-3 rounded-control border border-line bg-bg p-3">
            <div>
              <dt className="eyebrow">Estimated cost</dt>
              <dd className="mt-0.5 font-mono text-14 tabular-nums text-ink">
                {formatCurrencyUsd(approval.estimated_cost_usd)}
              </dd>
            </div>
            <div>
              <dt className="eyebrow">Spent so far</dt>
              <dd className="mt-0.5 font-mono text-14 tabular-nums text-ink">
                {formatCurrencyUsd(approval.spent_usd)}
              </dd>
            </div>
            <div>
              <dt className="eyebrow">Budget limit</dt>
              <dd className="mt-0.5 font-mono text-14 tabular-nums text-ink">
                {formatCurrencyUsd(approval.budget_usd)}
              </dd>
            </div>
          </dl>

          {error && (
            <p role="alert" className="mt-3 text-12 text-nogo">
              {error}
            </p>
          )}

          <div className="mt-5 flex flex-wrap items-center justify-end gap-3 border-t border-line pt-4">
            <Button
              type="button"
              variant="secondary"
              disabled={isSubmitting}
              onClick={() => onDecision(false)}
            >
              Decline
            </Button>
            <Button
              type="button"
              variant="secondary"
              disabled={isSubmitting}
              onClick={() => onDecision(true)}
            >
              Approve deep search
            </Button>
          </div>
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
}
