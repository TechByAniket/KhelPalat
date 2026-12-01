import { PlayerAuctionStatus, PlayerRole, Prisma } from '@prisma/client';
import * as XLSX from 'xlsx';
import { prisma } from '../../config/prisma';
import { AppError, ConflictError, NotFoundError } from '../../utils/errors';
import { formatPlayerStats } from '../../utils/statsFormatter';

export interface PlayerStatsInput {
  hasStats?: boolean;
  matches?: number | null;
  runs?: number | null;
  battingAvg?: number | null;
  strikeRate?: number | null;
  highestScore?: number | null;
  fifties?: number | null;
  hundreds?: number | null;
  wickets?: number | null;
  bowlingAvg?: number | null;
  economyRate?: number | null;
  bestBowling?: string | null;
  catches?: number | null;
  stumpings?: number | null;
}

export interface PlayerInput {
  name: string;
  categoryId?: string | null;
  photoUrl?: string | null;
  age?: number | null;
  mobile?: string | null;
  city?: string | null;
  jerseyNumber?: number | null;
  role: PlayerRole;
  battingStyle?: string | null;
  bowlingStyle?: string | null;
  experienceLevel?: string | null;
  previousTeam?: string | null;
  isOverseas?: boolean;
  basePrice: number;
  lotNumber?: number | null;
  statistics?: PlayerStatsInput;
}

function normalizePlayerName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

function computeHasStats(stats?: PlayerStatsInput): boolean {
  if (!stats) return false;
  if (stats.hasStats === true) return true;
  return [
    stats.matches,
    stats.runs,
    stats.battingAvg,
    stats.strikeRate,
    stats.highestScore,
    stats.fifties,
    stats.hundreds,
    stats.wickets,
    stats.bowlingAvg,
    stats.economyRate,
    stats.bestBowling,
    stats.catches,
    stats.stumpings,
  ].some((v) => v !== null && v !== undefined && v !== '');
}

function serializePlayer(
  player: Prisma.PlayerGetPayload<{
    include: {
      category: true;
      team: { select: { id: true; name: true; shortCode: true; primaryColor: true } };
      statistics: true;
    };
  }>
) {
  return {
    ...player,
    formattedStats: formatPlayerStats(player.statistics),
  };
}

export async function listPlayers(
  leagueId: string,
  filters: {
    q?: string;
    role?: PlayerRole;
    categoryId?: string;
    status?: PlayerAuctionStatus;
    teamId?: string;
  }
) {
  const where: Prisma.PlayerWhereInput = {
    leagueId,
    ...(filters.role ? { role: filters.role } : {}),
    ...(filters.categoryId ? { categoryId: filters.categoryId } : {}),
    ...(filters.status ? { auctionStatus: filters.status } : {}),
    ...(filters.teamId ? { teamId: filters.teamId } : {}),
    ...(filters.q
      ? {
          OR: [
            { name: { contains: filters.q, mode: 'insensitive' } },
            { city: { contains: filters.q, mode: 'insensitive' } },
            { previousTeam: { contains: filters.q, mode: 'insensitive' } },
          ],
        }
      : {}),
  };

  const players = await prisma.player.findMany({
    where,
    include: {
      category: true,
      team: { select: { id: true, name: true, shortCode: true, primaryColor: true } },
      statistics: true,
    },
    orderBy: [{ lotNumber: 'asc' }, { name: 'asc' }],
  });

  return players.map(serializePlayer);
}

export async function getPlayerById(leagueId: string, playerId: string) {
  const player = await prisma.player.findFirst({
    where: { id: playerId, leagueId },
    include: {
      category: true,
      team: { select: { id: true, name: true, shortCode: true, primaryColor: true } },
      statistics: true,
    },
  });
  if (!player) {
    throw new NotFoundError('Player not found');
  }
  return serializePlayer(player);
}

