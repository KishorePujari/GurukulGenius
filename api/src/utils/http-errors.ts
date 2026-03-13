import type { Response } from 'express';
import type { ZodError } from 'zod';

type ApiFieldError = {
  field: string;
  message: string;
  code?: string;
};

function normalizeField(path: Array<string | number> | undefined, fallback: string): string {
  if (!Array.isArray(path) || !path.length) return fallback;
  return String(path.map((x) => String(x)).join('.')).trim() || fallback;
}

export function zodFieldErrors(error: ZodError, fallbackField = 'request'): ApiFieldError[] {
  return error.issues.map((issue) => ({
    field: normalizeField(issue.path, fallbackField),
    message: String(issue.message || 'Invalid value'),
    code: String(issue.code || '')
  }));
}

export function zodValidationPayload(error: ZodError, type: 'body' | 'query' = 'body') {
  const fallbackField = type === 'query' ? 'query' : 'request';
  const issues = zodFieldErrors(error, fallbackField);
  const first = issues[0];
  const prefix = type === 'query' ? 'Invalid query params' : 'Invalid request payload';
  const detailed = first ? `${first.field}: ${first.message}` : prefix;
  return {
    ok: false as const,
    error: detailed,
    errors: issues
  };
}

export function sendZodValidationError(res: Response, error: ZodError, type: 'body' | 'query' = 'body') {
  return res.status(400).json(zodValidationPayload(error, type));
}

export function sendBadRequest(res: Response, message: string, field = 'request') {
  const text = String(message || 'Bad request');
  return res.status(400).json({
    ok: false,
    error: text,
    errors: [{ field, message: text }]
  });
}
