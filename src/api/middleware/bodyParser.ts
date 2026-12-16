import express, { type Request, type Response, type NextFunction } from 'express';

/**
 * Parse JSON bodies even when clients omit Content-Type (common in Postman/REST clients).
 */
export const jsonBodyParser = express.json({
  limit: '1mb',
  type: (req) => {
    if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
      return false;
    }

    const contentType = (req.headers['content-type'] ?? '').toLowerCase();
    if (contentType.includes('multipart/form-data')) {
      return false;
    }

    return true;
  },
});

export const urlencodedBodyParser = express.urlencoded({
  extended: true,
  limit: '1mb',
});

export function normalizeBody(req: Request, _res: Response, next: NextFunction): void {
  if (typeof req.body === 'string' && req.body.trim()) {
    try {
      req.body = JSON.parse(req.body) as Record<string, unknown>;
    } catch {
      /* validation layer will surface a clear error */
    }
  }
  next();
}
