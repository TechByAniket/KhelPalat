import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'sonner';
import { LandingPage } from '@/pages/LandingPage';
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
            Module ready for Phase 2+ wiring. Foundation layout and routing active.
          </p>
        </CardContent>
      </Card>
    </AppShell>
  );
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<PlaceholderWorkspace title="Sign In" />} />
          <Route path="/register" element={<PlaceholderWorkspace title="Create Account" />} />
          <Route path="/leagues" element={<PlaceholderWorkspace title="Leagues Workspace" />} />
          <Route path="/auction" element={<PlaceholderWorkspace title="Live Auction Room" />} />
          <Route path="/teams" element={<PlaceholderWorkspace title="Teams & Purses" />} />
          <Route path="/players" element={<PlaceholderWorkspace title="Players Registry" />} />
          <Route path="/analytics" element={<PlaceholderWorkspace title="Auction Analytics" />} />
        </Routes>
      </BrowserRouter>
      <Toaster richColors position="top-right" />
    </QueryClientProvider>
  );
}

export default App;
