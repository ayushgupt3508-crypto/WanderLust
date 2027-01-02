import type { RequestHandler } from 'express';
import type {
  ListAdminBookingsQuery,
  UpdateBookingStatusInput,
} from '../bookings/bookings.schemas';
import * as bookingsService from '../bookings/bookings.service';
import { getAdminStats } from './admin.service';

export const listAdminBookingsHandler: RequestHandler = async (_req, res) => {
  const query = res.locals.query as ListAdminBookingsQuery;
  const result = await bookingsService.listAdminBookings(query);
  res.status(200).json(result);
};

export const updateAdminBookingStatusHandler: RequestHandler = async (req, res) => {
  const { status } = req.body as UpdateBookingStatusInput;
  const booking = await bookingsService.updateBookingStatusByAdmin(
    req.params.id as string,
    status
  );
  res.status(200).json({ data: booking });
};

export const getAdminStatsHandler: RequestHandler = async (_req, res) => {
  const stats = await getAdminStats();
  res.status(200).json({ data: stats });
};

