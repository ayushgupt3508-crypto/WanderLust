import {
  BookingStatus,
  Category,
  Fuel,
  PaymentStatus,
  Role,
  Transmission,
  VehicleStatus,
  type User,
} from '@prisma/client';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { app } from '../src/app';
import { prisma } from '../src/db/prisma';
import { addDays, parseCalendarDate, todayInBusinessTimezone } from '../src/utils/dates';

let seq = 0;
function nextSeq() {
  seq += 1;
  return `${Date.now()}-${seq}`;
}

export async function resetDatabase() {
  await prisma.$executeRawUnsafe(
    'TRUNCATE TABLE "Booking", "VehicleImage", "Vehicle", "User" RESTART IDENTITY CASCADE;'
  );
}

export async function createUser(
  role: Role = Role.CUSTOMER,
  overrides: Partial<{ name: string; email: string; password: string; phone: string | null }> = {}
) {
  const id = nextSeq();
  const password = overrides.password ?? 'Password@123';
  const passwordHash = await bcrypt.hash(password, 4);

  const user = await prisma.user.create({
    data: {
      name: overrides.name ?? `Test User ${id}`,
      email: (overrides.email ?? `user-${id}@test.local`).toLowerCase(),
      passwordHash,
      phone: overrides.phone ?? null,
      role,
    },
  });

  return { user, password };
}

export async function loginAs(user: Pick<User, 'email'>, password = 'Password@123') {
  const agent = request.agent(app);
  const res = await agent
    .post('/api/v1/auth/login')
    .send({ email: user.email, password });

  if (res.status !== 200) {
    throw new Error(`loginAs failed (${res.status}): ${JSON.stringify(res.body)}`);
  }
  return agent;
}

export async function createVehicle(
  overrides: Partial<{
    brand: string;
    model: string;
    category: Category;
    regNo: string;
    modelYear: number;
    fuel: Fuel;
    transmission: Transmission;
    seats: number;
    pricePerDayPaise: number;
    status: VehicleStatus;
  }> = {}
) {
  const id = nextSeq();
  return prisma.vehicle.create({
    data: {
      brand: overrides.brand ?? 'Maruti Suzuki',
      model: overrides.model ?? 'Swift',
      category: overrides.category ?? Category.HATCHBACK,
      regNo: overrides.regNo ?? `TST${id.slice(-7).toUpperCase()}`,
      modelYear: overrides.modelYear ?? 2024,
      fuel: overrides.fuel ?? Fuel.PETROL,
      transmission: overrides.transmission ?? Transmission.MANUAL,
      seats: overrides.seats ?? 5,
      pricePerDayPaise: overrides.pricePerDayPaise ?? 150000,
      status: overrides.status ?? VehicleStatus.AVAILABLE,
    },
  });
}

export async function createBooking(
  userId: string,
  vehicleId: string,
  overrides: Partial<{
    startDate: string;
    endDate: string;
    totalAmountPaise: number;
    status: BookingStatus;
    paymentStatus: PaymentStatus;
  }> = {}
) {
  const today = todayInBusinessTimezone();
  const startStr = overrides.startDate ?? addDays(today, 3);
  const endStr = overrides.endDate ?? addDays(today, 5);

  return prisma.booking.create({
    data: {
      userId,
      vehicleId,
      startDate: parseCalendarDate(startStr),
      endDate: parseCalendarDate(endStr),
      totalAmountPaise: overrides.totalAmountPaise ?? 450000,
      status: overrides.status ?? BookingStatus.PENDING,
      paymentStatus: overrides.paymentStatus ?? PaymentStatus.UNPAID,
    },
  });
}

