import { AsyncLocalStorage } from 'node:async_hooks';
import { z } from 'zod';
import { env } from '../config.js';
import { registry, saveRouting, type Change } from '../repositories/routing.js';
import type { TenantAccessProfile } from './tenant-access-service.js';

export const profileScope = new AsyncLocalStorage<string>();
export const codeSchema = z.string().regex(/^[A-Z][A-Z0-9_-]{0,47}$/);
export const mode = z.enum(['local','gateway','worker']).parse(process.env.ROUTING_MODE || 'local');
export const workerCode = process.env.ROUTING_WORKER_CODE || '';
export const secret = process.env.ROUTING_SHARED_SECRET || '';
export function parseTargets(raw: string, production: boolean) {
  const targets = new Map<string,string>();
  for (const [code, value] of Object.entries(z.record(codeSchema,z.string()).parse(JSON.parse(raw)))) {
    const url = new URL(value);
    const dev = !production && ['localhost','127.0.0.1','[::1]'].includes(url.hostname);
    if (code === 'LOCAL' || url.origin !== value || !(url.protocol === 'https:' || (dev && url.protocol === 'http:'))) {
      throw new Error('Invalid routing origin for ' + code);
    }
    targets.set(code, url.origin);
  }
  return targets;
}
export const targets = parseTargets(process.env.ROUTING_TARGETS || '{}', env.NODE_ENV === 'production');
if (mode === 'worker' && (!codeSchema.safeParse(workerCode).success || workerCode === 'LOCAL')) {
  throw new Error('Missing or invalid ROUTING_WORKER_CODE');
}
if ((mode === 'worker' || (mode === 'gateway' && targets.size)) && secret.length < 32) {
  throw new Error('ROUTING_SHARED_SECRET must contain at least 32 characters');
}

export function schoolFor(profile: {tenantId: string; roleCodes?: string[]}, requested?: string) {
  if (!requested || requested === profile.tenantId) return profile.tenantId;
  return profile.roleCodes?.some(role => ['COMPANY_CEO','COMPANY_ASSOCIATE'].includes(role)) ? requested : null;
}

export function canRoute(access: TenantAccessProfile) {
  return access.isCompanyRole && access.permissions.includes('capability.software.manage');
}

export async function listRoutes() {
  return { ...await registry(), approved: ['LOCAL', ...targets.keys()] };
}

export async function changeRoute(access: TenantAccessProfile, change: Change) {
  if (!canRoute(access) || mode !== 'gateway') return false;
  if (change.code === 'LOCAL' ? 'region' in change : !targets.has(change.code)) return false;
  return saveRouting(access, change);
}
