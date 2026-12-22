import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Gavel, Shield, Trophy, Users } from "lucide-react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Toaster } from "sonner";
import { AppShell } from "@/components/layout/AppShell";
import { Badge } from "@/components/ui/Badge";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { StatusIndicator } from "@/components/ui/StatusIndicator";
import { AuthProvider } from "@/context/AuthContext";
import { ThemeProvider } from "@/context/ThemeContext";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 15_000,
    },
  },
});

function InitializationPreview() {
  return (
    <AppShell
      title="KhelPalat Workspace"
      subtitle="Premium Obsidian Dashboard + Real-Time Cricket Auction Foundation"
      actions={<StatusIndicator status="LIVE" />}
    >
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader>
            <div>
              <p className="text-xs font-medium text-kp-text-muted">Design System</p>
              <CardTitle className="mt-1 text-2xl font-bold tabular-nums">Obsidian</CardTitle>
            </div>
            <Trophy className="h-5 w-5 text-kp-text-secondary" />
          </CardHeader>
          <CardDescription>TradeX-inspired surface &amp; contrast tokens active.</CardDescription>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <p className="text-xs font-medium text-kp-text-muted">Auction Modes</p>
              <CardTitle className="mt-1 text-2xl font-bold tabular-nums">2 Modes</CardTitle>
            </div>
            <Gavel className="h-5 w-5 text-kp-emerald" />
          </CardHeader>
          <CardDescription>Team Owner &amp; Auctioneer bidding pipelines ready.</CardDescription>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <p className="text-xs font-medium text-kp-text-muted">API Status</p>
              <CardTitle className="mt-1 text-2xl font-bold tabular-nums">REST + WS</CardTitle>
            </div>
            <Shield className="h-5 w-5 text-kp-amber" />
          </CardHeader>
          <CardDescription>HTTP client &amp; Socket.IO transport configured.</CardDescription>
        </Card>

        <Card>
          <CardHeader>
            <div>
              <p className="text-xs font-medium text-kp-text-muted">Next Milestone</p>
              <CardTitle className="mt-1 text-2xl font-bold tabular-nums">Step 25</CardTitle>
            </div>
            <Users className="h-5 w-5 text-kp-text-secondary" />
          </CardHeader>
          <CardDescription>Authentication UI (Login, Register &amp; Guards).</CardDescription>
        </Card>
      </div>

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-kp-text">
              Frontend Foundation Initialized
            </h2>
            <p className="mt-1 text-[13px] text-kp-text-secondary">
              Sora typography, dark/light theme persistence, role-based shell, and reusable
              primitives are configured and ready for Step 25.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="live" dot>
              Live
            </Badge>
            <Badge variant="sold">Sold</Badge>
            <Badge variant="active">Bidding</Badge>
            <Badge variant="unsold">Unsold</Badge>
          </div>
        </div>
      </Card>
    </AppShell>
  );
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <AuthProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/" element={<InitializationPreview />} />
              <Route path="/dashboard" element={<InitializationPreview />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
          <Toaster richColors position="bottom-right" />
        </AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

export default App;
