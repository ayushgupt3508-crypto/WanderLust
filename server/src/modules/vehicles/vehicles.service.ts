import { Prisma, VehicleStatus, type Vehicle, type VehicleImage } from '@prisma/client';
import { cloudinary } from '../../config/cloudinary';
import { prisma } from '../../db/prisma';
import { AppError } from '../../utils/AppError';
import { parseCalendarDate } from '../../utils/dates';
import { buildAvailableForDatesWhere } from '../../services/availability.service';
import type {
  AddVehicleImageInput,
  CreateVehicleInput,
  ListVehiclesQuery,
  UpdateVehicleInput,
} from './vehicles.schemas';

type VehicleWithImages = Vehicle & { images: VehicleImage[] };

export interface PublicImage {
  id: string;
  url: string;
  publicId: string;
  position: number;
}

export interface PublicVehicle {
  id: string;
  brand: string;
  model: string;
  category: Vehicle['category'];
  fuel: Vehicle['fuel'];
  transmission: Vehicle['transmission'];
  seats: number;
  modelYear: number;
  pricePerDayPaise: number;
  status: Vehicle['status'];
  images: PublicImage[];
}

export interface AdminVehicle extends PublicVehicle {
  regNo: string;
}

function toPublicImage(image: VehicleImage): PublicImage {
  return {
    id: image.id,
    url: image.url,
    publicId: image.publicId,
    position: image.position,
  };
}

export function toPublicVehicle(vehicle: VehicleWithImages): PublicVehicle {
  return {
    id: vehicle.id,
    brand: vehicle.brand,
    model: vehicle.model,
    category: vehicle.category,
    fuel: vehicle.fuel,
    transmission: vehicle.transmission,
    seats: vehicle.seats,
    modelYear: vehicle.modelYear,
    pricePerDayPaise: vehicle.pricePerDayPaise,
    status: vehicle.status,
    images: vehicle.images.map(toPublicImage),
  };
}

export function toAdminVehicle(vehicle: VehicleWithImages): AdminVehicle {
  return {
    ...toPublicVehicle(vehicle),
    regNo: vehicle.regNo,
  };
}

const imagesInclude = {
  images: {
    orderBy: { position: 'asc' as const },
  },
};

export async function listVehicles(query: ListVehiclesQuery, isAdmin: boolean) {
  const where: Prisma.VehicleWhereInput = {};

  if (query.startDate && query.endDate) {
    Object.assign(
      where,
      buildAvailableForDatesWhere(
        parseCalendarDate(query.startDate),
        parseCalendarDate(query.endDate)
      )
    );
  }
  if (!isAdmin) {
    where.status = VehicleStatus.AVAILABLE;
  }
  if (query.category) {
    where.category = query.category;
  }
  if (query.fuel) {
    where.fuel = query.fuel;
  }
  if (query.transmission) {
    where.transmission = query.transmission;
  }
  if (query.seats !== undefined) {
    where.seats = query.seats;
  }
  if (query.minPrice !== undefined || query.maxPrice !== undefined) {
    where.pricePerDayPaise = {
      ...(query.minPrice !== undefined ? { gte: query.minPrice } : {}),
      ...(query.maxPrice !== undefined ? { lte: query.maxPrice } : {}),
    };
  }
  if (query.q) {
    where.OR = [
      { brand: { contains: query.q, mode: 'insensitive' } },
      { model: { contains: query.q, mode: 'insensitive' } },
    ];
  }

  const orderBy: Prisma.VehicleOrderByWithRelationInput =
    query.sort === 'price_asc'
      ? { pricePerDayPaise: 'asc' }
      : query.sort === 'price_desc'
        ? { pricePerDayPaise: 'desc' }
        : { createdAt: 'desc' };

  const skip = (query.page - 1) * query.pageSize;
  const take = query.pageSize;

  const [vehicles, total] = await prisma.$transaction([
    prisma.vehicle.findMany({
      where,
      include: imagesInclude,
      orderBy,
      skip,
      take,
    }),
    prisma.vehicle.count({ where }),
  ]);

  const serialize = isAdmin ? toAdminVehicle : toPublicVehicle;

  return {
    data: vehicles.map(serialize),
    meta: {
      page: query.page,
      pageSize: query.pageSize,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / query.pageSize),
    },
  };
}

