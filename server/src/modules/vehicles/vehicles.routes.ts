import { Role } from '@prisma/client';
import { Router } from 'express';
import { optionalAuth, requireAuth, requireRole } from '../../middleware/auth';
import { validate } from '../../middleware/validate';
import {
  addVehicleImageHandler,
  createVehicleHandler,
  deleteVehicleHandler,
  deleteVehicleImageHandler,
  getVehicleByIdHandler,
  listVehiclesHandler,
  updateVehicleHandler,
} from './vehicles.controller';
import {
  addVehicleImageSchema,
  createVehicleSchema,
  listVehiclesQuerySchema,
  updateVehicleSchema,
  vehicleIdParamsSchema,
  vehicleImageParamsSchema,
} from './vehicles.schemas';

export const vehiclesRouter = Router();

vehiclesRouter.get(
  '/',
  optionalAuth,
  validate({ query: listVehiclesQuerySchema }),
  listVehiclesHandler
);

vehiclesRouter.get(
  '/:id',
  optionalAuth,
  validate({ params: vehicleIdParamsSchema }),
  getVehicleByIdHandler
);

vehiclesRouter.post(
  '/',
  requireAuth,
  requireRole(Role.ADMIN),
  validate({ body: createVehicleSchema }),
  createVehicleHandler
);

vehiclesRouter.patch(
  '/:id',
  requireAuth,
  requireRole(Role.ADMIN),
  validate({ params: vehicleIdParamsSchema, body: updateVehicleSchema }),
  updateVehicleHandler
);

vehiclesRouter.delete(
  '/:id',
  requireAuth,
  requireRole(Role.ADMIN),
  validate({ params: vehicleIdParamsSchema }),
  deleteVehicleHandler
);

vehiclesRouter.post(
  '/:id/images',
  requireAuth,
  requireRole(Role.ADMIN),
  validate({ params: vehicleIdParamsSchema, body: addVehicleImageSchema }),
  addVehicleImageHandler
);

vehiclesRouter.delete(
  '/:id/images/:imageId',
  requireAuth,
  requireRole(Role.ADMIN),
  validate({ params: vehicleImageParamsSchema }),
  deleteVehicleImageHandler
);

