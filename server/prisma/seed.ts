import path from 'node:path';
import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';
import {
  BookingStatus,
  Category,
  Fuel,
  PaymentStatus,
  PrismaClient,
  Role,
  Transmission,
  VehicleStatus,
} from '@prisma/client';

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const prisma = new PrismaClient();

function utcDateOffset(daysFromToday: number): Date {
  const now = new Date();
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  d.setUTCDate(d.getUTCDate() + daysFromToday);
  return d;
}

function inclusiveDays(start: Date, end: Date): number {
  const msPerDay = 24 * 60 * 60 * 1000;
  return Math.round((end.getTime() - start.getTime()) / msPerDay) + 1;
}

const VEHICLES = [
  {
    brand: 'Maruti Suzuki',
    model: 'Swift VXi',
    category: Category.HATCHBACK,
    regNo: 'MH12AB1001',
    modelYear: 2023,
    fuel: Fuel.PETROL,
    transmission: Transmission.MANUAL,
    seats: 5,
    pricePerDayPaise: 140000, // ₹1,400/day
    status: VehicleStatus.AVAILABLE,
  },
  {
    brand: 'Tata',
    model: 'Tiago EV',
    category: Category.HATCHBACK,
    regNo: 'MH12AB1002',
    modelYear: 2024,
    fuel: Fuel.ELECTRIC,
    transmission: Transmission.AUTOMATIC,
    seats: 5,
    pricePerDayPaise: 180000, // ₹1,800/day
    status: VehicleStatus.AVAILABLE,
  },
  {
    brand: 'Hyundai',
    model: 'i20 Asta',
    category: Category.HATCHBACK,
    regNo: 'KA01CD2001',
    modelYear: 2023,
    fuel: Fuel.PETROL,
    transmission: Transmission.AUTOMATIC,
    seats: 5,
    pricePerDayPaise: 175000, // ₹1,750/day
    status: VehicleStatus.AVAILABLE,
  },
  {
    brand: 'Honda',
    model: 'City ZX',
    category: Category.SEDAN,
    regNo: 'DL03EF3001',
    modelYear: 2023,
    fuel: Fuel.PETROL,
    transmission: Transmission.AUTOMATIC,
    seats: 5,
    pricePerDayPaise: 240000, // ₹2,400/day
    status: VehicleStatus.AVAILABLE,
  },
  {
    brand: 'Maruti Suzuki',
    model: 'Dzire VXi CNG',
    category: Category.SEDAN,
    regNo: 'DL03EF3002',
    modelYear: 2022,
    fuel: Fuel.CNG,
    transmission: Transmission.MANUAL,
    seats: 5,
    pricePerDayPaise: 165000, // ₹1,650/day
    status: VehicleStatus.AVAILABLE,
  },
  {
    brand: 'Mahindra',
    model: 'Scorpio-N Z8',
    category: Category.SUV,
    regNo: 'MH14GH4001',
    modelYear: 2024,
    fuel: Fuel.DIESEL,
    transmission: Transmission.MANUAL,
    seats: 7,
    pricePerDayPaise: 320000, // ₹3,200/day
    status: VehicleStatus.AVAILABLE,
  },
  {
    brand: 'Tata',
    model: 'Nexon EV Max',
    category: Category.SUV,
    regNo: 'KA05IJ4002',
    modelYear: 2024,
    fuel: Fuel.ELECTRIC,
    transmission: Transmission.AUTOMATIC,
    seats: 5,
    pricePerDayPaise: 280000, // ₹2,800/day
    status: VehicleStatus.AVAILABLE,
  },
  {
    brand: 'Toyota',
    model: 'Innova Crysta',
    category: Category.MUV,
    regNo: 'MH02KL5001',
    modelYear: 2023,
    fuel: Fuel.DIESEL,
    transmission: Transmission.MANUAL,
    seats: 7,
    pricePerDayPaise: 360000, // ₹3,600/day
    status: VehicleStatus.AVAILABLE,
  },
  {
    brand: 'Maruti Suzuki',
    model: 'Ertiga ZXi CNG',
    category: Category.MUV,
    regNo: 'GJ01MN5002',
    modelYear: 2023,
    fuel: Fuel.CNG,
    transmission: Transmission.MANUAL,
    seats: 7,
    pricePerDayPaise: 250000, // ₹2,500/day
    status: VehicleStatus.MAINTENANCE,
  },
  {
    brand: 'Royal Enfield',
    model: 'Classic 350',
    category: Category.BIKE,
    regNo: 'GA03OP6001',
    modelYear: 2023,
    fuel: Fuel.PETROL,
    transmission: Transmission.MANUAL,
    seats: 2,
    pricePerDayPaise: 95000, // ₹950/day
    status: VehicleStatus.AVAILABLE,
  },
  {
    brand: 'Honda',
    model: 'Activa 6G',
    category: Category.SCOOTER,
    regNo: 'GA03QR7001',
    modelYear: 2024,
    fuel: Fuel.PETROL,
    transmission: Transmission.AUTOMATIC,
    seats: 2,
    pricePerDayPaise: 55000, // ₹550/day
    status: VehicleStatus.AVAILABLE,
  },
  {
    brand: 'Ather',
    model: '450X',
    category: Category.SCOOTER,
    regNo: 'KA01ST7002',
    modelYear: 2024,
    fuel: Fuel.ELECTRIC,
    transmission: Transmission.AUTOMATIC,
    seats: 2,
    pricePerDayPaise: 70000, // ₹700/day
    status: VehicleStatus.AVAILABLE,
  },
];

