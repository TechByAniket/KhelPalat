import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/context/AuthContext";
import { api } from "@/services/api";
import type { League } from "@/types";

interface LeagueContextValue {
  leagues: League[];
  activeLeague: League | null;
  activeLeagueId: string | null;
  setActiveLeagueId: (leagueId: string | null) => void;
  isLoading: boolean;
  refetchLeagues: () => Promise<unknown>;
}

const LeagueContext = createContext<LeagueContextValue | undefined>(undefined);
const ACTIVE_LEAGUE_KEY = "kp-active-league";

export function LeagueProvider({ children }: { children: ReactNode }) {
  const { isAuthenticated } = useAuth();
  const [selectedId, setSelectedId] = useState<string | null>(() => {
    try {
      return localStorage.getItem(ACTIVE_LEAGUE_KEY);
    } catch {
      return null;
    }
  });

  const { data, isLoading, refetch } = useQuery({
    queryKey: ["leagues"],
    queryFn: () => api.get<{ leagues: League[] }>("/leagues"),
    enabled: isAuthenticated,
  });

  const leagues = useMemo(() => data?.leagues ?? [], [data]);

  const activeLeague = useMemo(() => {
    if (leagues.length === 0) return null;
    if (selectedId) {
      const matched = leagues.find((l) => l.id === selectedId);
      if (matched) return matched;
    }
    return leagues[0];
  }, [leagues, selectedId]);

  const activeLeagueId = activeLeague?.id ?? null;

  useEffect(() => {
    if (!isAuthenticated) {
      setSelectedId(null);
    }
  }, [isAuthenticated]);

  const setActiveLeagueId = useCallback((leagueId: string | null) => {
    setSelectedId(leagueId);
    try {
      if (leagueId) {
        localStorage.setItem(ACTIVE_LEAGUE_KEY, leagueId);
      } else {
        localStorage.removeItem(ACTIVE_LEAGUE_KEY);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const value = useMemo<LeagueContextValue>(
    () => ({
      leagues,
      activeLeague,
      activeLeagueId,
      setActiveLeagueId,
      isLoading,
      refetchLeagues: refetch,
    }),
    [leagues, activeLeague, activeLeagueId, setActiveLeagueId, isLoading, refetch]
  );

  return (
    <LeagueContext.Provider value={value}>{children}</LeagueContext.Provider>
  );
}

export function useLeague(): LeagueContextValue {
  const ctx = useContext(LeagueContext);
  if (!ctx) {
    throw new Error("useLeague must be used within LeagueProvider");
  }
  return ctx;
}
