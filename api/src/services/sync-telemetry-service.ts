import {queueSnapshot} from '../repositories/mobile-changes.js';
import {canRoute} from './routing.js';
import type {TenantAccessProfile} from './tenant-access-service.js';

export async function syncHealth(access:TenantAccessProfile,read=queueSnapshot){
  if(!canRoute(access) || !access.tenantId)return null;
  return read(access.tenantId);
}
