import { Role } from '@prisma/client';
import { Router } from 'express';
import { optionalAuth, requireAuth, requireRole } from '../../middleware/auth';
import { validate } from '../../middleware/validate';
import {
  createVehicleHandler,
  deleteVehicleHandler,
  getVehicleByIdHandler,
  listVehiclesHandler,
  updateVehicleHandler,
} from './vehicles.controller';
import {
  createVehicleSchema,
  listVehiclesQuerySchema,
  updateVehicleSchema,
  vehicleIdParamsSchema,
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

