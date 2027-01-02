import { BookingStatus } from '@prisma/client';
import { z } from 'zod';
import { calendarDateSchema, validateDateRangeBounds } from '../../utils/dates';

export const bookingIdParamsSchema = z.object({
  id: z.string().uuid('Invalid booking id'),
});

export const createBookingSchema = z
  .object({
    vehicleId: z.string().uuid('Invalid vehicleId'),
    startDate: calendarDateSchema,
    endDate: calendarDateSchema,
  })
  .superRefine((data, ctx) => {
    validateDateRangeBounds(data.startDate, data.endDate, ctx);
  });

export const listMyBookingsQuerySchema = z.object({
  status: z.nativeEnum(BookingStatus).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(12),
});

export const listAdminBookingsQuerySchema = z
  .object({
    status: z.nativeEnum(BookingStatus).optional(),
    vehicleId: z.string().uuid('Invalid vehicleId').optional(),
    from: calendarDateSchema.optional(),
    to: calendarDateSchema.optional(),
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(50).default(12),
  })
  .refine((data) => !data.from || !data.to || data.to >= data.from, {
    path: ['to'],
    message: 'to must be on or after from',
  });

export const updateBookingStatusSchema = z.object({
  status: z.enum([
    BookingStatus.CONFIRMED,
    BookingStatus.ACTIVE,
    BookingStatus.COMPLETED,
    BookingStatus.CANCELLED,
  ]),
});

export type CreateBookingInput = z.infer<typeof createBookingSchema>;
export type ListMyBookingsQuery = z.infer<typeof listMyBookingsQuerySchema>;
export type ListAdminBookingsQuery = z.infer<typeof listAdminBookingsQuerySchema>;
export type UpdateBookingStatusInput = z.infer<typeof updateBookingStatusSchema>;
