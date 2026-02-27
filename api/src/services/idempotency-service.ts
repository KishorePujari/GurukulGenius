export async function idempotencyServiceHealth(): Promise<{ ok: boolean; module: string }> {
  return { ok: true, module: 'idempotency-service' };
}