export async function createPlayer(leagueId: string, input: PlayerInput) {
  const league = await prisma.league.findUniqueOrThrow({
    where: { id: leagueId },
    select: { maxPlayers: true },
  });
  const count = await prisma.player.count({ where: { leagueId } });
  if (count >= league.maxPlayers) {
    throw new AppError(`Maximum player limit (${league.maxPlayers}) reached`, 400, 'MAX_PLAYERS_REACHED');
  }

  const normalizedName = normalizePlayerName(input.name);
  const dup = await prisma.player.findUnique({
    where: { leagueId_normalizedName: { leagueId, normalizedName } },
  });
  if (dup) {
    throw new ConflictError(`Player "${input.name}" is already registered in this league`);
  }

  const hasStats = computeHasStats(input.statistics);

  const player = await prisma.player.create({
    data: {
      leagueId,
      categoryId: input.categoryId || null,
      name: input.name.trim(),
      normalizedName,
      photoUrl: input.photoUrl || null,
      age: input.age ?? null,
      mobile: input.mobile?.trim() || null,
      city: input.city?.trim() || null,
      jerseyNumber: input.jerseyNumber ?? null,
      role: input.role,
      battingStyle: input.battingStyle?.trim() || null,
      bowlingStyle: input.bowlingStyle?.trim() || null,
      experienceLevel: input.experienceLevel?.trim() || null,
      previousTeam: input.previousTeam?.trim() || null,
      isOverseas: input.isOverseas ?? false,
      basePrice: input.basePrice,
      lotNumber: input.lotNumber ?? null,
      statistics: {
        create: {
          hasStats,
          matches: hasStats ? input.statistics?.matches ?? 0 : null,
          runs: hasStats ? input.statistics?.runs ?? 0 : null,
          battingAvg: hasStats ? input.statistics?.battingAvg ?? 0 : null,
          strikeRate: hasStats ? input.statistics?.strikeRate ?? 0 : null,
          highestScore: hasStats ? input.statistics?.highestScore ?? 0 : null,
          fifties: hasStats ? input.statistics?.fifties ?? 0 : null,
          hundreds: hasStats ? input.statistics?.hundreds ?? 0 : null,
          wickets: hasStats ? input.statistics?.wickets ?? 0 : null,
          bowlingAvg: hasStats ? input.statistics?.bowlingAvg ?? 0 : null,
          economyRate: hasStats ? input.statistics?.economyRate ?? 0 : null,
          bestBowling: hasStats ? input.statistics?.bestBowling || '0/0' : null,
          catches: hasStats ? input.statistics?.catches ?? 0 : null,
          stumpings: hasStats ? input.statistics?.stumpings ?? 0 : null,
        },
      },
    },
    include: {
      category: true,
      team: { select: { id: true, name: true, shortCode: true, primaryColor: true } },
      statistics: true,
    },
  });

  return serializePlayer(player);
}

