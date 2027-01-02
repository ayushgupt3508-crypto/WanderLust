import { Role } from '@prisma/client';
import request from 'supertest';
import { beforeAll, describe, expect, test } from 'vitest';
import { app } from '../../src/app';
import { createUser, loginAs, resetDatabase } from '../helpers';

describe('Auth endpoints', () => {
  beforeAll(async () => {
    await resetDatabase();
  });

  test('register creates CUSTOMER (ignores client role), sets cookies, hides passwordHash', async () => {
    const res = await request(app).post('/api/v1/auth/register').send({
      name: 'Riya Patel',
      email: 'RIYA@Example.com',
      password: 'Password@123',
      role: 'ADMIN',
    });

    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({
      name: 'Riya Patel',
      email: 'riya@example.com',
      role: 'CUSTOMER',
    });
    expect(res.body.data.passwordHash).toBeUndefined();

    const cookies = res.headers['set-cookie'] as unknown as string[];
    expect(cookies.some((c) => c.startsWith('access_token='))).toBe(true);
    expect(cookies.some((c) => c.startsWith('refresh_token='))).toBe(true);
  });

  test('duplicate email returns 409 EMAIL_TAKEN', async () => {
    const res = await request(app).post('/api/v1/auth/register').send({
      name: 'Riya Two',
      email: 'riya@example.com',
      password: 'Password@123',
    });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('EMAIL_TAKEN');
  });

  test('login unknown email and wrong password return identical 401 INVALID_CREDENTIALS', async () => {
    const unknownRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'nobody@example.com', password: 'Password@123' });

    const wrongPwdRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'riya@example.com', password: 'WrongPassword!' });

    expect(unknownRes.status).toBe(401);
    expect(wrongPwdRes.status).toBe(401);
    expect(unknownRes.body).toEqual(wrongPwdRes.body);
    expect(unknownRes.body.error.code).toBe('INVALID_CREDENTIALS');
  });

  test('/auth/me works with cookie and fails with 401 without cookie', async () => {
    const unauth = await request(app).get('/api/v1/auth/me');
    expect(unauth.status).toBe(401);
    expect(unauth.body.error.code).toBe('UNAUTHENTICATED');

    const { user, password } = await createUser(Role.CUSTOMER);
    const agent = await loginAs(user, password);

    const meRes = await agent.get('/api/v1/auth/me');
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.id).toBe(user.id);
    expect(meRes.body.data.passwordHash).toBeUndefined();
  });

  test('role guard blocks CUSTOMER with 403 and allows ADMIN', async () => {
    const { user: cust, password: custPwd } = await createUser(Role.CUSTOMER);
    const custAgent = await loginAs(cust, custPwd);
    const custAdminRes = await custAgent.get('/api/v1/admin/stats');
    expect(custAdminRes.status).toBe(403);
    expect(custAdminRes.body.error.code).toBe('FORBIDDEN');

    const { user: admin, password: adminPwd } = await createUser(Role.ADMIN);
    const adminAgent = await loginAs(admin, adminPwd);
    const adminRes = await adminAgent.get('/api/v1/admin/stats');
    expect(adminRes.status).toBe(200);
  });

  test('refresh rotates cookies and logout clears them', async () => {
    const { user, password } = await createUser(Role.CUSTOMER);
    const agent = await loginAs(user, password);

    const refreshRes = await agent.post('/api/v1/auth/refresh');
    expect(refreshRes.status).toBe(200);
    expect(refreshRes.body.data.id).toBe(user.id);

    const logoutRes = await agent.post('/api/v1/auth/logout');
    expect(logoutRes.status).toBe(204);

    const afterLogout = await agent.get('/api/v1/auth/me');
    expect(afterLogout.status).toBe(401);
  });

  test('rate limits /auth/login after 10 attempts with 429 RATE_LIMITED', async () => {
    let lastStatus = 0;
    let lastCode = '';

    for (let i = 0; i < 12; i++) {
      const res = await request(app)
        .post('/api/v1/auth/login')
        .send({ email: 'ratelimit@example.com', password: 'wrong' });
      lastStatus = res.status;
      lastCode = res.body?.error?.code ?? '';
      if (lastStatus === 429) break;
    }

    expect(lastStatus).toBe(429);
    expect(lastCode).toBe('RATE_LIMITED');
  });
});

