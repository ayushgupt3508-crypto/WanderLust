import { BookingStatus, VehicleStatus, type Prisma } from '@prisma/client';
import { prisma } from '../db/prisma';
import { AppError } from '../utils/AppError';
import { daysInclusive, parseCalendarDate } from '../utils/dates';

export const BLOCKING_BOOKING_STATUSES: BookingStatus[] = [
  BookingStatus.PENDING,
  BookingStatus.CONFIRMED,
  BookingStatus.ACTIVE,
];

/**
 * Prisma filter matching vehicles that are AVAILABLE and have no blocking booking
 * overlapping the inclusive [startDate, endDate] window (compiles to SQL NOT EXISTS).
 */
export function buildAvailableForDatesWhere(
  startDate: Date,
  endDate: Date
): Prisma.VehicleWhereInput {
  return {
    status: VehicleStatus.AVAILABLE,
    bookings: {
      none: {
        status: { in: BLOCKING_BOOKING_STATUSES },
        startDate: { lte: endDate },
        endDate: { gte: startDate },
      },
    },
  };
}

export async function checkVehicleAvailability(
  vehicleId: string,
  startDateStr: string,
  endDateStr: string
) {
  const vehicle = await prisma.vehicle.findUnique({
    where: { id: vehicleId },
    select: { id: true, status: true, pricePerDayPaise: true },
  });

  if (!vehicle) {
    throw new AppError(404, 'NOT_FOUND', 'Vehicle not found');
  }

  const days = daysInclusive(startDateStr, endDateStr);
  const totalAmountPaise = days * vehicle.pricePerDayPaise;

  if (vehicle.status !== VehicleStatus.AVAILABLE) {
    return { available: false, days, totalAmountPaise };
  }

  const startDate = parseCalendarDate(startDateStr);
  const endDate = parseCalendarDate(endDateStr);

  const conflict = await prisma.booking.findFirst({
    where: {
      vehicleId,
      status: { in: BLOCKING_BOOKING_STATUSES },
      startDate: { lte: endDate },
      endDate: { gte: startDate },
    },
    select: { id: true },
  });

  return {
    available: conflict === null,
    days,
    totalAmountPaise,
  };
}