async function main() {
  const rawAdminEmail = process.env.SEED_ADMIN_EMAIL;
  const rawAdminPassword = process.env.SEED_ADMIN_PASSWORD;

  if (!rawAdminEmail || !rawAdminPassword) {
    throw new Error('SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD must be set in .env before seeding.');
  }

  const adminEmail = rawAdminEmail.trim().toLowerCase();
  const adminPasswordHash = await bcrypt.hash(rawAdminPassword, 10);
  const customerPasswordHash = await bcrypt.hash('Customer@123', 10);

  const admin = await prisma.user.upsert({
    where: { email: adminEmail },
    update: { name: 'WanderLust Admin', passwordHash: adminPasswordHash, role: Role.ADMIN },
    create: {
      name: 'WanderLust Admin',
      email: adminEmail,
      passwordHash: adminPasswordHash,
      phone: '+919800000001',
      role: Role.ADMIN,
    },
  });

  const customer = await prisma.user.upsert({
    where: { email: 'customer@wanderlust.in' },
    update: { name: 'Aarav Sharma', passwordHash: customerPasswordHash, role: Role.CUSTOMER },
    create: {
      name: 'Aarav Sharma',
      email: 'customer@wanderlust.in',
      passwordHash: customerPasswordHash,
      phone: '+919800000002',
      role: Role.CUSTOMER,
    },
  });

  const seededVehicles: any[] = [];
  for (const vehicle of VEHICLES) {
    const record = await prisma.vehicle.upsert({
      where: { regNo: vehicle.regNo },
      update: vehicle,
      create: vehicle,
    });
    seededVehicles.push(record);
  }

  // Clear and recreate demo customer's bookings so repeated seed runs stay idempotent.
  await prisma.$transaction(async (tx) => {
    await tx.booking.deleteMany({ where: { userId: customer.id } });

    const bookingSpecs = [
      {
        vehicle: seededVehicles[0],
        startDate: utcDateOffset(-14),
        endDate: utcDateOffset(-12),
        status: BookingStatus.COMPLETED,
      },
      {
        vehicle: seededVehicles[3],
        startDate: utcDateOffset(5),
        endDate: utcDateOffset(7),
        status: BookingStatus.CONFIRMED,
      },
      {
        vehicle: seededVehicles[5],
        startDate: utcDateOffset(10),
        endDate: utcDateOffset(11),
        status: BookingStatus.PENDING,
      },
      {
        vehicle: seededVehicles[9],
        startDate: utcDateOffset(15),
        endDate: utcDateOffset(16),
        status: BookingStatus.CANCELLED,
      },
    ];

    for (const spec of bookingSpecs) {
      const days = inclusiveDays(spec.startDate, spec.endDate);
      await tx.booking.create({
        data: {
          userId: customer.id,
          vehicleId: spec.vehicle.id,
          startDate: spec.startDate,
          endDate: spec.endDate,
          totalAmountPaise: days * spec.vehicle.pricePerDayPaise,
          status: spec.status,
          paymentStatus: PaymentStatus.UNPAID,
        },
      });
    }
  });

  console.log(
    `Seeded admin (${admin.email}), customer (${customer.email}), ${seededVehicles.length} vehicles, and 4 bookings.`
  );
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

