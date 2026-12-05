import { NavLink } from "react-router-dom";
import {
  Activity,
  CheckSquare,
  Clock,
  Columns2,
  Compass,
  LogOut,
  User,
} from "lucide-react";
import { ThemeToggle } from "../../context/ThemeContext";
import { MockBadge } from "./MockBadge";

export const PRIMARY_NAV_ITEMS = [
  { to: "/discover", label: "Discover", icon: Compass },
  { to: "/validate", label: "Validate", icon: CheckSquare },
  { to: "/history", label: "History", icon: Clock },
  { to: "/compare", label: "Compare", icon: Columns2 },
  { to: "/profile", label: "Profile", icon: User },
  { to: "/ops", label: "Ops", icon: Activity },
] as const;

interface NavRailProps {
  userEmail?: string | null;
  onSignOut?: () => void;
}

export function NavRail({ userEmail, onSignOut }: NavRailProps) {
  return (
    <aside
      aria-label="Primary navigation"
      className="hidden md:flex md:w-[220px] md:shrink-0 md:flex-col md:border-r md:border-line md:bg-surface"
    >
      <div className="sticky top-0 flex h-screen flex-col justify-between px-4 py-6">
        <div>
          <div className="border-b border-line pb-4">
            <span className="eyebrow block">CS4032 · M1</span>
            <NavLink
              to="/discover"
              className="mt-1 block font-serif text-20 font-medium leading-tight text-ink hover:text-accent"
            >
              Decision Dossier
            </NavLink>
            <div className="mt-2">
              <MockBadge />
            </div>
          </div>

          <nav className="mt-5 space-y-1" aria-label="Workspace sections">
            {PRIMARY_NAV_ITEMS.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  `flex items-center gap-2.5 rounded-control px-2.5 py-2 text-14 transition-dossier ${
                    isActive
                      ? "border border-line bg-bg font-medium text-ink"
                      : "border border-transparent text-ink-muted hover:text-ink"
                  }`
                }
              >
                <Icon size={16} strokeWidth={1.5} aria-hidden="true" />
                <span>{label}</span>
              </NavLink>
            ))}
          </nav>

          <div className="mt-6 border-t border-line pt-4">
            <NavLink
              to="/styleguide"
              className={({ isActive }) =>
                `block rounded-control px-2.5 py-1.5 text-12 transition-dossier ${
                  isActive
                    ? "font-medium text-accent"
                    : "text-ink-muted hover:text-ink"
                }`
              }
            >
              Design styleguide
            </NavLink>
          </div>
        </div>

        <div className="space-y-3 border-t border-line pt-4">
          <ThemeToggle />
          {userEmail && (
            <div className="flex items-center justify-between gap-2 pt-1">
              <span
                className="truncate font-mono text-12 text-ink-muted"
                title={userEmail}
              >
                {userEmail}
              </span>
              {onSignOut && (
                <button
                  type="button"
                  onClick={onSignOut}
                  aria-label="Sign out"
                  title="Sign out"
                  className="rounded-control p-1 text-ink-muted transition-dossier hover:text-ink"
                >
                  <LogOut size={16} strokeWidth={1.5} aria-hidden="true" />
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}
