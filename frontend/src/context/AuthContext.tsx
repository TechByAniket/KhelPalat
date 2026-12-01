import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { apiRequest, getAuthToken, setAuthToken } from '@/lib/api';
import { reconnectSocketWithAuth, disconnectSocket } from '@/lib/socket';

export type PlatformRole = 'SUPER_ADMIN' | 'USER';
export type LeagueRole = 'ORGANIZER' | 'AUCTIONEER' | 'TEAM_OWNER';

export interface LeagueMembership {
  id: string;
  leagueId: string;
  role: LeagueRole;
  teamId: string | null;
  league: {
    id: string;
    name: string;
    slug: string;
    season: string;
    city: string;
    status: string;
    isActive: boolean;
    logoUrl: string | null;
  };
  team: {
    id: string;
    name: string;
    shortCode: string;
    primaryColor: string;
    secondaryColor: string;
    remainingPurse: number;
  } | null;
}

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  phone: string | null;
  avatarUrl: string | null;
  platformRole: PlatformRole;
  isActive: boolean;
  leagueMemberships?: LeagueMembership[];
}

interface AuthContextValue {
  user: AuthUser | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<AuthUser>;
  register: (input: {
    name: string;
    email: string;
    password: string;
    phone?: string;
  }) => Promise<AuthUser>;
  logout: () => void;
  refreshProfile: () => Promise<void>;
  getMembership: (leagueId: string) => LeagueMembership | undefined;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const refreshProfile = useCallback(async () => {
    const token = getAuthToken();
    if (!token) {
      setUser(null);
      setIsLoading(false);
      return;
    }

    try {
      const res = await apiRequest<{ success: boolean; data: AuthUser }>('/auth/me');
      setUser(res.data);
    } catch {
      setAuthToken(null);
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshProfile();
  }, [refreshProfile]);

  const login = useCallback(
    async (email: string, password: string) => {
      const res = await apiRequest<{
        success: boolean;
        data: { user: AuthUser; token: string };
      }>('/auth/login', {
        method: 'POST',
        json: { email, password },
      });
      setAuthToken(res.data.token);
      reconnectSocketWithAuth();
      const me = await apiRequest<{ success: boolean; data: AuthUser }>('/auth/me');
      setUser(me.data);
      return me.data;
    },
    []
  );

  const register = useCallback(
    async (input: { name: string; email: string; password: string; phone?: string }) => {
      const res = await apiRequest<{
        success: boolean;
        data: { user: AuthUser; token: string };
      }>('/auth/register', {
        method: 'POST',
        json: input,
      });
      setAuthToken(res.data.token);
      reconnectSocketWithAuth();
      const me = await apiRequest<{ success: boolean; data: AuthUser }>('/auth/me');
      setUser(me.data);
      return me.data;
    },
    []
  );

  const logout = useCallback(() => {
    setAuthToken(null);
    setUser(null);
    disconnectSocket();
  }, []);

  const getMembership = useCallback(
    (leagueId: string) => user?.leagueMemberships?.find((m) => m.leagueId === leagueId),
    [user]
  );

  return (
    <AuthContext.Provider
      value={{ user, isLoading, login, register, logout, refreshProfile, getMembership }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
