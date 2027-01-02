import { Router } from 'express';
import { requireAuth } from '../../middleware/auth';
import { validate } from '../../middleware/validate';
import { createBookingHandler } from './bookings.controller';
import { createBookingSchema } from './bookings.schemas';

export const bookingsRouter = Router();

bookingsRouter.post('/', requireAuth, validate({ body: createBookingSchema }), createBookingHandler);

