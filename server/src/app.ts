import fs from 'node:fs';
import path from 'node:path';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import pinoHttp from 'pino-http';
import swaggerUi from 'swagger-ui-express';
import yaml from 'yaml';
import { env } from './config/env';
import { logger } from './config/logger';
import { errorHandler } from './middleware/errorHandler';
import { notFound } from './middleware/notFound';
import { requestId } from './middleware/requestId';
import { apiRouter } from './routes';
import { AppError } from './utils/AppError';

export const app = express();

app.use(helmet());
app.use(
  cors({
    origin: env.CLIENT_ORIGIN,
    credentials: true,
  })
);
app.use(requestId);
app.use(
  pinoHttp({
    logger,
    genReqId: (req) => req.id,
    customProps: (req) => ({ reqId: req.id }),
  })
);

// Generous global rate limit across all API routes; auth routes apply a stricter 10/15m limit.
app.use(
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 200,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: (_req, _res, next) => {
      next(new AppError(429, 'RATE_LIMITED', 'Too many requests, please try again later'));
    },
  })
);

app.use(express.json({ limit: '100kb' }));
app.use(cookieParser());

if (env.NODE_ENV !== 'production') {
  const openApiPath = path.resolve(__dirname, '../../docs/openapi.yaml');
  const openApiDoc = yaml.parse(fs.readFileSync(openApiPath, 'utf8')) as Record<string, unknown>;
  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openApiDoc));
}

app.use('/api/v1', apiRouter);

// Must come after all routes so unmatched paths become 404 AppErrors.
app.use(notFound);
// Must be registered last to catch errors from every route and middleware above.
app.use(errorHandler);
