import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Suspense, lazy } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AppShell } from "./components/layout/AppShell";
import { ProtectedRoute } from "./components/layout/ProtectedRoute";
import { DossierSkeleton } from "./components/ui/Skeleton";
import { TooltipProvider } from "./components/ui/Tooltip";
import { AuthProvider } from "./context/AuthContext";
import { ThemeProvider } from "./context/ThemeContext";
import { AuthPage } from "./pages/AuthPage";
import { ComparePage } from "./pages/ComparePage";
import { DiscoverPage } from "./pages/DiscoverPage";
import { HistoryPage } from "./pages/HistoryPage";
import { LiveRunPage } from "./pages/LiveRunPage";
import { ProfilePage } from "./pages/ProfilePage";
import { StyleguidePage } from "./pages/StyleguidePage";
import { ValidatePage } from "./pages/ValidatePage";
import { VerdictPage } from "./pages/VerdictPage";

const LazyOpsPage = lazy(() => import("./pages/ops/OpsPage"));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <AuthProvider>
          <TooltipProvider>
            <BrowserRouter>
              <Routes>
                <Route path="/login" element={<AuthPage mode="login" />} />
                <Route
                  path="/register"
                  element={<AuthPage mode="register" />}
                />
                <Route
                  path="/styleguide"
                  element={
                    <AppShell>
                      <StyleguidePage />
                    </AppShell>
                  }
                />
                <Route
                  path="/profile"
                  element={
                    <ProtectedRoute>
                      <ProfilePage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/discover"
                  element={
                    <ProtectedRoute>
                      <DiscoverPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/validate"
                  element={
                    <ProtectedRoute>
                      <ValidatePage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/runs/:runId"
                  element={
                    <ProtectedRoute>
                      <LiveRunPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/ideas/:ideaId"
                  element={
                    <ProtectedRoute>
                      <VerdictPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/ideas/:ideaId/versions/:version"
                  element={
                    <ProtectedRoute>
                      <VerdictPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/history"
                  element={
                    <ProtectedRoute>
                      <HistoryPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/compare"
                  element={
                    <ProtectedRoute>
                      <ComparePage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/ops"
                  element={
                    <ProtectedRoute>
                      <Suspense fallback={<DossierSkeleton />}>
                        <LazyOpsPage />
                      </Suspense>
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/ops/traces/:runId"
                  element={
                    <ProtectedRoute>
                      <Suspense fallback={<DossierSkeleton />}>
                        <LazyOpsPage />
                      </Suspense>
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="*"
                  element={<Navigate to="/discover" replace />}
                />
              </Routes>
            </BrowserRouter>
          </TooltipProvider>
        </AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

export default App;
