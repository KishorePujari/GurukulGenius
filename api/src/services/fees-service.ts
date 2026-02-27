export async function feesServiceHealth(): Promise<{ ok: boolean; module: string }> {
  return { ok: true, module: 'fees-service' };
}
