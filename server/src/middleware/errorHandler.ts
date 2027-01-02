import type { ErrorRequestHandler } from 'express';
import { env } from '../config/env';
import { logger } from '../config/logger';
import { AppError } from '../utils/AppError';

// Express only treats middleware as an error handler when it declares all 4 parameters.
export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  if (err instanceof AppError) {
    res.status(err.status).json({
      error: {
        code: err.code,
        message: err.message,
        ...(err.details ? { details: err.details } : {}),
      },
    });
    return;
  }

  // express.json() throws SyntaxError (400) on bad JSON or entity.too.large (413) over 100kb.
  if (err instanceof SyntaxError && 'status' in err && err.status === 400) {
    res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid JSON request body',
      },
    });
    return;
  }

  if (typeof err === 'object' && err !== null && 'type' in err && err.type === 'entity.too.large') {
    res.status(413).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Request body exceeds 100kb limit',
      },
    });
    return;
  }

  logger.error(
    { err: env.NODE_ENV === 'production' ? err?.message : err, reqId: req.id },
    'Unhandled request error'
  );

  res.status(500).json({
    error: {
      code: 'INTERNAL',
      message: 'Internal server error',
    },
  });
};
