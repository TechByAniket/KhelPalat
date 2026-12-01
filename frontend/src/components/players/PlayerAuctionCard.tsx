import { Badge } from '@/components/ui/Badge';
import { formatINR } from '@/lib/formatters';

export interface FormattedStatsDto {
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
}

export interface PlayerDto {
  id: string;
  name: string;
  photoUrl: string | null;
  age: number | null;
  city: string | null;
  jerseyNumber: number | null;
  role: 'BATSMAN' | 'BOWLER' | 'ALL_ROUNDER' | 'WICKETKEEPER';
  battingStyle: string | null;
  bowlingStyle: string | null;
  experienceLevel: string | null;
  previousTeam: string | null;
  basePrice: number;
  auctionStatus: string;
  soldPrice: number | null;
  lotNumber: number | null;
  category: { id: string; name: string; color: string } | null;
  team: { id: string; name: string; shortCode: string; primaryColor: string } | null;
  formattedStats: FormattedStatsDto;
}

export function PlayerAuctionCard({ player }: { player: PlayerDto }) {
  const s = player.formattedStats;
  const initials = player.name
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="rounded-2xl bg-brand-navy text-white p-5 border border-slate-800 shadow-lg space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3.5">
          {player.photoUrl ? (
            <img
              src={player.photoUrl}
              alt={player.name}
              className="h-16 w-16 rounded-xl object-cover border border-slate-700"
            />
          ) : (
            <div className="h-16 w-16 rounded-xl bg-gradient-to-br from-brand-orange to-amber-500 flex items-center justify-center font-display text-xl font-bold text-white">
              {initials}
            </div>
          )}
          <div>
            <div className="flex flex-wrap items-center gap-1.5">
              {player.category && (
                <span
                  className="inline-block rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white"
                  style={{ backgroundColor: player.category.color }}
                >
                  {player.category.name}
                </span>
              )}
              <Badge variant="navy" className="bg-slate-800 text-slate-200">
                {player.role.replace('_', ' ')}
              </Badge>
            </div>
            <h3 className="font-display text-xl font-bold mt-1">{player.name}</h3>
            <p className="text-xs text-slate-400">
              {player.city || 'Local'} {player.age ? `• ${player.age} yrs` : ''}
              {player.battingStyle ? ` • ${player.battingStyle}` : ''}
              {player.bowlingStyle ? ` • ${player.bowlingStyle}` : ''}
            </p>
          </div>
        </div>

        <div className="text-right shrink-0">
          <p className="text-[10px] uppercase tracking-wider text-slate-400">Base Price</p>
          <p className="font-mono text-lg font-bold text-amber-400 tabular-nums">
            {formatINR(player.basePrice)}
          </p>
        </div>
      </div>

      <div className="border-t border-slate-800 pt-3">
        <div className="flex items-center justify-between mb-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Career Statistics
          </span>
          {!s.hasStats && (
            <span className="text-[11px] rounded bg-slate-800 px-2 py-0.5 text-slate-400">
              Stats Not Recorded (000 / 0.00)
            </span>
          )}
        </div>
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-center">
          {[
            { label: 'MAT', val: s.matches },
            { label: 'RUNS', val: s.runs },
            { label: 'AVG', val: s.battingAvg },
            { label: 'SR', val: s.strikeRate },
            { label: 'WKTS', val: s.wickets },
            { label: 'ECON', val: s.economyRate },
          ].map((stat) => (
            <div key={stat.label} className="rounded-lg bg-slate-900/90 border border-slate-800 py-2 px-1">
              <p className="text-[10px] text-slate-400">{stat.label}</p>
              <p className="font-mono text-sm font-bold text-white tabular-nums mt-0.5">
                {stat.val}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
