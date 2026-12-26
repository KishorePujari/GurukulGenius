import {z} from 'zod';

export const institutionType=z.enum(['SCHOOL','PRIMARY','PRESCHOOL','JUNIOR','COLLEGE','UNIVERSITY','TRAINING','BLANK']);
export const activationMethod=z.enum(['NONE','MANUAL','SMS']);
const color=z.string().regex(/^#[0-9a-fA-F]{6}$/);
export const profileFields=z.object({
  code:z.string().trim().toUpperCase().regex(/^[A-Z0-9][A-Z0-9_-]{1,39}$/),
  title:z.string().max(120),legalName:z.string().max(200),tagline:z.string().max(200),
  logoUrl:z.string().max(500),faviconUrl:z.string().max(500),
  primaryColor:color,secondaryColor:color,accentColor:color,
  themeJson:z.record(z.unknown()),pdfWatermarkText:z.string().max(200),
  defaultLanguage:z.string().max(10),timezone:z.string().min(2).max(120),currencyCode:z.string().max(10),
  otpLoginEnabled:z.boolean(),isActive:z.boolean()
}).partial().strict();
export type Profile=z.infer<typeof profileFields>;
