import type { CookieOptions, RequestHandler, Response } from 'express';
import { env } from '../../config/env';
import * as authService from './auth.service';
import type { LoginInput, RegisterInput } from './auth.schemas';

const UNIT_MS: Record<string, number> = {
  s: 1000,
  m: 60 * 1000,
  h: 60 * 60 * 1000,
  d: 24 * 60 * 60 * 1000,
};

function parseDurationMs(ttl: string): number {
  const match = /^(\d+)([smhd])$/.exec(ttl.trim());
  if (!match) {
    throw new Error(`Invalid TTL format "${ttl}". Expected e.g. "15m" or "7d".`);
  }
  return Number(match[1]) * UNIT_MS[match[2]];
}

const baseCookieOptions: CookieOptions = {
  httpOnly: true,
  sameSite: env.COOKIE_SAMESITE,
  secure: env.NODE_ENV === 'production',
  path: '/',
};

function setAuthCookies(res: Response, accessToken: string, refreshToken: string) {
  res.cookie('access_token', accessToken, {
    ...baseCookieOptions,
    maxAge: parseDurationMs(env.JWT_ACCESS_TTL),
  });
  res.cookie('refresh_token', refreshToken, {
    ...baseCookieOptions,
    maxAge: parseDurationMs(env.JWT_REFRESH_TTL),
  });
}

function clearAuthCookies(res: Response) {
  res.clearCookie('access_token', baseCookieOptions);
  res.clearCookie('refresh_token', baseCookieOptions);
}

export const registerHandler: RequestHandler = async (req, res) => {
  const { user, accessToken, refreshToken } = await authService.registerUser(
    req.body as RegisterInput
  );
  setAuthCookies(res, accessToken, refreshToken);
  res.status(201).json({ data: user });
};

export const loginHandler: RequestHandler = async (req, res) => {
  const { user, accessToken, refreshToken } = await authService.loginUser(req.body as LoginInput);
  setAuthCookies(res, accessToken, refreshToken);
  res.status(200).json({ data: user });
};

export const refreshHandler: RequestHandler = async (req, res) => {
  const { user, accessToken, refreshToken } = await authService.refreshSession(
    req.cookies?.refresh_token as string | undefined
  );
  setAuthCookies(res, accessToken, refreshToken);
  res.status(200).json({ data: user });
};

export const logoutHandler: RequestHandler = (_req, res) => {
  clearAuthCookies(res);
  res.status(204).send();
};

export const meHandler: RequestHandler = async (req, res) => {
  const user = await authService.getCurrentUser(req.user!.id);
  res.status(200).json({ data: user });
};

