import type { ReactNode } from "react";
import { ThemeToggle } from "../../context/ThemeContext";
import { MobileNav } from "./MobileNav";
import { MockBadge } from "./MockBadge";
import { NavRail } from "./NavRail";

interface AppShellProps {
  children: ReactNode;
  userEmail?: string | null;
  onSignOut?: () => void;
}

export function AppShell({ children, userEmail, onSignOut }: AppShellProps) {
  return (
    <div className="min-h-screen bg-bg text-ink md:flex">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-control focus:border focus:border-accent focus:bg-surface focus:px-3 focus:py-1.5 focus:text-13 focus:text-ink"
      >
        Skip to main content
      </a>

      <NavRail userEmail={userEmail} onSignOut={onSignOut} />

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between border-b border-line bg-surface px-4 py-3 md:hidden">
          <div className="flex items-center gap-2">
            <span className="font-serif text-16 font-medium text-ink">
              Decision Dossier
            </span>
            <MockBadge />
          </div>
          <ThemeToggle compact />
        </header>

        <main
          id="main-content"
          tabIndex={-1}
          className="mx-auto w-full max-w-dossier flex-1 px-4 pb-24 pt-6 focus:outline-none sm:px-8 md:pb-12 md:pt-8"
        >
          {children}
        </main>
      </div>

      <MobileNav />
    </div>
  );
}
