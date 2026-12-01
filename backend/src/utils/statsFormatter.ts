import { PlayerStatistics } from '@prisma/client';

export interface FormattedPlayerStats {
  hasStats: boolean;
  matches: string;
  runs: string;
  battingAvg: string;
  strikeRate: string;
  highestScore: string;
  fifties: string;
  hundreds: string;
  wickets: string;
  bowlingAvg: string;
  economyRate: string;
  bestBowling: string;
  catches: string;
  stumpings: string;
  raw: PlayerStatistics | null;
}

function fmtInt(val: number | null | undefined, hasStats: boolean): string {
  if (!hasStats || val === null || val === undefined || Number.isNaN(val)) {
    return '000';
  }
  return String(Math.trunc(val));
}

function fmtDec(val: number | null | undefined, hasStats: boolean): string {
  if (!hasStats || val === null || val === undefined || Number.isNaN(val)) {
    return '0.00';
  }
  return val.toFixed(2);
}

export function formatPlayerStats(stats: PlayerStatistics | null | undefined): FormattedPlayerStats {
  const hasStats = Boolean(stats?.hasStats);
  return {
    hasStats,
    matches: fmtInt(stats?.matches, hasStats),
    runs: fmtInt(stats?.runs, hasStats),
    battingAvg: fmtDec(stats?.battingAvg, hasStats),
    strikeRate: fmtDec(stats?.strikeRate, hasStats),
    highestScore: fmtInt(stats?.highestScore, hasStats),
    fifties: fmtInt(stats?.fifties, hasStats),
    hundreds: fmtInt(stats?.hundreds, hasStats),
    wickets: fmtInt(stats?.wickets, hasStats),
    bowlingAvg: fmtDec(stats?.bowlingAvg, hasStats),
    economyRate: fmtDec(stats?.economyRate, hasStats),
    bestBowling: hasStats && stats?.bestBowling ? stats.bestBowling : '0/0',
    catches: fmtInt(stats?.catches, hasStats),
    stumpings: fmtInt(stats?.stumpings, hasStats),
    raw: stats ?? null,
  };
}
