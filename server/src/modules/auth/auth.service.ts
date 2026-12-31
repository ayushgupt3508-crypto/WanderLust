import { Prisma, Role, type User } from '@prisma/client';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { env } from '../../config/env';
import { prisma } from '../../db/prisma';
import { AppError } from '../../utils/AppError';
import type { LoginInput, RegisterInput } from './auth.schemas';

const BCRYPT_COST = 12;

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: Role;
}

export function toPublicUser(user: User): PublicUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role,
  };
}

interface RefreshTokenPayload {
  sub: string;
  role: Role;
  type: 'refresh';
}

function signTokens(user: { id: string; role: Role }) {
  const accessToken = jwt.sign({ sub: user.id, role: user.role }, env.JWT_ACCESS_SECRET, {
    expiresIn: env.JWT_ACCESS_TTL as jwt.SignOptions['expiresIn'],
  });

  const refreshToken = jwt.sign(
    { sub: user.id, role: user.role, type: 'refresh' },
    env.JWT_REFRESH_SECRET,
    {
      expiresIn: env.JWT_REFRESH_TTL as jwt.SignOptions['expiresIn'],
    }
  );

  return { accessToken, refreshToken };
}

export async function registerUser(input: RegisterInput) {
  const existing = await prisma.user.findUnique({ where: { email: input.email } });
  if (existing) {
    throw new AppError(409, 'EMAIL_TAKEN', 'An account with this email already exists');
  }

  const passwordHash = await bcrypt.hash(input.password, BCRYPT_COST);

  try {
    const user = await prisma.user.create({
      data: {
        name: input.name,
        email: input.email,
        passwordHash,
        phone: input.phone ?? null,
        role: Role.CUSTOMER,
      },
    });

    const tokens = signTokens(user);
    return { user: toPublicUser(user), ...tokens };
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      throw new AppError(409, 'EMAIL_TAKEN', 'An account with this email already exists');
    }
    throw err;
  }
}

export async function loginUser(input: LoginInput) {
  const user = await prisma.user.findUnique({ where: { email: input.email } });

  if (!user) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
  }

  const isValid = await bcrypt.compare(input.password, user.passwordHash);
  if (!isValid) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
  }

  const tokens = signTokens(user);
  return { user: toPublicUser(user), ...tokens };
}

export async function refreshSession(refreshToken?: string) {
  if (!refreshToken) {
    throw new AppError(401, 'UNAUTHENTICATED', 'Refresh token is missing');
  }

  let decoded: RefreshTokenPayload;
  try {
    decoded = jwt.verify(refreshToken, env.JWT_REFRESH_SECRET) as RefreshTokenPayload;
  } catch {
    throw new AppError(401, 'UNAUTHENTICATED', 'Invalid or expired refresh token');
  }

  if (!decoded.sub || decoded.type !== 'refresh') {
    throw new AppError(401, 'UNAUTHENTICATED', 'Invalid refresh token');
  }

  const user = await prisma.user.findUnique({ where: { id: decoded.sub } });
  if (!user) {
    throw new AppError(401, 'UNAUTHENTICATED', 'User no longer exists');
  }

  const tokens = signTokens(user);
  return { user: toPublicUser(user), ...tokens };
}

export async function getCurrentUser(userId: string) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) {
    throw new AppError(401, 'UNAUTHENTICATED', 'User no longer exists');
  }
  return toPublicUser(user);
}

