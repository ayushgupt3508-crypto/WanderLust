import { Router } from 'express';
import { prisma } from '../db/prisma';

export const healthRouter = Router();

healthRouter.get('/', async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.status(200).json({ data: { status: 'ok', db: 'up' } });
  } catch {
    res.status(503).json({ data: { status: 'degraded', db: 'down' } });
  }
});
