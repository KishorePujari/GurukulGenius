export async function mastersServiceHealth(): Promise<{ ok: boolean; module: string }> {
  return { ok: true, module: 'masters-service' };
}
