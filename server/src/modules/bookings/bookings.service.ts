import {
  BookingStatus,
  PaymentStatus,
  Prisma,
  VehicleStatus,
  type Booking,
  type Vehicle,
  type VehicleImage,
} from '@prisma/client';
import { prisma } from '../../db/prisma';
import { AppError } from '../../utils/AppError';
import { daysInclusive, formatCalendarDate, parseCalendarDate } from '../../utils/dates';
import { BLOCKING_BOOKING_STATUSES } from '../../services/availability.service';
import type { CreateBookingInput } from './bookings.schemas';

export type BookingWithVehicle = Booking & {
  vehicle: Vehicle & { images: VehicleImage[] };
};

export interface PublicBooking {
  id: string;
  vehicleId: string;
  vehicle: {
    id: string;
    brand: string;
    model: string;
    category: Vehicle['category'];
    image: string | null;
  };
  startDate: string;
  endDate: string;
  days: number;
  totalAmountPaise: number;
  status: Booking['status'];
  paymentStatus: Booking['paymentStatus'];
  createdAt: string;
}

export function toPublicBooking(booking: BookingWithVehicle): PublicBooking {
  const startDate = formatCalendarDate(booking.startDate);
  const endDate = formatCalendarDate(booking.endDate);

  return {
    id: booking.id,
    vehicleId: booking.vehicleId,
    vehicle: {
      id: booking.vehicle.id,
      brand: booking.vehicle.brand,
      model: booking.vehicle.model,
      category: booking.vehicle.category,
      image: booking.vehicle.images[0]?.url ?? null,
    },
    startDate,
    endDate,
    days: daysInclusive(startDate, endDate),
    totalAmountPaise: booking.totalAmountPaise,
    status: booking.status,
    paymentStatus: booking.paymentStatus,
    createdAt: booking.createdAt.toISOString(),
  };
}

/**
 * Detects PostgreSQL exclusion-constraint violations (SQLSTATE 23P01) across Prisma error shapes.
 */
function isExclusionConstraintError(err: unknown): boolean {
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    const meta = err.meta as Record<string, unknown> | undefined;
    if (err.code === 'P2004' && meta?.database_error_code === '23P01') {
      return true;
    }
    if (meta?.code === '23P01') {
      return true;
    }
  }

  const message = err instanceof Error ? err.message : String(err);
  return message.includes('23P01') || message.includes('booking_no_overlapping_active_dates');
}

export async function createBooking(userId: string, input: CreateBookingInput) {
  const startDate = parseCalendarDate(input.startDate);
  const endDate = parseCalendarDate(input.endDate);
  const days = daysInclusive(input.startDate, input.endDate);

  try {
    const booking = await prisma.$transaction(async (tx) => {
      const vehicle = await tx.vehicle.findUnique({
        where: { id: input.vehicleId },
      });

      if (!vehicle) {
        throw new AppError(404, 'NOT_FOUND', 'Vehicle not found');
      }

      if (vehicle.status !== VehicleStatus.AVAILABLE) {
        throw new AppError(409, 'VEHICLE_UNAVAILABLE', 'Vehicle is currently unavailable');
      }

      const conflict = await tx.booking.findFirst({
        where: {
          vehicleId: vehicle.id,
          status: { in: BLOCKING_BOOKING_STATUSES },
          startDate: { lte: endDate },
          endDate: { gte: startDate },
        },
        select: { id: true },
      });

      if (conflict) {
        throw new AppError(
          409,
          'VEHICLE_UNAVAILABLE',
          'Vehicle is already booked for the selected dates'
        );
      }

      const totalAmountPaise = days * vehicle.pricePerDayPaise;

      // PAYMENT-HOOK: payment will be created here in a later phase

      return tx.booking.create({
        data: {
          userId,
          vehicleId: vehicle.id,
          startDate,
          endDate,
          totalAmountPaise,
          status: BookingStatus.PENDING,
          paymentStatus: PaymentStatus.UNPAID,
        },
        include: {
          vehicle: {
            include: {
              images: { orderBy: { position: 'asc' }, take: 1 },
            },
          },
        },
      });
    });

    return toPublicBooking(booking);
  } catch (err) {
    if (err instanceof AppError) {
      throw err;
    }
    if (isExclusionConstraintError(err)) {
      throw new AppError(
        409,
        'VEHICLE_UNAVAILABLE',
        'Vehicle is already booked for the selected dates'
      );
    }
    throw err;
  }
}

