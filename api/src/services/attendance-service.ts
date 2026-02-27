export async function attendanceServiceHealth(): Promise<{ ok: boolean; module: string }> {
  return { ok: true, module: 'attendance-service' };
}
