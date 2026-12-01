import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'sonner';
import { AuthProvider } from '@/context/AuthContext';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { LandingPage } from '@/pages/LandingPage';
import { LoginPage } from '@/pages/auth/LoginPage';
import { RegisterPage } from '@/pages/auth/RegisterPage';
import { ProfilePage } from '@/pages/auth/ProfilePage';
import { SuperAdminPage } from '@/pages/admin/SuperAdminPage';
import { LeagueListPage } from '@/pages/leagues/LeagueListPage';
import { CreateLeagueWizardPage } from '@/pages/leagues/CreateLeagueWizardPage';
import { LeagueDashboardPage } from '@/pages/leagues/LeagueDashboardPage';
import { LeagueSettingsPage } from '@/pages/leagues/LeagueSettingsPage';
import { PlayersPage } from '@/pages/players/PlayersPage';
import { TeamsPage } from '@/pages/teams/TeamsPage';
import { TeamDashboardPage } from '@/pages/teams/TeamDashboardPage';
import { AuctionConfigPage } from '@/pages/auction/AuctionConfigPage';
import { LiveAuctionRoomPage } from '@/pages/auction/LiveAuctionRoomPage';
import { AuctioneerConsolePage } from '@/pages/auction/AuctioneerConsolePage';
import { PublicDisplayPage } from '@/pages/auction/PublicDisplayPage';
import { AnalyticsPage } from '@/pages/analytics/AnalyticsPage';
import { ReportsPage } from '@/pages/reports/ReportsPage';
import { QuickWorkspaceRedirect } from '@/components/layout/QuickWorkspaceRedirect';
import { AppShell } from '@/components/layout/AppShell';
import { Card, CardContent } from '@/components/ui/Card';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 10_000,
      refetchOnWindowFocus: false,
    },
  },
});

function PlaceholderWorkspace({ title }: { title: string }) {
  return (
    <AppShell>
      <Card>
        <CardContent className="pt-6 space-y-2">
          <h1 className="font-display text-xl font-bold text-slate-900">{title}</h1>
          <p className="text-sm text-slate-600">
            Ready for next phase implementation.
          </p>
        </CardContent>
      </Card>
    </AppShell>
  );
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route
              path="/profile"
              element={
                <ProtectedRoute>
                  <ProfilePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin"
              element={
                <ProtectedRoute requireSuperAdmin>
                  <SuperAdminPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/leagues"
              element={
                <ProtectedRoute>
                  <LeagueListPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/leagues/new"
              element={
                <ProtectedRoute>
                  <CreateLeagueWizardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/leagues/:leagueId"
              element={
                <ProtectedRoute>
                  <LeagueDashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/leagues/:leagueId/settings"
              element={
                <ProtectedRoute>
                  <LeagueSettingsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/leagues/:leagueId/teams"
              element={
                <ProtectedRoute>
                  <TeamsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/leagues/:leagueId/teams/:teamId"
              element={
                <ProtectedRoute>
                  <TeamDashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/leagues/:leagueId/players"
              element={
                <ProtectedRoute>
                  <PlayersPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/leagues/:leagueId/auction-config"
              element={
                <ProtectedRoute>
                  <AuctionConfigPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/leagues/:leagueId/live"
              element={
                <ProtectedRoute>
                  <LiveAuctionRoomPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/leagues/:leagueId/auctioneer"
              element={
                <ProtectedRoute>
                  <AuctioneerConsolePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/leagues/:leagueId/analytics"
              element={
                <ProtectedRoute>
                  <AnalyticsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/leagues/:leagueId/reports"
              element={
                <ProtectedRoute>
                  <ReportsPage />
                </ProtectedRoute>
              }
            />
            <Route path="/public/:slug" element={<PublicDisplayPage />} />
            <Route
              path="/auction"
              element={
                <ProtectedRoute>
                  <QuickWorkspaceRedirect target="live" />
                </ProtectedRoute>
              }
            />
            <Route
              path="/teams"
              element={
                <ProtectedRoute>
                  <QuickWorkspaceRedirect target="teams" />
                </ProtectedRoute>
              }
            />
            <Route
              path="/players"
              element={
                <ProtectedRoute>
                  <QuickWorkspaceRedirect target="players" />
                </ProtectedRoute>
              }
            />
            <Route
              path="/analytics"
              element={
                <ProtectedRoute>
                  <QuickWorkspaceRedirect target="analytics" />
                </ProtectedRoute>
              }
            />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
      <Toaster richColors position="top-right" />
    </QueryClientProvider>
  );
}

export default App;
