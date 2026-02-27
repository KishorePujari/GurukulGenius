export async function fees_gatewayServiceHealth(): Promise<{ ok: boolean; module: string }> {
  return { ok: true, module: 'fees-gateway-service' };
}
