import { BookingStatus, Role } from '@prisma/client';
import { beforeAll, describe, expect, test } from 'vitest';
import { addDays, todayInBusinessTimezone } from '../../src/utils/dates';
import { createBooking, createUser, createVehicle, loginAs, resetDatabase } from '../helpers';

describe('Booking lifecycle & admin stats', () => {
  beforeAll(async () => {
    await resetDatabase();
  });

  test('ownership: another customer gets 404 (not 403) on GET and cancel', async () => {
    const { user: owner, password: ownerPwd } = await createUser(Role.CUSTOMER);
    const { user: intruder, password: intruderPwd } = await createUser(Role.CUSTOMER);
    const ownerAgent = await loginAs(owner, ownerPwd);
    const intruderAgent = await loginAs(intruder, intruderPwd);
    const vehicle = await createVehicle();
    const booking = await createBooking(owner.id, vehicle.id);

    const ownerGet = await ownerAgent.get(`/api/v1/bookings/${booking.id}`);
    expect(ownerGet.status).toBe(200);

    const intruderGet = await intruderAgent.get(`/api/v1/bookings/${booking.id}`);
    expect(intruderGet.status).toBe(404);
    expect(intruderGet.body.error.code).toBe('NOT_FOUND');

    const intruderCancel = await intruderAgent.patch(`/api/v1/bookings/${booking.id}/cancel`);
    expect(intruderCancel.status).toBe(404);
  });

  test('allowed lifecycle PENDING -> CONFIRMED -> ACTIVE -> COMPLETED and forbidden transitions', async () => {
    const today = todayInBusinessTimezone();
    const { user: cust, password: custPwd } = await createUser(Role.CUSTOMER);
    const { user: admin, password: adminPwd } = await createUser(Role.ADMIN);
    const custAgent = await loginAs(cust, custPwd);
    const adminAgent = await loginAs(admin, adminPwd);
    const vehicle = await createVehicle();

    const booking = await createBooking(cust.id, vehicle.id, {
      startDate: addDays(today, 2),
      endDate: addDays(today, 3),
    });

    // Cannot jump straight from PENDING -> ACTIVE
    const jump = await adminAgent
      .patch(`/api/v1/admin/bookings/${booking.id}/status`)
      .send({ status: 'ACTIVE' });
    expect(jump.status).toBe(409);
    expect(jump.body.error.code).toBe('INVALID_STATUS_TRANSITION');

    const confirm = await adminAgent
      .patch(`/api/v1/admin/bookings/${booking.id}/status`)
      .send({ status: 'CONFIRMED' });
    expect(confirm.status).toBe(200);
    expect(confirm.body.data.status).toBe('CONFIRMED');

    const activate = await adminAgent
      .patch(`/api/v1/admin/bookings/${booking.id}/status`)
      .send({ status: 'ACTIVE' });
    expect(activate.status).toBe(200);
    expect(activate.body.data.status).toBe('ACTIVE');

    // Customer cannot cancel an ACTIVE booking
    const cancelActive = await custAgent.patch(`/api/v1/bookings/${booking.id}/cancel`);
    expect(cancelActive.status).toBe(409);
    expect(cancelActive.body.error.code).toBe('INVALID_STATUS_TRANSITION');

    const complete = await adminAgent
      .patch(`/api/v1/admin/bookings/${booking.id}/status`)
      .send({ status: 'COMPLETED' });
    expect(complete.status).toBe(200);
    expect(complete.body.data.status).toBe('COMPLETED');

    // Terminal state rejects further moves
    const afterComplete = await adminAgent
      .patch(`/api/v1/admin/bookings/${booking.id}/status`)
      .send({ status: 'CANCELLED' });
    expect(afterComplete.status).toBe(409);
  });

  test('owner can cancel PENDING booking and /admin/stats returns zero-filled counts & upcomingPickups', async () => {
    const today = todayInBusinessTimezone();
    const { user: cust, password: custPwd } = await createUser(Role.CUSTOMER);
    const { user: admin, password: adminPwd } = await createUser(Role.ADMIN);
    const custAgent = await loginAs(cust, custPwd);
    const adminAgent = await loginAs(admin, adminPwd);
    const vehicle = await createVehicle();

    const pending = await createBooking(cust.id, vehicle.id, {
      startDate: addDays(today, 10),
      endDate: addDays(today, 11),
      status: BookingStatus.PENDING,
    });
    const cancelRes = await custAgent.patch(`/api/v1/bookings/${pending.id}/cancel`);
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.data.status).toBe('CANCELLED');

    await createBooking(cust.id, vehicle.id, {
      startDate: addDays(today, 1),
      endDate: addDays(today, 2),
      status: BookingStatus.CONFIRMED,
    });

    const statsRes = await adminAgent.get('/api/v1/admin/stats');
    expect(statsRes.status).toBe(200);
    expect(statsRes.body.data.vehicles.total).toBeGreaterThanOrEqual(1);
    expect(statsRes.body.data.bookings).toMatchObject({
      cancelled: expect.any(Number),
      confirmed: expect.any(Number),
      pending: expect.any(Number),
      active: expect.any(Number),
      completed: expect.any(Number),
    });
    expect(statsRes.body.data.upcomingPickups.length).toBeGreaterThanOrEqual(1);
  });
});

