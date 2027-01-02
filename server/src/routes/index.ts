import { Router } from 'express';
import { adminRouter } from '../modules/admin/admin.routes';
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
apiRouter.use('/admin', adminRouter);
