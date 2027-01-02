import { BookingStatus, Role } from '@prisma/client';
import { describe, expect, test } from 'vitest';
import { AppError } from '../src/utils/AppError';
import { assertTransition, canTransition } from '../src/modules/bookings/bookingStatus';

describe('bookingStatus state machine', () => {
  test.each([
    { from: BookingStatus.PENDING, to: BookingStatus.CONFIRMED, role: Role.ADMIN },
    { from: BookingStatus.PENDING, to: BookingStatus.CANCELLED, role: Role.ADMIN },
    { from: BookingStatus.PENDING, to: BookingStatus.CANCELLED, role: Role.CUSTOMER },
    { from: BookingStatus.CONFIRMED, to: BookingStatus.ACTIVE, role: Role.ADMIN },
    { from: BookingStatus.CONFIRMED, to: BookingStatus.CANCELLED, role: Role.ADMIN },
    { from: BookingStatus.CONFIRMED, to: BookingStatus.CANCELLED, role: Role.CUSTOMER },
    { from: BookingStatus.ACTIVE, to: BookingStatus.COMPLETED, role: Role.ADMIN },
  ])('allows $from -> $to for $role', ({ from, to, role }) => {
    expect(canTransition(from, to, role)).toBe(true);
    expect(() => assertTransition(from, to, role)).not.toThrow();
  });

  test.each([
    { from: BookingStatus.PENDING, to: BookingStatus.ACTIVE },
    { from: BookingStatus.PENDING, to: BookingStatus.COMPLETED },
    { from: BookingStatus.CONFIRMED, to: BookingStatus.PENDING },
    { from: BookingStatus.CONFIRMED, to: BookingStatus.COMPLETED },
    { from: BookingStatus.ACTIVE, to: BookingStatus.PENDING },
    { from: BookingStatus.ACTIVE, to: BookingStatus.CONFIRMED },
    { from: BookingStatus.ACTIVE, to: BookingStatus.CANCELLED },
    { from: BookingStatus.COMPLETED, to: BookingStatus.CANCELLED },
    { from: BookingStatus.COMPLETED, to: BookingStatus.ACTIVE },
    { from: BookingStatus.CANCELLED, to: BookingStatus.PENDING },
    { from: BookingStatus.CANCELLED, to: BookingStatus.CONFIRMED },
  ])('rejects $from -> $to with 409 INVALID_STATUS_TRANSITION', ({ from, to }) => {
    expect(canTransition(from, to)).toBe(false);
    try {
      assertTransition(from, to);
      expect.unreachable('Expected assertTransition to throw');
    } catch (err) {
      expect(err).toBeInstanceOf(AppError);
      expect((err as AppError).status).toBe(409);
      expect((err as AppError).code).toBe('INVALID_STATUS_TRANSITION');
    }
  });

  test.each([
    { from: BookingStatus.PENDING, to: BookingStatus.CONFIRMED, role: Role.CUSTOMER },
    { from: BookingStatus.CONFIRMED, to: BookingStatus.ACTIVE, role: Role.CUSTOMER },
    { from: BookingStatus.ACTIVE, to: BookingStatus.COMPLETED, role: Role.CUSTOMER },
  ])('blocks CUSTOMER from $from -> $to with 403 FORBIDDEN', ({ from, to, role }) => {
    expect(canTransition(from, to, role)).toBe(false);
    try {
      assertTransition(from, to, role);
      expect.unreachable('Expected assertTransition to throw');
    } catch (err) {
      expect(err).toBeInstanceOf(AppError);
      expect((err as AppError).status).toBe(403);
      expect((err as AppError).code).toBe('FORBIDDEN');
    }
  });
});

