import {
  BookingStatus,
  PaymentStatus,
  Prisma,
  Role,
  VehicleStatus,
  type Booking,
  type Vehicle,
  type VehicleImage,
} from '@prisma/client';
import { prisma } from '../../db/prisma';
import { BLOCKING_BOOKING_STATUSES } from '../../services/availability.service';
import { AppError } from '../../utils/AppError';
import { daysInclusive, formatCalendarDate, parseCalendarDate } from '../../utils/dates';
import { assertTransition } from './bookingStatus';
import type {
  CreateBookingInput,
  ListAdminBookingsQuery,
  ListMyBookingsQuery,
} from './bookings.schemas';

export type BookingWithVehicle = Booking & {
  vehicle: Vehicle & { images: VehicleImage[] };
};

export type BookingWithVehicleAndUser = BookingWithVehicle & {
  user: { id: string; name: string; email: string };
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

export interface AdminBooking extends PublicBooking {
  user: {
    id: string;
    name: string;
    email: string;
  };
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

export function toAdminBooking(booking: BookingWithVehicleAndUser): AdminBooking {
  return {
    ...toPublicBooking(booking),
    user: {
      id: booking.user.id,
      name: booking.user.name,
      email: booking.user.email,
    },
  };
}

export const bookingVehicleInclude = {
  vehicle: {
    include: {
      images: { orderBy: { position: 'asc' as const }, take: 1 },
    },
  },
};

export const bookingAdminInclude = {
  ...bookingVehicleInclude,
  user: {
    select: { id: true, name: true, email: true },
  },
};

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
        include: bookingVehicleInclude,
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

export async function listMyBookings(userId: string, query: ListMyBookingsQuery) {
  const where: Prisma.BookingWhereInput = { userId };
  if (query.status) {
    where.status = query.status;
  }

  const skip = (query.page - 1) * query.pageSize;
  const take = query.pageSize;

  const [bookings, total] = await prisma.$transaction([
    prisma.booking.findMany({
      where,
      include: bookingVehicleInclude,
      orderBy: { createdAt: 'desc' },
      skip,
      take,
    }),
    prisma.booking.count({ where }),
  ]);

  return {
    data: bookings.map(toPublicBooking),
    meta: {
      page: query.page,
      pageSize: query.pageSize,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / query.pageSize),
    },
  };
}

export async function getBookingById(bookingId: string, actor: { id: string; role: Role }) {
  const isAdmin = actor.role === Role.ADMIN;
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: bookingAdminInclude,
  });

  // Return 404 (not 403) for other users' bookings so callers cannot probe booking IDs.
  if (!booking || (!isAdmin && booking.userId !== actor.id)) {
    throw new AppError(404, 'NOT_FOUND', 'Booking not found');
  }

  return isAdmin ? toAdminBooking(booking) : toPublicBooking(booking);
}

export async function cancelBooking(bookingId: string, actor: { id: string; role: Role }) {
  const isAdmin = actor.role === Role.ADMIN;
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    select: { id: true, userId: true, status: true },
  });

  if (!booking || (!isAdmin && booking.userId !== actor.id)) {
    throw new AppError(404, 'NOT_FOUND', 'Booking not found');
  }

  assertTransition(booking.status, BookingStatus.CANCELLED, actor.role);

  // PAYMENT-HOOK: refund / payment cancellation will be handled here in a later phase

  const updated = await prisma.booking.update({
    where: { id: bookingId },
    data: { status: BookingStatus.CANCELLED },
    include: bookingAdminInclude,
  });

  return isAdmin ? toAdminBooking(updated) : toPublicBooking(updated);
}

export async function listAdminBookings(query: ListAdminBookingsQuery) {
  const where: Prisma.BookingWhereInput = {};
  if (query.status) {
    where.status = query.status;
  }
  if (query.vehicleId) {
    where.vehicleId = query.vehicleId;
  }
  if (query.from) {
    where.endDate = { gte: parseCalendarDate(query.from) };
  }
  if (query.to) {
    where.startDate = { lte: parseCalendarDate(query.to) };
  }

  const skip = (query.page - 1) * query.pageSize;
  const take = query.pageSize;

  const [bookings, total] = await prisma.$transaction([
    prisma.booking.findMany({
      where,
      include: bookingAdminInclude,
      orderBy: { createdAt: 'desc' },
      skip,
      take,
    }),
    prisma.booking.count({ where }),
  ]);

  return {
    data: bookings.map(toAdminBooking),
    meta: {
      page: query.page,
      pageSize: query.pageSize,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / query.pageSize),
    },
  };
}

export async function updateBookingStatusByAdmin(bookingId: string, status: BookingStatus) {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    select: { id: true, status: true },
  });

  if (!booking) {
    throw new AppError(404, 'NOT_FOUND', 'Booking not found');
  }

  assertTransition(booking.status, status, Role.ADMIN);

  if (status === BookingStatus.CANCELLED) {
    // PAYMENT-HOOK: refund / payment cancellation will be handled here in a later phase
  }

  const updated = await prisma.booking.update({
    where: { id: bookingId },
    data: { status },
    include: bookingAdminInclude,
  });

  return toAdminBooking(updated);
}
