import { Role } from '@prisma/client';
import request from 'supertest';
import { beforeAll, describe, expect, test, vi } from 'vitest';

const { mockSignRequest, mockDestroy } = vi.hoisted(() => ({
  mockSignRequest: vi.fn(() => 'mocked-cloudinary-signature'),
  mockDestroy: vi.fn(async () => ({ result: 'ok' })),
}));

vi.mock('../../src/config/cloudinary', () => ({
  VEHICLE_IMAGE_FOLDER: 'wanderlust/vehicles',
  cloudinary: {
    utils: { api_sign_request: mockSignRequest },
    uploader: { destroy: mockDestroy },
  },
}));

import { app } from '../../src/app';
import { env } from '../../src/config/env';
import { createUser, createVehicle, loginAs, resetDatabase } from '../helpers';

describe('Uploads and vehicle images (mocked Cloudinary)', () => {
  beforeAll(async () => {
    await resetDatabase();
  });

  test('POST /uploads/sign is admin-only and never leaks apiSecret', async () => {
    const anonRes = await request(app).post('/api/v1/uploads/sign');
    expect(anonRes.status).toBe(401);

    const { user: cust, password: custPwd } = await createUser(Role.CUSTOMER);
    const custAgent = await loginAs(cust, custPwd);
    const custRes = await custAgent.post('/api/v1/uploads/sign');
    expect(custRes.status).toBe(403);

    const { user: admin, password: adminPwd } = await createUser(Role.ADMIN);
    const adminAgent = await loginAs(admin, adminPwd);
    const signRes = await adminAgent.post('/api/v1/uploads/sign');

    expect(signRes.status).toBe(200);
    expect(signRes.body.data).toMatchObject({
      cloudName: env.CLOUDINARY_CLOUD_NAME,
      apiKey: env.CLOUDINARY_API_KEY,
      signature: 'mocked-cloudinary-signature',
      folder: 'wanderlust/vehicles',
    });
    expect(typeof signRes.body.data.timestamp).toBe('number');
    expect(JSON.stringify(signRes.body)).not.toContain(env.CLOUDINARY_API_SECRET);
  });

  test('POST and DELETE /vehicles/:id/images validate URL/publicId and destroy asset', async () => {
    const { user: admin, password: adminPwd } = await createUser(Role.ADMIN);
    const adminAgent = await loginAs(admin, adminPwd);
    const vehicle = await createVehicle();

    const badImg = await adminAgent.post(`/api/v1/vehicles/${vehicle.id}/images`).send({
      publicId: 'other-folder/car',
      url: 'https://evil.example.com/car.png',
    });
    expect(badImg.status).toBe(400);
    expect(badImg.body.error.code).toBe('VALIDATION_ERROR');

    const goodImg = await adminAgent.post(`/api/v1/vehicles/${vehicle.id}/images`).send({
      publicId: 'wanderlust/vehicles/test-car-1',
      url: `https://res.cloudinary.com/${env.CLOUDINARY_CLOUD_NAME}/image/upload/v1/wanderlust/vehicles/test-car-1.jpg`,
    });
    expect(goodImg.status).toBe(201);
    expect(goodImg.body.data.position).toBe(1);

    const delRes = await adminAgent.delete(
      `/api/v1/vehicles/${vehicle.id}/images/${goodImg.body.data.id}`
    );
    expect(delRes.status).toBe(204);
    expect(mockDestroy).toHaveBeenCalledWith('wanderlust/vehicles/test-car-1');
  });
});

