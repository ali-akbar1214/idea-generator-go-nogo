import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AppShell } from "./components/layout/AppShell";
import { ProtectedRoute } from "./components/layout/ProtectedRoute";
import { TooltipProvider } from "./components/ui/Tooltip";
import { AuthProvider } from "./context/AuthContext";
import { ThemeProvider } from "./context/ThemeContext";
import { AuthPage } from "./pages/AuthPage";
import { LiveRunPage } from "./pages/LiveRunPage";
import { ProfilePage } from "./pages/ProfilePage";
import { StyleguidePage } from "./pages/StyleguidePage";
import { ValidatePage } from "./pages/ValidatePage";
import { VerdictPage } from "./pages/VerdictPage";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function ScheduledRoutePlaceholder({ title }: { title: string }) {
  return (
    <section className="space-y-3">
      <span className="eyebrow">Decision Dossier</span>
      <h1 className="font-serif text-36 font-medium text-ink">{title}</h1>
      <p className="measure text-14 text-ink-muted">
        Route active in the incremental build sequence.
      </p>
    </section>
  );
}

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
                      <ScheduledRoutePlaceholder title="Discover" />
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
                      <ScheduledRoutePlaceholder title="History" />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/compare"
                  element={
                    <ProtectedRoute>
                      <ScheduledRoutePlaceholder title="Compare" />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/ops"
                  element={
                    <ProtectedRoute>
                      <ScheduledRoutePlaceholder title="Ops" />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="*"
                  element={<Navigate to="/profile" replace />}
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
