import request from 'supertest';
import { describe, expect, test } from 'vitest';
import { app } from '../../src/app';

describe('GET /api/v1/health', () => {
  test('returns ok and db up', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      data: { status: 'ok', db: 'up' },
    });
  });
});

