import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

import { db } from "../src/db.js";
import { env } from "../src/config.js";

const demoOnly=new Set(['037_seed_demo_staff_profiles.sql','041_seed_demo_students.sql','052_seed_more_students_with_photos.sql']);

async function run() {
  const migrationsDir = path.join(process.cwd(), "sql", "migrations");
  const files = (await readdir(migrationsDir)).filter((file) => file.endsWith(".sql")).sort();
  const through = process.argv[2];
  if (through && !files.includes(through)) throw new Error("Unknown migration target: " + through);
  const client = await db.connect();

  try {
    const stage=process.env.DEPLOY_ENV || env.NODE_ENV;
    if(!['development','test','staging','production'].includes(stage) ||
       (stage==='production' && !process.env.DEPLOY_ENV))throw Error('Explicit deployment environment required');
    await client.query("SELECT pg_advisory_lock(987001)");
    const {rows:[identity]}=await client.query("SELECT current_database() AS name,to_regclass('public.deployment_identity') AS bound");
    if(['production','staging'].includes(stage) && process.env.GG_DATABASE_NAME!==identity.name)
      throw Error('Expected GG_DATABASE_NAME to match the deployment database');
    if(identity.bound){
      const match=await client.query('SELECT FROM deployment_identity WHERE environment=$1 AND database_name=current_database()',[stage]);
      if(!match.rowCount)throw Error('Database environment mismatch');
    }
    await client.query("SELECT set_config('gg.deploy_env',$1,false)",[stage]);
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
        // Resolve historical data-only migrations without importing fixtures into deployed databases.
        const skip=demoOnly.has(file) && (env.NODE_ENV!=='development' || Boolean(process.env.DEPLOY_ENV));
        if (!skip) await client.query(sql);
        await client.query("insert into schema_migrations (id) values ($1)", [file]);
        await client.query("commit");
        console.log((skip?'Skipped demo data: ':'Applied migration ')+file);
      } catch (error) {
        console.error(`Failed migration: ${file}`);
        await client.query("rollback");
        throw error;
      }
    }
  } finally {
    client.release(true);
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
