import { Category, Fuel, Transmission, VehicleStatus } from '@prisma/client';
import { z } from 'zod';
import { VEHICLE_IMAGE_FOLDER } from '../../config/cloudinary';
import { env } from '../../config/env';
import { calendarDateSchema, validateDateRangeBounds } from '../../utils/dates';

const maxModelYear = new Date().getUTCFullYear() + 1;

export const vehicleIdParamsSchema = z.object({
  id: z.string().uuid('Invalid vehicle id'),
});

export const vehicleImageParamsSchema = z.object({
  id: z.string().uuid('Invalid vehicle id'),
  imageId: z.string().uuid('Invalid image id'),
});

export const addVehicleImageSchema = z.object({
  publicId: z
    .string()
    .trim()
    .min(1, 'publicId is required')
    .refine(
      (val) => val.startsWith(`${VEHICLE_IMAGE_FOLDER}/`),
      `publicId must start with "${VEHICLE_IMAGE_FOLDER}/"`
    ),
  url: z
    .string()
    .trim()
    .url('url must be a valid URL')
    .refine(
      (val) => val.startsWith(`https://res.cloudinary.com/${env.CLOUDINARY_CLOUD_NAME}/`),
      `url must start with https://res.cloudinary.com/${env.CLOUDINARY_CLOUD_NAME}/`
    ),
});

export const availabilityQuerySchema = z
  .object({
    startDate: calendarDateSchema,
    endDate: calendarDateSchema,
  })
  .superRefine((data, ctx) => {
    validateDateRangeBounds(data.startDate, data.endDate, ctx);
  });

export const listVehiclesQuerySchema = z
  .object({
    startDate: calendarDateSchema.optional(),
    endDate: calendarDateSchema.optional(),
    category: z.nativeEnum(Category).optional(),
    fuel: z.nativeEnum(Fuel).optional(),
    transmission: z.nativeEnum(Transmission).optional(),
    seats: z.coerce.number().int().min(1).max(12).optional(),
    minPrice: z.coerce.number().int().min(0).optional(),
    maxPrice: z.coerce.number().int().min(0).optional(),
    q: z.string().trim().min(1).max(100).optional(),
    sort: z.enum(['price_asc', 'price_desc', 'newest']).default('newest'),
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(50).default(12),
  })
  .superRefine((data, ctx) => {
    if (
      data.minPrice !== undefined &&
      data.maxPrice !== undefined &&
      data.minPrice > data.maxPrice
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['maxPrice'],
        message: 'maxPrice must be greater than or equal to minPrice',
      });
    }

    if (data.startDate && !data.endDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['endDate'],
        message: 'endDate is required when startDate is provided',
      });
      return;
    }

    if (!data.startDate && data.endDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['startDate'],
        message: 'startDate is required when endDate is provided',
      });
      return;
    }

    if (data.startDate && data.endDate) {
      validateDateRangeBounds(data.startDate, data.endDate, ctx);
    }
  });

export const createVehicleSchema = z.object({
  brand: z.string().trim().min(1, 'Brand is required').max(80),
  model: z.string().trim().min(1, 'Model is required').max(80),
  category: z.nativeEnum(Category),
  regNo: z.string().trim().toUpperCase().min(4, 'Registration number is too short').max(20),
  modelYear: z.coerce.number().int().min(1990).max(maxModelYear),
  fuel: z.nativeEnum(Fuel),
  transmission: z.nativeEnum(Transmission),
  seats: z.coerce.number().int().min(1).max(12),
  pricePerDayPaise: z.coerce.number().int().positive('pricePerDayPaise must be greater than 0'),
  status: z.nativeEnum(VehicleStatus).optional(),
});

export const updateVehicleSchema = createVehicleSchema
  .partial()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided',
  });

export type AvailabilityQuery = z.infer<typeof availabilityQuerySchema>;
export type ListVehiclesQuery = z.infer<typeof listVehiclesQuerySchema>;
export type CreateVehicleInput = z.infer<typeof createVehicleSchema>;
export type UpdateVehicleInput = z.infer<typeof updateVehicleSchema>;
export type AddVehicleImageInput = z.infer<typeof addVehicleImageSchema>;