export async function updatePlayer(
  leagueId: string,
  playerId: string,
  input: Partial<PlayerInput>
) {
  const existing = await prisma.player.findFirst({
    where: { id: playerId, leagueId },
    include: { statistics: true },
  });
  if (!existing) {
    throw new NotFoundError('Player not found');
  }

  let normalizedName = existing.normalizedName;
  if (input.name !== undefined) {
    normalizedName = normalizePlayerName(input.name);
    if (normalizedName !== existing.normalizedName) {
      const dup = await prisma.player.findUnique({
        where: { leagueId_normalizedName: { leagueId, normalizedName } },
      });
      if (dup) {
        throw new ConflictError(`Player "${input.name}" already exists in this league`);
      }
    }
  }

  const hasStats =
    input.statistics !== undefined ? computeHasStats(input.statistics) : undefined;

  const updated = await prisma.player.update({
    where: { id: existing.id },
    data: {
      ...(input.name !== undefined ? { name: input.name.trim(), normalizedName } : {}),
      ...(input.categoryId !== undefined ? { categoryId: input.categoryId || null } : {}),
      ...(input.photoUrl !== undefined ? { photoUrl: input.photoUrl || null } : {}),
      ...(input.age !== undefined ? { age: input.age } : {}),
      ...(input.mobile !== undefined ? { mobile: input.mobile?.trim() || null } : {}),
      ...(input.city !== undefined ? { city: input.city?.trim() || null } : {}),
      ...(input.jerseyNumber !== undefined ? { jerseyNumber: input.jerseyNumber } : {}),
      ...(input.role !== undefined ? { role: input.role } : {}),
      ...(input.battingStyle !== undefined ? { battingStyle: input.battingStyle?.trim() || null } : {}),
      ...(input.bowlingStyle !== undefined ? { bowlingStyle: input.bowlingStyle?.trim() || null } : {}),
      ...(input.experienceLevel !== undefined
        ? { experienceLevel: input.experienceLevel?.trim() || null }
        : {}),
      ...(input.previousTeam !== undefined ? { previousTeam: input.previousTeam?.trim() || null } : {}),
      ...(input.isOverseas !== undefined ? { isOverseas: input.isOverseas } : {}),
      ...(input.basePrice !== undefined ? { basePrice: input.basePrice } : {}),
      ...(input.lotNumber !== undefined ? { lotNumber: input.lotNumber } : {}),
      ...(input.statistics !== undefined
        ? {
            statistics: {
              upsert: {
                create: {
                  hasStats: Boolean(hasStats),
                  matches: hasStats ? input.statistics.matches ?? 0 : null,
                  runs: hasStats ? input.statistics.runs ?? 0 : null,
                  battingAvg: hasStats ? input.statistics.battingAvg ?? 0 : null,
                  strikeRate: hasStats ? input.statistics.strikeRate ?? 0 : null,
                  highestScore: hasStats ? input.statistics.highestScore ?? 0 : null,
                  fifties: hasStats ? input.statistics.fifties ?? 0 : null,
                  hundreds: hasStats ? input.statistics.hundreds ?? 0 : null,
                  wickets: hasStats ? input.statistics.wickets ?? 0 : null,
                  bowlingAvg: hasStats ? input.statistics.bowlingAvg ?? 0 : null,
                  economyRate: hasStats ? input.statistics.economyRate ?? 0 : null,
                  bestBowling: hasStats ? input.statistics.bestBowling || '0/0' : null,
                  catches: hasStats ? input.statistics.catches ?? 0 : null,
                  stumpings: hasStats ? input.statistics.stumpings ?? 0 : null,
                },
                update: {
                  hasStats: Boolean(hasStats),
                  matches: hasStats ? input.statistics.matches ?? 0 : null,
                  runs: hasStats ? input.statistics.runs ?? 0 : null,
                  battingAvg: hasStats ? input.statistics.battingAvg ?? 0 : null,
                  strikeRate: hasStats ? input.statistics.strikeRate ?? 0 : null,
                  highestScore: hasStats ? input.statistics.highestScore ?? 0 : null,
                  fifties: hasStats ? input.statistics.fifties ?? 0 : null,
                  hundreds: hasStats ? input.statistics.hundreds ?? 0 : null,
                  wickets: hasStats ? input.statistics.wickets ?? 0 : null,
                  bowlingAvg: hasStats ? input.statistics.bowlingAvg ?? 0 : null,
                  economyRate: hasStats ? input.statistics.economyRate ?? 0 : null,
                  bestBowling: hasStats ? input.statistics.bestBowling || '0/0' : null,
                  catches: hasStats ? input.statistics.catches ?? 0 : null,
                  stumpings: hasStats ? input.statistics.stumpings ?? 0 : null,
                },
              },
            },
          }
        : {}),
    },
    include: {
      category: true,
      team: { select: { id: true, name: true, shortCode: true, primaryColor: true } },
      statistics: true,
    },
  });

  return serializePlayer(updated);
}

export async function deletePlayer(leagueId: string, playerId: string) {
  const existing = await prisma.player.findFirst({
    where: { id: playerId, leagueId },
  });
  if (!existing) {
    throw new NotFoundError('Player not found');
  }
  if (existing.auctionStatus === PlayerAuctionStatus.SOLD) {
    throw new AppError('Cannot delete a SOLD player. Override the auction lot first.', 400, 'PLAYER_SOLD');
  }
  await prisma.player.delete({ where: { id: existing.id } });
}

function parseRole(raw: string | undefined): PlayerRole {
  const val = (raw || '').trim().toUpperCase().replace(/[\s-]+/g, '_');
  if (val.includes('ALL')) return PlayerRole.ALL_ROUNDER;
  if (val.includes('WICKET') || val === 'WK') return PlayerRole.WICKETKEEPER;
  if (val.includes('BOWL')) return PlayerRole.BOWLER;
  return PlayerRole.BATSMAN;
}

