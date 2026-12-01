import { Navigate } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';

export function QuickWorkspaceRedirect({
  target,
}: {
  target: 'live' | 'teams' | 'players' | 'analytics';
}) {
  const { user } = useAuth();
  const primaryMembership = user?.leagueMemberships?.[0];

  if (!primaryMembership) {
    return <Navigate to="/leagues" replace />;
  }

  return <Navigate to={`/leagues/${primaryMembership.leagueId}/${target}`} replace />;
}
