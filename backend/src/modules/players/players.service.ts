import { PlayerStatus, Prisma } from "@prisma/client";
import { prisma } from "../../config/prisma";
import { serializeJson } from "../../utils/serialize";
import { CreatePlayerInput } from "./players.validation";

export async function createPlayer(leagueId: string, input: CreatePlayerInput) {
  const player = await prisma.player.create({
    data: {
      leagueId,
      name: input.name,
      category: input.category,
      role: input.role,
      basePrice: BigInt(input.basePrice),
      statistics: input.statistics as Prisma.InputJsonValue | undefined,
      imageUrl: input.imageUrl ? input.imageUrl : null,
      status: PlayerStatus.AVAILABLE,
    },
  });

  return serializeJson(player);
}

export async function bulkCreatePlayers(
  leagueId: string,
  players: CreatePlayerInput[]
) {
  const created = await prisma.$transaction(
    players.map((p) =>
      prisma.player.create({
        data: {
          leagueId,
          name: p.name,
          category: p.category,
          role: p.role,
          basePrice: BigInt(p.basePrice),
          statistics: p.statistics as Prisma.InputJsonValue | undefined,
          imageUrl: p.imageUrl ? p.imageUrl : null,
          status: PlayerStatus.AVAILABLE,
        },
      })
    )
  );

  return {
    count: created.length,
    players: serializeJson(created),
  };
}
