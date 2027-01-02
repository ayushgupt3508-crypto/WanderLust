import type { Role } from '@prisma/client';
import type { RequestHandler } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { AppError } from '../utils/AppError';

interface AccessTokenPayload {
  sub: string;
  role: Role;
}

export const requireAuth: RequestHandler = (req, _res, next) => {
  const token = req.cookies?.access_token as string | undefined;

  if (!token) {
    throw new AppError(401, 'UNAUTHENTICATED', 'Authentication required');
  }

  try {
    const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET) as AccessTokenPayload;
    if (!decoded.sub || !decoded.role) {
      throw new AppError(401, 'UNAUTHENTICATED', 'Invalid authentication token');
    }
    req.user = { id: decoded.sub, role: decoded.role };
    next();
  } catch (err) {
    if (err instanceof AppError) {
      throw err;
    }
    throw new AppError(401, 'UNAUTHENTICATED', 'Invalid or expired authentication token');
  }
};

// Attaches req.user when a valid access cookie is present; never fails for anonymous callers.
export const optionalAuth: RequestHandler = (req, _res, next) => {
  const token = req.cookies?.access_token as string | undefined;
  if (!token) {
    next();
    return;
  }

  try {
    const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET) as AccessTokenPayload;
    if (decoded.sub && decoded.role) {
      req.user = { id: decoded.sub, role: decoded.role };
    }
  } catch {
    // Ignore invalid/expired tokens on public routes so callers fall back to guest access.
  }

  next();
};

export function requireRole(...roles: Role[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.user) {
      throw new AppError(401, 'UNAUTHENTICATED', 'Authentication required');
    }
    if (!roles.includes(req.user.role)) {
      throw new AppError(403, 'FORBIDDEN', 'You do not have permission to perform this action');
    }
    next();
  };
}

