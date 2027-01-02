import { Role } from '@prisma/client';
import type { RequestHandler } from 'express';
import type {
  AddVehicleImageInput,
  AvailabilityQuery,
  CreateVehicleInput,
  ListVehiclesQuery,
  UpdateVehicleInput,
} from './vehicles.schemas';
import { checkVehicleAvailability } from '../../services/availability.service';
import * as vehiclesService from './vehicles.service';

export const listVehiclesHandler: RequestHandler = async (req, res) => {
  const isAdmin = req.user?.role === Role.ADMIN;
  const query = res.locals.query as ListVehiclesQuery;
  const result = await vehiclesService.listVehicles(query, isAdmin);
  res.status(200).json(result);
};

export const getVehicleByIdHandler: RequestHandler = async (req, res) => {
  const isAdmin = req.user?.role === Role.ADMIN;
  const vehicle = await vehiclesService.getVehicleById(req.params.id as string, isAdmin);
  res.status(200).json({ data: vehicle });
};

export const getVehicleAvailabilityHandler: RequestHandler = async (req, res) => {
  const query = res.locals.query as AvailabilityQuery;
  const availability = await checkVehicleAvailability(
    req.params.id as string,
    query.startDate,
    query.endDate
  );
  res.status(200).json({ data: availability });
};

export const createVehicleHandler: RequestHandler = async (req, res) => {
  const vehicle = await vehiclesService.createVehicle(req.body as CreateVehicleInput);
  res.status(201).json({ data: vehicle });
};

export const updateVehicleHandler: RequestHandler = async (req, res) => {
  const vehicle = await vehiclesService.updateVehicle(
    req.params.id as string,
    req.body as UpdateVehicleInput
  );
  res.status(200).json({ data: vehicle });
};

export const deleteVehicleHandler: RequestHandler = async (req, res) => {
  await vehiclesService.deleteVehicle(req.params.id as string);
  res.status(204).send();
};

export const addVehicleImageHandler: RequestHandler = async (req, res) => {
  const image = await vehiclesService.addVehicleImage(
    req.params.id as string,
    req.body as AddVehicleImageInput
  );
  res.status(201).json({ data: image });
};

export const deleteVehicleImageHandler: RequestHandler = async (req, res) => {
  await vehiclesService.deleteVehicleImage(
    req.params.id as string,
    req.params.imageId as string
  );
  res.status(204).send();
};

