import { Role } from '@prisma/client';
import { Router } from 'express';
import { requireAuth, requireRole } from '../../middleware/auth';
import { signUploadHandler } from './uploads.controller';

export const uploadsRouter = Router();

uploadsRouter.post('/sign', requireAuth, requireRole(Role.ADMIN), signUploadHandler);

