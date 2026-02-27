export async function hr_staffServiceHealth(): Promise<{ ok: boolean; module: string }> {
  return { ok: true, module: 'hr-staff-service' };
}
