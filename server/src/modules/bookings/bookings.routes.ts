import { Router } from 'express';
import { requireAuth } from '../../middleware/auth';
import { validate } from '../../middleware/validate';
import {
  cancelBookingHandler,
  createBookingHandler,
  getBookingByIdHandler,
  listMyBookingsHandler,
} from './bookings.controller';
import {
  bookingIdParamsSchema,
  createBookingSchema,
  listMyBookingsQuerySchema,
} from './bookings.schemas';

export const bookingsRouter = Router();

bookingsRouter.use(requireAuth);

bookingsRouter.post('/', validate({ body: createBookingSchema }), createBookingHandler);
bookingsRouter.get('/me', validate({ query: listMyBookingsQuerySchema }), listMyBookingsHandler);
bookingsRouter.get('/:id', validate({ params: bookingIdParamsSchema }), getBookingByIdHandler);
bookingsRouter.patch(
  '/:id/cancel',
  validate({ params: bookingIdParamsSchema }),
  cancelBookingHandler
);
