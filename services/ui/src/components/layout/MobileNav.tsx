import { NavLink } from "react-router-dom";
import { PRIMARY_NAV_ITEMS } from "./NavRail";

export function MobileNav() {
  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface md:hidden"
    >
      <ul className="grid grid-cols-6">
        {PRIMARY_NAV_ITEMS.map(({ to, label, icon: Icon }) => (
          <li key={to}>
            <NavLink
              to={to}
              className={({ isActive }) =>
                `flex flex-col items-center justify-center gap-0.5 py-2 text-12 transition-dossier ${
                  isActive ? "font-medium text-accent" : "text-ink-muted"
                }`
              }
            >
              <Icon size={16} strokeWidth={1.5} aria-hidden="true" />
              <span className="truncate max-w-[56px]">{label}</span>
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
