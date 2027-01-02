import type { BookingStatus, Role } from '@prisma/client';
import { AppError } from '../../utils/AppError';

export const ALLOWED_TRANSITIONS: Record<BookingStatus, readonly BookingStatus[]> = {
  PENDING: ['CONFIRMED', 'CANCELLED'],
  CONFIRMED: ['ACTIVE', 'CANCELLED'],
  ACTIVE: ['COMPLETED'],
  COMPLETED: [],
  CANCELLED: [],
};

const TRANSITION_ROLES: Record<BookingStatus, Partial<Record<BookingStatus, readonly Role[]>>> = {
  PENDING: {
    CONFIRMED: ['ADMIN'],
    CANCELLED: ['CUSTOMER', 'ADMIN'],
  },
  CONFIRMED: {
    ACTIVE: ['ADMIN'],
    CANCELLED: ['CUSTOMER', 'ADMIN'],
  },
  ACTIVE: {
    COMPLETED: ['ADMIN'],
  },
  COMPLETED: {},
  CANCELLED: {},
};

export function canTransition(from: BookingStatus, to: BookingStatus, role?: Role): boolean {
  if (!ALLOWED_TRANSITIONS[from].includes(to)) {
    return false;
  }
  if (role === undefined) {
    return true;
  }
  return TRANSITION_ROLES[from][to]?.includes(role) ?? false;
}

export function assertTransition(from: BookingStatus, to: BookingStatus, role?: Role): void {
  if (!ALLOWED_TRANSITIONS[from].includes(to)) {
    throw new AppError(
      409,
      'INVALID_STATUS_TRANSITION',
      `Cannot transition booking from ${from} to ${to}`
    );
  }
  if (role !== undefined && !TRANSITION_ROLES[from][to]?.includes(role)) {
    throw new AppError(
      403,
      'FORBIDDEN',
      `Role ${role} is not permitted to transition booking from ${from} to ${to}`
    );
  }
}

