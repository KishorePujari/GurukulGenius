import { z } from 'zod';

export const initialSetupSchema = z.object({
  campusCode: z.string().trim().toUpperCase().regex(/^[A-Z0-9][A-Z0-9_-]{1,39}$/),
  campusName: z.string().trim().min(2).max(120),
  yearCode: z.string().trim().min(1).max(20).regex(/^\S+$/),
  startDate: z.string().date(),
  endDate: z.string().date()
}).strict().refine(value => value.startDate < value.endDate, {
  path: ['endDate'], message: 'End date must be after the start date.'
});
export type InitialSetup = z.infer<typeof initialSetupSchema>;

export function canCreateInitialSetup(access: {isCompanyRole: boolean; permissions: string[]}) {
  return access.isCompanyRole && access.permissions.includes('institution.manage') &&
    access.permissions.includes('campus.manage');
}
