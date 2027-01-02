import type { RequestHandler } from 'express';
import type { ZodTypeAny } from 'zod';
import { AppError, type ErrorDetail } from '../utils/AppError';

interface ValidationSchemas {
  body?: ZodTypeAny;
  query?: ZodTypeAny;
  params?: ZodTypeAny;
}

export function validate(schemas: ValidationSchemas): RequestHandler {
  return (req, res, next) => {
    const details: ErrorDetail[] = [];

    if (schemas.body) {
      const result = schemas.body.safeParse(req.body);
      if (!result.success) {
        for (const issue of result.error.issues) {
          details.push({
            field: issue.path.join('.') || 'body',
            message: issue.message,
          });
        }
      } else {
        req.body = result.data;
      }
    }

    if (schemas.params) {
      const result = schemas.params.safeParse(req.params);
      if (!result.success) {
        for (const issue of result.error.issues) {
          details.push({
            field: issue.path.join('.') || 'params',
            message: issue.message,
          });
        }
      } else {
        req.params = result.data as Record<string, string>;
      }
    }

    if (schemas.query) {
      const result = schemas.query.safeParse(req.query);
      if (!result.success) {
        for (const issue of result.error.issues) {
          details.push({
            field: issue.path.join('.') || 'query',
            message: issue.message,
          });
        }
      } else {
        res.locals.query = result.data;
      }
    }

    if (details.length > 0) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Validation failed', details);
    }

    next();
  };
}

