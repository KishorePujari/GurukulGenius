import fs from 'node:fs/promises';
import path from 'node:path';
import { db } from '../src/db.js';

type StudentPhotoRow = {
  id: string;
  profile_photo_url: string | null;
};

function cleanText(value: unknown): string {
  return String(value || '').trim();
}

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function normalizePhotoPath(raw: string): string {
  const value = cleanText(raw);
  if (!value) return '';
  if (value.startsWith('http://') || value.startsWith('https://') || value.startsWith('data:')) return '';
  if (value.startsWith('/v1/uploads/')) return value.slice(3);
  if (value.startsWith('/uploads/')) return value;
  if (value.startsWith('uploads/')) return `/${value}`;
  return '';
}

function extFromPath(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase().replace('.', '');
  return ext;
}

async function pathExists(filePath: string): Promise<boolean> {
  try {
    await fs.access(filePath);
    return true;
  } catch (_err) {
    return false;
  }
}

async function run(): Promise<void> {
  const uploadsRoot = path.resolve(process.cwd(), 'uploads');
  const studentPhotoDir = path.resolve(uploadsRoot, 'student-photos');

  const rowsRes = await db.query<StudentPhotoRow>(
    `SELECT id::text AS id, profile_photo_url
     FROM students
     WHERE profile_photo_url IS NOT NULL
       AND TRIM(profile_photo_url) <> ''`
  );
  const rows = rowsRes.rows || [];

  let scanned = 0;
  let skipped = 0;
  let missing = 0;
  let copied = 0;
  let updated = 0;
  let failed = 0;

  for (const row of rows) {
    scanned += 1;
    const studentId = cleanText(row.id).toLowerCase();
    const originalUrl = cleanText(row.profile_photo_url);
    const normalized = normalizePhotoPath(originalUrl);

    if (!normalized) {
      skipped += 1;
      continue;
    }
    if (!normalized.startsWith('/uploads/student-photos/')) {
      skipped += 1;
      continue;
    }

    const sourceRelative = normalized.slice('/uploads/'.length);
    const sourceAbsolute = path.resolve(uploadsRoot, sourceRelative);
    const sourceName = path.basename(sourceAbsolute);
    const sourceExt = extFromPath(sourceName);
    const sourceBase = sourceName.slice(0, sourceName.length - (sourceExt ? sourceExt.length + 1 : 0));

    if (!studentId || !isUuid(studentId)) {
      skipped += 1;
      continue;
    }
    if (!sourceExt || !['jpg', 'jpeg', 'png', 'webp', 'svg'].includes(sourceExt)) {
      skipped += 1;
      continue;
    }
    if (sourceBase.toLowerCase() === studentId) {
      skipped += 1;
      continue;
    }

    const sourceExists = await pathExists(sourceAbsolute);
    if (!sourceExists) {
      missing += 1;
      continue;
    }

    const targetName = `${studentId}.${sourceExt}`;
    const targetAbsolute = path.resolve(studentPhotoDir, targetName);
    const targetUrl = `/uploads/student-photos/${targetName}`;

    try {
      if (!(await pathExists(targetAbsolute))) {
        await fs.copyFile(sourceAbsolute, targetAbsolute);
        copied += 1;
      }
      const updateRes = await db.query(
        `UPDATE students
         SET profile_photo_url = $1,
             updated_at = NOW()
         WHERE id = $2::uuid
           AND COALESCE(profile_photo_url, '') <> $1`,
        [targetUrl, studentId]
      );
      if ((updateRes.rowCount || 0) > 0) updated += 1;
    } catch (err) {
      failed += 1;
      const reason = err instanceof Error ? err.message : String(err);
      // eslint-disable-next-line no-console
      console.error(`Failed student ${studentId}: ${reason}`);
    }
  }

  // eslint-disable-next-line no-console
  console.log(
    JSON.stringify(
      {
        ok: true,
        scanned,
        skipped,
        missing,
        copied,
        updated,
        failed
      },
      null,
      2
    )
  );
}

run()
  .catch((err) => {
    // eslint-disable-next-line no-console
    console.error('Migration failed:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await db.end();
  });
