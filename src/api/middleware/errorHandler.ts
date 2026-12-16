import type { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';

export class AppError extends Error {
  constructor(
    message: string,
    public readonly statusCode = 500
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export function errorHandler(
  err: Error,
  req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({ error: err.message });
    return;
  }

  if (err instanceof ZodError) {
    const bodyEmpty =
      !req.body ||
      (typeof req.body === 'object' && Object.keys(req.body as object).length === 0);
    const missingQuery = err.issues.some((issue) => issue.path[0] === 'query');

    res.status(400).json({
      error: 'Validation failed',
      details: err.issues,
      hint:
        bodyEmpty && missingQuery
          ? 'Request body was empty or not parsed. Use POST with header Content-Type: application/json and body {"query":"your topic"}.'
          : undefined,
    });
    return;
  }

  console.error('[Error]', err);
  res.status(500).json({ error: err.message || 'Internal server error' });
}

export function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<void>
) {
  return (req: Request, res: Response, next: NextFunction): void => {
    fn(req, res, next).catch(next);
  };
}
