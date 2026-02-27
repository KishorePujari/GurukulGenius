import { NextFunction, Request, Response } from 'express';

export function security_auditMiddleware(req: Request, _res: Response, next: NextFunction): void {
  // TODO: implement security-audit middleware
  next();
}
