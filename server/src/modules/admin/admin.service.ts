import { BookingStatus, VehicleStatus } from '@prisma/client';
import { prisma } from '../../db/prisma';
import { addDays, parseCalendarDate, todayInBusinessTimezone } from '../../utils/dates';
import { bookingAdminInclude, toAdminBooking } from '../bookings/bookings.service';

export async function getAdminStats() {
  const todayStr = todayInBusinessTimezone();
  const nextWeekStr = addDays(todayStr, 7);

  const [vehicleGroups, bookingGroups, upcomingRows] = await Promise.all([
    prisma.vehicle.groupBy({
      by: ['status'],
      _count: { _all: true },
    }),
    prisma.booking.groupBy({
      by: ['status'],
      _count: { _all: true },
    }),
    prisma.booking.findMany({
      where: {
        status: BookingStatus.CONFIRMED,
        startDate: {
          gte: parseCalendarDate(todayStr),
          lte: parseCalendarDate(nextWeekStr),
        },
      },
      include: bookingAdminInclude,
      orderBy: { startDate: 'asc' },
    }),
  ]);

  const vehicleCounts = { total: 0, available: 0, maintenance: 0 };
  for (const row of vehicleGroups) {
    vehicleCounts.total += row._count._all;
    if (row.status === VehicleStatus.AVAILABLE) {
      vehicleCounts.available = row._count._all;
    } else if (row.status === VehicleStatus.MAINTENANCE) {
      vehicleCounts.maintenance = row._count._all;
    }
  }

  const bookingCounts = {
    pending: 0,
    confirmed: 0,
    active: 0,
    completed: 0,
    cancelled: 0,
  };
  for (const row of bookingGroups) {
    const key = row.status.toLowerCase() as keyof typeof bookingCounts;
    bookingCounts[key] = row._count._all;
  }

  return {
    vehicles: vehicleCounts,
    bookings: bookingCounts,
    upcomingPickups: upcomingRows.map(toAdminBooking),
  };
}

