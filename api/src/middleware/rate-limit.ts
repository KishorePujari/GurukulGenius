import { NextFunction, Request, Response } from 'express';

export function rate_limitMiddleware(req: Request, _res: Response, next: NextFunction): void {
  // TODO: implement rate-limit middleware
  next();
}
