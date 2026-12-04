import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AppShell } from "./components/layout/AppShell";
import { TooltipProvider } from "./components/ui/Tooltip";
import { ThemeProvider } from "./context/ThemeContext";
import { StyleguidePage } from "./pages/StyleguidePage";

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
        <TooltipProvider>
          <BrowserRouter>
            <Routes>
              <Route
                path="/styleguide"
                element={
                  <AppShell>
                    <StyleguidePage />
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
