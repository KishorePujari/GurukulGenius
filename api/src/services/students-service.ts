export async function studentsServiceHealth(): Promise<{ ok: boolean; module: string }> {
  return { ok: true, module: 'students-service' };
}
