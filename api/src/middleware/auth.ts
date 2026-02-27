import { NextFunction, Request, Response } from 'express';

export function authMiddleware(req: Request, _res: Response, next: NextFunction): void {
  // TODO: implement auth middleware
  next();
}
