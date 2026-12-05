import * as RadixDialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import type { ReactNode } from "react";

interface DialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children: ReactNode;
  maxWidthClass?: string;
  showCloseButton?: boolean;
}

export function Dialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  maxWidthClass = "max-w-[480px]",
  showCloseButton = true,
}: DialogProps) {
  return (
    <RadixDialog.Root open={open} onOpenChange={onOpenChange}>
      <RadixDialog.Portal>
        <RadixDialog.Overlay className="fixed inset-0 z-40 bg-ink/35" />
        <RadixDialog.Content
          className={`fixed left-1/2 top-1/2 z-50 w-[calc(100vw-2rem)] ${maxWidthClass} -translate-x-1/2 -translate-y-1/2 rounded-panel border border-line bg-surface p-6 text-ink shadow-overlay focus:outline-none`}
        >
          <div className="flex items-start justify-between gap-4 border-b border-line pb-3">
            <div>
              <RadixDialog.Title className="font-serif text-20 font-medium text-ink">
                {title}
              </RadixDialog.Title>
              {description && (
                <RadixDialog.Description className="mt-1 text-13 text-ink-muted">
                  {description}
                </RadixDialog.Description>
              )}
            </div>
            {showCloseButton && (
              <RadixDialog.Close
                aria-label="Close dialog"
                className="rounded-control p-1 text-ink-muted transition-dossier hover:text-ink"
              >
                <X size={16} strokeWidth={1.5} aria-hidden="true" />
              </RadixDialog.Close>
            )}
          </div>
          <div className="mt-4">{children}</div>
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
}
