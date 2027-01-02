import { BookingStatus, Role } from '@prisma/client';
import request from 'supertest';
import { beforeAll, describe, expect, test } from 'vitest';
import { app } from '../../src/app';
import { addDays, todayInBusinessTimezone } from '../../src/utils/dates';
import { createBooking, createUser, createVehicle, loginAs, resetDatabase } from '../helpers';

describe('Availability & Booking Creation', () => {
  beforeAll(async () => {
    await resetDatabase();
  });

  test('availability calculates days and totalAmountPaise, rejects past dates', async () => {
    const today = todayInBusinessTimezone();
    const start = addDays(today, 2);
    const end = addDays(today, 4); // 3 days inclusive
    const vehicle = await createVehicle({ pricePerDayPaise: 140000 });

    const avail = await request(app).get(
      `/api/v1/vehicles/${vehicle.id}/availability?startDate=${start}&endDate=${end}`
    );
    expect(avail.status).toBe(200);
    expect(avail.body.data).toEqual({
      available: true,
      days: 3,
      totalAmountPaise: 420000,
    });

    const pastStart = addDays(today, -2);
    const pastRes = await request(app).get(
      `/api/v1/vehicles/${vehicle.id}/availability?startDate=${pastStart}&endDate=${today}`
    );
    expect(pastRes.status).toBe(400);
    expect(pastRes.body.error.code).toBe('VALIDATION_ERROR');
  });

  test('booking creation computes server price, rejects overlap, allows adjacent & cancelled dates', async () => {
    const today = todayInBusinessTimezone();
    const { user: cust, password: custPwd } = await createUser(Role.CUSTOMER);
    const custAgent = await loginAs(cust, custPwd);
    const vehicle = await createVehicle({ pricePerDayPaise: 200000 });

    const s1 = addDays(today, 10);
    const e1 = addDays(today, 12);

    // Client sends tampered totalAmountPaise: 1 — server must ignore it.
    const created = await custAgent.post('/api/v1/bookings').send({
      vehicleId: vehicle.id,
      startDate: s1,
      endDate: e1,
      totalAmountPaise: 1,
    });
    expect(created.status).toBe(201);
    expect(created.body.data.status).toBe('PENDING');
    expect(created.body.data.days).toBe(3);
    expect(created.body.data.totalAmountPaise).toBe(600000);

    // Overlap rejected
    const overlap = await custAgent.post('/api/v1/bookings').send({
      vehicleId: vehicle.id,
      startDate: e1,
      endDate: addDays(today, 14),
    });
    expect(overlap.status).toBe(409);
    expect(overlap.body.error.code).toBe('VEHICLE_UNAVAILABLE');

    // Adjacent next day accepted
    const adjacent = await custAgent.post('/api/v1/bookings').send({
      vehicleId: vehicle.id,
      startDate: addDays(today, 13),
      endDate: addDays(today, 14),
    });
    expect(adjacent.status).toBe(201);

    // Cancelled booking frees dates
    const s3 = addDays(today, 20);
    const e3 = addDays(today, 21);
    await createBooking(cust.id, vehicle.id, {
      startDate: s3,
      endDate: e3,
      status: BookingStatus.CANCELLED,
    });
    const rebook = await custAgent.post('/api/v1/bookings').send({
      vehicleId: vehicle.id,
      startDate: s3,
      endDate: e3,
    });
    expect(rebook.status).toBe(201);
  });

  test('CONCURRENCY: parallel POST /bookings for same vehicle & dates yields exactly one 201 and one 409', async () => {
    const today = todayInBusinessTimezone();
    const { user: custA, password: pwdA } = await createUser(Role.CUSTOMER);
    const { user: custB, password: pwdB } = await createUser(Role.CUSTOMER);
    const agentA = await loginAs(custA, pwdA);
    const agentB = await loginAs(custB, pwdB);
    const vehicle = await createVehicle({ pricePerDayPaise: 150000 });

    const startDate = addDays(today, 25);
    const endDate = addDays(today, 27);

    const [resA, resB] = await Promise.all([
      agentA.post('/api/v1/bookings').send({ vehicleId: vehicle.id, startDate, endDate }),
      agentB.post('/api/v1/bookings').send({ vehicleId: vehicle.id, startDate, endDate }),
    ]);

    const statuses = [resA.status, resB.status].sort((a, b) => a - b);
    expect(statuses).toEqual([201, 409]);
  });
});

