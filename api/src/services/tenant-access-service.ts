export async function tenant_accessServiceHealth(): Promise<{ ok: boolean; module: string }> {
  return { ok: true, module: 'tenant-access-service' };
}