function toOptInt(v: unknown): number | null {
  if (v === undefined || v === null || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? Math.trunc(n) : null;
}

function toOptFloat(v: unknown): number | null {
  if (v === undefined || v === null || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

export async function bulkImportPlayers(leagueId: string, fileBuffer: Buffer) {
  const workbook = XLSX.read(fileBuffer, { type: 'buffer' });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });

  const categories = await prisma.playerCategory.findMany({ where: { leagueId } });
  const categoryByName = new Map(categories.map((c) => [c.name.toLowerCase(), c]));

  let importedCount = 0;
  const skipped: { row: number; name: string; reason: string }[] = [];

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const name = String(row.name || row.Name || row['Player Name'] || '').trim();
    if (!name) {
      skipped.push({ row: i + 2, name: '(empty)', reason: 'Missing player name' });
      continue;
    }

    const catRaw = String(row.category || row.Category || '').trim().toLowerCase();
    const matchedCat = categoryByName.get(catRaw);
    const basePrice =
      toOptInt(row.basePrice ?? row['Base Price'] ?? row.base_price) ??
      matchedCat?.basePrice ??
      500;

    const matches = toOptInt(row.matches ?? row.Matches);
    const runs = toOptInt(row.runs ?? row.Runs);
    const wickets = toOptInt(row.wickets ?? row.Wickets);
    const battingAvg = toOptFloat(row.battingAvg ?? row['Batting Avg']);
    const strikeRate = toOptFloat(row.strikeRate ?? row['Strike Rate']);
    const economyRate = toOptFloat(row.economyRate ?? row['Economy Rate']);

    try {
      await createPlayer(leagueId, {
        name,
        categoryId: matchedCat?.id ?? null,
        age: toOptInt(row.age ?? row.Age),
        mobile: String(row.mobile ?? row.Mobile ?? '').trim() || null,
        city: String(row.city ?? row.City ?? '').trim() || null,
        jerseyNumber: toOptInt(row.jerseyNumber ?? row['Jersey Number']),
        role: parseRole(String(row.role ?? row.Role ?? 'BATSMAN')),
        battingStyle: String(row.battingStyle ?? row['Batting Style'] ?? '').trim() || null,
        bowlingStyle: String(row.bowlingStyle ?? row['Bowling Style'] ?? '').trim() || null,
        experienceLevel: String(row.experienceLevel ?? row.Experience ?? '').trim() || null,
        previousTeam: String(row.previousTeam ?? row['Previous Team'] ?? '').trim() || null,
        basePrice,
        statistics: {
          matches,
          runs,
          wickets,
          battingAvg,
          strikeRate,
          economyRate,
        },
      });
      importedCount++;
    } catch (err) {
      skipped.push({
        row: i + 2,
        name,
        reason: err instanceof Error ? err.message : 'Failed to import',
      });
    }
  }

  return { totalRows: rows.length, importedCount, skipped };
}

export async function exportPlayersBuffer(leagueId: string, format: 'csv' | 'xlsx') {
  const players = await listPlayers(leagueId, {});
  const exportRows = players.map((p) => ({
    LotNumber: p.lotNumber ?? '',
    Name: p.name,
    Role: p.role,
    Category: p.category?.name ?? '',
    BasePrice: p.basePrice,
    Status: p.auctionStatus,
    Team: p.team?.name ?? '',
    SoldPrice: p.soldPrice ?? '',
    City: p.city ?? '',
    Matches: p.formattedStats.matches,
    Runs: p.formattedStats.runs,
    BattingAvg: p.formattedStats.battingAvg,
    StrikeRate: p.formattedStats.strikeRate,
    Wickets: p.formattedStats.wickets,
    EconomyRate: p.formattedStats.economyRate,
  }));

  const ws = XLSX.utils.json_to_sheet(exportRows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Players');

  if (format === 'csv') {
    const csv = XLSX.utils.sheet_to_csv(ws);
    return {
      buffer: Buffer.from(csv, 'utf-8'),
      contentType: 'text/csv',
      filename: 'khelpalat-players.csv',
    };
  }

  const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
  return {
    buffer,
    contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    filename: 'khelpalat-players.xlsx',
  };
}
