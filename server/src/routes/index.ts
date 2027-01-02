import { Role } from '@prisma/client';
import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth';
import { authRouter } from '../modules/auth/auth.routes';
import { bookingsRouter } from '../modules/bookings/bookings.routes';
import { uploadsRouter } from '../modules/uploads/uploads.routes';
import { vehiclesRouter } from '../modules/vehicles/vehicles.routes';
import { healthRouter } from './health';

export const apiRouter = Router();

apiRouter.use('/health', healthRouter);
apiRouter.use('/auth', authRouter);
apiRouter.use('/uploads', uploadsRouter);
apiRouter.use('/vehicles', vehiclesRouter);
apiRouter.use('/bookings', bookingsRouter);

// TODO(B8): Remove temporary admin ping route once real /admin endpoints are implemented.
apiRouter.get('/admin/ping', requireAuth, requireRole(Role.ADMIN), (_req, res) => {
  res.status(200).json({ data: { ok: true } });
});
