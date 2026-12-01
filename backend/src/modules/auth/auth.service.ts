import bcrypt from 'bcryptjs';
import { PlatformRole } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { signUserToken } from '../../middleware/auth.middleware';
import { AppError, ConflictError, UnauthorizedError } from '../../utils/errors';

const SAFE_USER_SELECT = {
  id: true,
  email: true,
  name: true,
  phone: true,
  avatarUrl: true,
  platformRole: true,
  isActive: true,
  createdAt: true,
};

export async function registerUser(input: {
  name: string;
  email: string;
  password: string;
  phone?: string;
}) {
  const email = input.email.trim().toLowerCase();
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    throw new ConflictError('An account with this email already exists');
  }

  const passwordHash = await bcrypt.hash(input.password, 12);
  const user = await prisma.user.create({
    data: {
      email,
      name: input.name.trim(),
      phone: input.phone?.trim() || null,
      passwordHash,
      platformRole: PlatformRole.USER,
    },
    select: SAFE_USER_SELECT,
  });

  const token = signUserToken({ sub: user.id, platformRole: user.platformRole });
  return { user, token };
}

export async function loginUser(input: { email: string; password: string }) {
  const email = input.email.trim().toLowerCase();
  const user = await prisma.user.findUnique({ where: { email } });

  if (!user || !user.isActive) {
    throw new UnauthorizedError('Invalid email or password');
  }

  const valid = await bcrypt.compare(input.password, user.passwordHash);
  if (!valid) {
    throw new UnauthorizedError('Invalid email or password');
  }

  const token = signUserToken({ sub: user.id, platformRole: user.platformRole });
  return {
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      phone: user.phone,
      avatarUrl: user.avatarUrl,
      platformRole: user.platformRole,
      isActive: user.isActive,
      createdAt: user.createdAt,
    },
    token,
  };
}

export async function getMyProfile(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      ...SAFE_USER_SELECT,
      leagueMemberships: {
        where: { status: 'ACTIVE' },
        include: {
          league: {
            select: {
              id: true,
              name: true,
              slug: true,
              season: true,
              city: true,
              status: true,
              isActive: true,
              logoUrl: true,
            },
          },
          team: {
            select: {
              id: true,
              name: true,
              shortCode: true,
              primaryColor: true,
              secondaryColor: true,
              remainingPurse: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      },
    },
  });

  if (!user) {
    throw new UnauthorizedError('User not found');
  }
  return user;
}

export async function updateMyProfile(
  userId: string,
  input: { name?: string; phone?: string | null; avatarUrl?: string | null }
) {
  return prisma.user.update({
    where: { id: userId },
    data: {
      ...(input.name !== undefined ? { name: input.name.trim() } : {}),
      ...(input.phone !== undefined ? { phone: input.phone?.trim() || null } : {}),
      ...(input.avatarUrl !== undefined ? { avatarUrl: input.avatarUrl || null } : {}),
    },
    select: SAFE_USER_SELECT,
  });
}

export async function changeMyPassword(
  userId: string,
  input: { currentPassword: string; newPassword: string }
) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) {
    throw new UnauthorizedError('User not found');
  }

  const valid = await bcrypt.compare(input.currentPassword, user.passwordHash);
  if (!valid) {
    throw new AppError('Current password is incorrect', 400, 'INVALID_PASSWORD');
  }

  const passwordHash = await bcrypt.hash(input.newPassword, 12);
  await prisma.user.update({
    where: { id: userId },
    data: { passwordHash },
  });
}
