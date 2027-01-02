import type { RequestHandler } from 'express';
import type { CreateBookingInput } from './bookings.schemas';
import * as bookingsService from './bookings.service';

export const createBookingHandler: RequestHandler = async (req, res) => {
  const booking = await bookingsService.createBooking(
    req.user!.id,
    req.body as CreateBookingInput
  );
  res.status(201).json({ data: booking });
};

