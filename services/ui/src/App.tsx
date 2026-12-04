import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AppShell } from "./components/layout/AppShell";
import { TooltipProvider } from "./components/ui/Tooltip";
import { ThemeProvider } from "./context/ThemeContext";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function PlaceholderView({ title }: { title: string }) {
  return (
    <section className="space-y-3">
      <span className="eyebrow">Decision Dossier</span>
      <h1 className="font-serif text-36 font-medium text-ink">{title}</h1>
      <p className="measure text-14 text-ink-muted">
        View scheduled in the build sequence.
      </p>
    </section>
  );
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <TooltipProvider>
          <BrowserRouter>
            <Routes>
              <Route
                path="/styleguide"
                element={
                  <AppShell>
                    <PlaceholderView title="Design styleguide" />
                  </AppShell>
                }
              />
              <Route
                path="*"
                element={
                  <AppShell>
                    <Navigate to="/styleguide" replace />
                  </AppShell>
                }
              />
            </Routes>
          </BrowserRouter>
        </TooltipProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

export default App;
