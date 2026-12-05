import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { DossierSkeleton } from "../ui/Skeleton";
import { AppShell } from "./AppShell";

export function ProtectedRoute({ children }: { children: ReactNode }) {
  const { status, userEmail, logout } = useAuth();
  const location = useLocation();

  if (status === "loading") {
    return (
      <AppShell>
        <DossierSkeleton />
      </AppShell>
    );
  }

  if (status === "unauthenticated") {
    const returnTo = encodeURIComponent(
      `${location.pathname}${location.search}`,
    );
    return <Navigate to={`/login?returnTo=${returnTo}`} replace />;
  }

  return (
    <AppShell userEmail={userEmail} onSignOut={() => void logout()}>
      {children}
    </AppShell>
  );
}
