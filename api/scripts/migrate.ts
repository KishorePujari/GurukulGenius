import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

import { db } from "../src/db.js";

async function run() {
  const migrationsDir = path.join(process.cwd(), "sql", "migrations");
  const files = (await readdir(migrationsDir)).filter((file) => file.endsWith(".sql")).sort();
  const through = process.argv[2];
  if (through && !files.includes(through)) throw new Error("Unknown migration target: " + through);
  const client = await db.connect();

  try {
    await client.query(
      `create table if not exists schema_migrations (
        id text primary key,
        applied_at timestamptz not null default now()
      )`
    );

    for (const file of files) {
      if (through && file > through) break;
      const existing = await client.query<{ id: string }>("select id from schema_migrations where id = $1 limit 1", [file]);
      if (existing.rowCount) {
        continue;
      }

      const sql = await readFile(path.join(migrationsDir, file), "utf8");

      await client.query("begin");

      try {
        await client.query(sql);
        await client.query("insert into schema_migrations (id) values ($1)", [file]);
        await client.query("commit");
        console.log(`Applied migration ${file}`);
      } catch (error) {
        console.error(`Failed migration: ${file}`);
        await client.query("rollback");
        throw error;
      }
    }
  } finally {
    client.release();
  }
}

run()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await db.end();
  });
