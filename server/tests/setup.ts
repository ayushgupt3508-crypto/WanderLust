import { afterAll } from 'vitest';
import { prisma } from '../src/db/prisma';

afterAll(async () => {
  await prisma.$disconnect();
});

