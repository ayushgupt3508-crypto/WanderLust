import type { RequestHandler } from 'express';
import type { CreateBookingInput, ListMyBookingsQuery } from './bookings.schemas';
import * as bookingsService from './bookings.service';

export const createBookingHandler: RequestHandler = async (req, res) => {
  const booking = await bookingsService.createBooking(
    req.user!.id,
    req.body as CreateBookingInput
  );
  res.status(201).json({ data: booking });
};

export const listMyBookingsHandler: RequestHandler = async (req, res) => {
  const query = res.locals.query as ListMyBookingsQuery;
  const result = await bookingsService.listMyBookings(req.user!.id, query);
  res.status(200).json(result);
};

export const getBookingByIdHandler: RequestHandler = async (req, res) => {
  const booking = await bookingsService.getBookingById(req.params.id as string, req.user!);
  res.status(200).json({ data: booking });
};

export const cancelBookingHandler: RequestHandler = async (req, res) => {
  const booking = await bookingsService.cancelBooking(req.params.id as string, req.user!);
  res.status(200).json({ data: booking });
};
