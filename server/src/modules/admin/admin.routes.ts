import { Role } from '@prisma/client';
import { Router } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth';
import { validate } from '../../middleware/validate';
import {
  bookingIdParamsSchema,
  listAdminBookingsQuerySchema,
  updateBookingStatusSchema,
} from '../bookings/bookings.schemas';
import {
  getAdminStatsHandler,
  listAdminBookingsHandler,
  updateAdminBookingStatusHandler,
} from './admin.controller';

export const adminRouter = Router();

adminRouter.use(requireAuth, requireRole(Role.ADMIN));

adminRouter.get('/bookings', validate({ query: listAdminBookingsQuerySchema }), listAdminBookingsHandler);
adminRouter.patch(
  '/bookings/:id/status',
  validate({ params: bookingIdParamsSchema, body: updateBookingStatusSchema }),
  updateAdminBookingStatusHandler
);
adminRouter.get('/stats', getAdminStatsHandler);

