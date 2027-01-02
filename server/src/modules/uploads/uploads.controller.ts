import type { RequestHandler } from 'express';
import { signVehicleUpload } from './uploads.service';

export const signUploadHandler: RequestHandler = (_req, res) => {
  const signed = signVehicleUpload();
  res.status(200).json({ data: signed });
};

