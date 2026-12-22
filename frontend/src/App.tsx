import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Toaster } from "sonner";
import {
  getDefaultHomeRoute,
  ProtectedRoute,
  PublicOnlyRoute,
} from "@/components/auth/ProtectedRoute";
import { AppShell } from "@/components/layout/AppShell";
import { Badge } from "@/components/ui/Badge";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/Card";
import { AuthProvider, useAuth } from "@/context/AuthContext";
import { LeagueProvider } from "@/context/LeagueContext";
import { ThemeProvider } from "@/context/ThemeContext";
import { AdminDashboardPage } from "@/pages/admin/AdminDashboardPage";
import { AuctionConfigPage } from "@/pages/auctions/AuctionConfigPage";
import { AuctionsPage } from "@/pages/auctions/AuctionsPage";
import { LiveAuctionPage } from "@/pages/auctions/LiveAuctionPage";
import { PublicDisplayPage } from "@/pages/auctions/PublicDisplayPage";
import { ForgotPasswordPage } from "@/pages/auth/ForgotPasswordPage";
import { LoginPage } from "@/pages/auth/LoginPage";
import { RegisterPage } from "@/pages/auth/RegisterPage";
import { LeagueDetailPage } from "@/pages/leagues/LeagueDetailPage";
import { LeaguesPage } from "@/pages/leagues/LeaguesPage";
import { PlayersPage } from "@/pages/players/PlayersPage";
import { TeamDetailPage } from "@/pages/teams/TeamDetailPage";
import { TeamOwnerDashboardPage } from "@/pages/teams/TeamOwnerDashboardPage";
import { TeamsPage } from "@/pages/teams/TeamsPage";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 15_000,
    },
  },
});

function HomeRedirect() {
  const { isAuthenticated, isLoading, user } = useAuth();
  if (isLoading) return null;
  if (!isAuthenticated || !user) {
    return <Navigate to="/login" replace />;
  }
  return <Navigate to={getDefaultHomeRoute(user.role)} replace />;
}

function AuthenticatedWorkspaceStub({ sectionTitle }: { sectionTitle: string }) {
  const { user } = useAuth();

  return (
    <AppShell
      title={sectionTitle}
      subtitle={`Signed in as ${user?.name ?? ""} (${user?.role ?? ""})`}
    >
      <Card>
        <CardHeader>
          <div>
            <CardTitle>{sectionTitle}</CardTitle>
            <CardDescription className="mt-1">
              Authentication is active. This view will be implemented in the upcoming
              frontend steps.
            </CardDescription>
          </div>
          <Badge variant="live" dot>
            Authenticated
          </Badge>
        </CardHeader>
      </Card>
    </AppShell>
  );
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <AuthProvider>
          <LeagueProvider>
            <BrowserRouter>
              <Routes>
                <Route path="/" element={<HomeRedirect />} />

                <Route element={<PublicOnlyRoute />}>
                  <Route path="/login" element={<LoginPage />} />
                  <Route path="/register" element={<RegisterPage />} />
                  <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                </Route>

                <Route element={<ProtectedRoute />}>
                  <Route path="/dashboard" element={<AdminDashboardPage />} />
                  <Route path="/leagues" element={<LeaguesPage />} />
                  <Route path="/leagues/:leagueId" element={<LeagueDetailPage />} />
                  <Route path="/teams" element={<TeamsPage />} />
                  <Route path="/teams/:teamId" element={<TeamDetailPage />} />
                  <Route path="/players" element={<PlayersPage />} />
                  <Route path="/auctions" element={<AuctionsPage />} />
                  <Route
                    path="/auctions/:auctionId/config"
                    element={<AuctionConfigPage />}
                  />
                  <Route
                    path="/auctions/:auctionId/live"
                    element={<LiveAuctionPage />}
                  />
                  <Route
                    path="/auctions/:auctionId/display"
                    element={<PublicDisplayPage />}
                  />
                  <Route path="/my-team" element={<TeamOwnerDashboardPage />} />
                  <Route
                    path="/reports"
                    element={<AuthenticatedWorkspaceStub sectionTitle="Reports" />}
                  />
                </Route>

                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </BrowserRouter>
            <Toaster richColors position="bottom-right" />
          </LeagueProvider>
        </AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

export default App;
