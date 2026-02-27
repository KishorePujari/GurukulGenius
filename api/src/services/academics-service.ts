export async function academicsServiceHealth(): Promise<{ ok: boolean; module: string }> {
  return { ok: true, module: 'academics-service' };
}
