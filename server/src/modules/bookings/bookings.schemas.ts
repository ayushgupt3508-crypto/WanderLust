import { z } from 'zod';
import { calendarDateSchema, validateDateRangeBounds } from '../../utils/dates';

export const createBookingSchema = z
  .object({
    vehicleId: z.string().uuid('Invalid vehicleId'),
    startDate: calendarDateSchema,
    endDate: calendarDateSchema,
  })
  .superRefine((data, ctx) => {
    validateDateRangeBounds(data.startDate, data.endDate, ctx);
  });

export type CreateBookingInput = z.infer<typeof createBookingSchema>;

