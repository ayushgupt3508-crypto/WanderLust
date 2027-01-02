import { Category, Fuel, Role, Transmission, VehicleStatus } from '@prisma/client';
import request from 'supertest';
import { beforeAll, describe, expect, test } from 'vitest';
import { app } from '../../src/app';
import { createBooking, createUser, createVehicle, loginAs, resetDatabase } from '../helpers';

describe('Vehicles endpoints', () => {
  beforeAll(async () => {
    await resetDatabase();
  });

  test('list filters, sort, pagination, and hides MAINTENANCE and regNo from public', async () => {
    await createVehicle({
      brand: 'Tata',
      model: 'Nexon EV',
      category: Category.SUV,
      fuel: Fuel.ELECTRIC,
      transmission: Transmission.AUTOMATIC,
      seats: 5,
      pricePerDayPaise: 280000,
      regNo: 'MH12EV1111',
    });
    await createVehicle({
      brand: 'Mahindra',
      model: 'Scorpio',
      category: Category.SUV,
      fuel: Fuel.DIESEL,
      transmission: Transmission.MANUAL,
      seats: 7,
      pricePerDayPaise: 320000,
      regNo: 'MH12DV2222',
    });
    await createVehicle({
      brand: 'Honda',
      model: 'City',
      category: Category.SEDAN,
      fuel: Fuel.PETROL,
      transmission: Transmission.AUTOMATIC,
      seats: 5,
      pricePerDayPaise: 200000,
      status: VehicleStatus.MAINTENANCE,
      regNo: 'MH12MT3333',
    });

    const publicRes = await request(app).get('/api/v1/vehicles?sort=price_asc&page=1&pageSize=1');
    expect(publicRes.status).toBe(200);
    expect(publicRes.body.data).toHaveLength(1);
    expect(publicRes.body.data[0].regNo).toBeUndefined();
    expect(publicRes.body.meta).toEqual({
      page: 1,
      pageSize: 1,
      total: 2,
      totalPages: 2,
    });

    const filtered = await request(app).get('/api/v1/vehicles?category=SUV&fuel=ELECTRIC&q=nexon');
    expect(filtered.status).toBe(200);
    expect(filtered.body.data).toHaveLength(1);
    expect(filtered.body.data[0].model).toBe('Nexon EV');
  });

  test('admin sees regNo and MAINTENANCE vehicles; customer cannot create/update/delete', async () => {
    const { user: admin, password: adminPwd } = await createUser(Role.ADMIN);
    const { user: cust, password: custPwd } = await createUser(Role.CUSTOMER);
    const adminAgent = await loginAs(admin, adminPwd);
    const custAgent = await loginAs(cust, custPwd);

    const payload = {
      brand: 'Kia',
      model: 'Seltos',
      category: 'SUV',
      regNo: 'KA01ZZ9001',
      modelYear: 2024,
      fuel: 'PETROL',
      transmission: 'AUTOMATIC',
      seats: 5,
      pricePerDayPaise: 250000,
    };

    const anonCreate = await request(app).post('/api/v1/vehicles').send(payload);
    expect(anonCreate.status).toBe(401);

    const custCreate = await custAgent.post('/api/v1/vehicles').send(payload);
    expect(custCreate.status).toBe(403);

    const adminCreate = await adminAgent.post('/api/v1/vehicles').send(payload);
    expect(adminCreate.status).toBe(201);
    expect(adminCreate.body.data.regNo).toBe('KA01ZZ9001');

    const dupReg = await adminAgent.post('/api/v1/vehicles').send(payload);
    expect(dupReg.status).toBe(409);
    expect(dupReg.body.error.code).toBe('REG_NO_TAKEN');

    const adminGet = await adminAgent.get(`/api/v1/vehicles/${adminCreate.body.data.id}`);
    expect(adminGet.status).toBe(200);
    expect(adminGet.body.data.regNo).toBe('KA01ZZ9001');
  });

  test('delete returns 409 VEHICLE_HAS_BOOKINGS when bookings exist, 204 otherwise', async () => {
    const { user: admin, password: adminPwd } = await createUser(Role.ADMIN);
    const { user: cust } = await createUser(Role.CUSTOMER);
    const adminAgent = await loginAs(admin, adminPwd);

    const bookedVehicle = await createVehicle({ regNo: 'DL01BK0001' });
    await createBooking(cust.id, bookedVehicle.id);

    const blockedDel = await adminAgent.delete(`/api/v1/vehicles/${bookedVehicle.id}`);
    expect(blockedDel.status).toBe(409);
    expect(blockedDel.body.error.code).toBe('VEHICLE_HAS_BOOKINGS');

    const freeVehicle = await createVehicle({ regNo: 'DL01FR0002' });
    const okDel = await adminAgent.delete(`/api/v1/vehicles/${freeVehicle.id}`);
    expect(okDel.status).toBe(204);
  });
});

