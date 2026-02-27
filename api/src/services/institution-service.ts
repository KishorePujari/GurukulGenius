export async function institutionServiceHealth(): Promise<{ ok: boolean; module: string }> {
  return { ok: true, module: 'institution-service' };
}