export async function getVehicleById(id: string, isAdmin: boolean) {
  const vehicle = await prisma.vehicle.findUnique({
    where: { id },
    include: imagesInclude,
  });

  if (!vehicle) {
    throw new AppError(404, 'NOT_FOUND', 'Vehicle not found');
  }

  return isAdmin ? toAdminVehicle(vehicle) : toPublicVehicle(vehicle);
}

export async function createVehicle(input: CreateVehicleInput) {
  try {
    const vehicle = await prisma.vehicle.create({
      data: input,
      include: imagesInclude,
    });
    return toAdminVehicle(vehicle);
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      throw new AppError(409, 'REG_NO_TAKEN', 'A vehicle with this registration number already exists');
    }
    throw err;
  }
}

export async function updateVehicle(id: string, input: UpdateVehicleInput) {
  try {
    const vehicle = await prisma.vehicle.update({
      where: { id },
      data: input,
      include: imagesInclude,
    });
    return toAdminVehicle(vehicle);
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError) {
      if (err.code === 'P2025') {
        throw new AppError(404, 'NOT_FOUND', 'Vehicle not found');
      }
      if (err.code === 'P2002') {
        throw new AppError(
          409,
          'REG_NO_TAKEN',
          'A vehicle with this registration number already exists'
        );
      }
    }
    throw err;
  }
}

async function destroyCloudinaryAsset(publicId: string) {
  try {
    await cloudinary.uploader.destroy(publicId);
  } catch (err) {
    console.error(`Failed to destroy Cloudinary asset ${publicId}:`, err);
  }
}

export async function deleteVehicle(id: string) {
  const existing = await prisma.vehicle.findUnique({
    where: { id },
    select: { id: true, images: { select: { publicId: true } } },
  });
  if (!existing) {
    throw new AppError(404, 'NOT_FOUND', 'Vehicle not found');
  }

  const bookingCount = await prisma.booking.count({ where: { vehicleId: id } });
  if (bookingCount > 0) {
    throw new AppError(
      409,
      'VEHICLE_HAS_BOOKINGS',
      'Vehicle has existing bookings and cannot be deleted. Set its status to MAINTENANCE instead.'
    );
  }

  try {
    await prisma.vehicle.delete({ where: { id } });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2003') {
      throw new AppError(
        409,
        'VEHICLE_HAS_BOOKINGS',
        'Vehicle has existing bookings and cannot be deleted. Set its status to MAINTENANCE instead.'
      );
    }
    throw err;
  }

  await Promise.all(existing.images.map((img) => destroyCloudinaryAsset(img.publicId)));
}

export async function addVehicleImage(vehicleId: string, input: AddVehicleImageInput) {
  const vehicle = await prisma.vehicle.findUnique({
    where: { id: vehicleId },
    select: { id: true },
  });
  if (!vehicle) {
    throw new AppError(404, 'NOT_FOUND', 'Vehicle not found');
  }

  const image = await prisma.$transaction(async (tx) => {
    const agg = await tx.vehicleImage.aggregate({
      where: { vehicleId },
      _max: { position: true },
    });
    const nextPosition = (agg._max.position ?? 0) + 1;

    return tx.vehicleImage.create({
      data: {
        vehicleId,
        publicId: input.publicId,
        url: input.url,
        position: nextPosition,
      },
    });
  });

  return toPublicImage(image);
}

export async function deleteVehicleImage(vehicleId: string, imageId: string) {
  const image = await prisma.vehicleImage.findFirst({
    where: { id: imageId, vehicleId },
  });
  if (!image) {
    throw new AppError(404, 'NOT_FOUND', 'Vehicle image not found');
  }

  // Database is the source of truth: delete the row first, then clean up Cloudinary.
  await prisma.vehicleImage.delete({ where: { id: image.id } });

  await destroyCloudinaryAsset(image.publicId);
}

