import { z } from 'zod';
import type { TenantAccessProfile } from './tenant-access-service.js';
import { saveContract } from '../repositories/licenses.js';
import { transaction, SetupConflict } from '../repositories/onboarding.js';

export const licenseSchema = z.object({
  featurePlan:z.literal('PILOT_MVP_V1').nullable().optional(),
  institutionId:z.string().uuid(),plan:z.string().trim().min(2).max(64),trial:z.boolean(),expiry:z.string().date(),
  studentLimit:z.number().int().positive().max(10000000),campusLimit:z.number().int().positive().max(100000),
  version:z.number().int().nonnegative()
}).strict();
export type Contract = z.infer<typeof licenseSchema>;
export function canLicense(actor:TenantAccessProfile) {
  return actor.isCompanyRole && actor.permissions.includes('licenses.manage') && !actor.disabledFeatures.has('LICENSE_MANAGEMENT');
}
export async function updateLicense(actor:TenantAccessProfile,data:Contract) {
  if (!canLicense(actor)) throw new SetupConflict('Company license permission required.');
  await transaction(client=>saveContract(client,actor,data));
}
