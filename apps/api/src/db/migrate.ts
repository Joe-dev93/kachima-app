import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

import type { Pool, PoolClient } from "pg";

const MIGRATIONS_DIRECTORY = new URL("../../migrations/", import.meta.url);
const MIGRATION_FILE_PATTERN = /^\d{4}_[a-z0-9_]+\.sql$/;
const ADVISORY_LOCK_NAMESPACE = 1_262_697_281;
const ADVISORY_LOCK_ID = 1;

export interface MigrationResult {
  readonly applied: readonly string[];
  readonly skipped: readonly string[];
}

async function listMigrationFiles(directory: URL): Promise<string[]> {
  const entries = await readdir(directory, { withFileTypes: true });
  const unexpectedSqlFiles = entries
    .filter((entry) => entry.isFile() && entry.name.endsWith(".sql"))
    .map((entry) => entry.name)
    .filter((name) => !MIGRATION_FILE_PATTERN.test(name));

  if (unexpectedSqlFiles.length > 0) {
    throw new Error("Migration directory contains an invalid SQL filename");
  }

  return entries
    .filter((entry) => entry.isFile() && MIGRATION_FILE_PATTERN.test(entry.name))
    .map((entry) => entry.name)
    .sort();
}

async function applyWithClient(
  client: PoolClient,
  directory: URL,
): Promise<MigrationResult> {
  const files = await listMigrationFiles(directory);
  const knownVersions = new Set(files);

  await client.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version text PRIMARY KEY,
      checksum text NOT NULL,
      applied_at timestamptz NOT NULL DEFAULT now()
    )
  `);

  const existing = await client.query<{
    version: string;
    checksum: string;
  }>("SELECT version, checksum FROM schema_migrations ORDER BY version");
  if (existing.rows.some((row) => !knownVersions.has(row.version))) {
    throw new Error("Database contains a migration unknown to this application");
  }
  const appliedByVersion = new Map(
    existing.rows.map((row) => [row.version, row.checksum]),
  );

  const applied: string[] = [];
  const skipped: string[] = [];

  for (const file of files) {
    const sql = await readFile(new URL(file, directory), "utf8");
    const checksum = createHash("sha256").update(sql, "utf8").digest("hex");
    const existingChecksum = appliedByVersion.get(file);
    if (existingChecksum !== undefined) {
      if (existingChecksum !== checksum) {
        throw new Error("An applied migration file has changed");
      }
      skipped.push(file);
      continue;
    }
    await client.query("BEGIN");
    try {
      await client.query(sql);
      await client.query(
        "INSERT INTO schema_migrations (version, checksum) VALUES ($1, $2)",
        [file, checksum],
      );
      await client.query("COMMIT");
      applied.push(file);
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    }
  }

  return { applied, skipped };
}

/**
 * Applies ordered SQL migrations once, under a PostgreSQL session advisory lock.
 * A dedicated client holds the lock for the entire migration sequence.
 */
export async function runMigrations(
  pool: Pool,
  directory: URL = MIGRATIONS_DIRECTORY,
): Promise<MigrationResult> {
  const client = await pool.connect();
  let lockAcquired = false;

  try {
    await client.query("SELECT pg_advisory_lock($1, $2)", [
      ADVISORY_LOCK_NAMESPACE,
      ADVISORY_LOCK_ID,
    ]);
    lockAcquired = true;
    return await applyWithClient(client, directory);
  } finally {
    if (lockAcquired) {
      try {
        await client.query("SELECT pg_advisory_unlock($1, $2)", [
          ADVISORY_LOCK_NAMESPACE,
          ADVISORY_LOCK_ID,
        ]);
      } finally {
        client.release();
      }
    } else {
      client.release();
    }
  }
}

async function main(): Promise<void> {
  const { createDatabasePool } = await import("./database.js");
  const pool = createDatabasePool(() => {
    process.exitCode = 1;
  });

  try {
    const result = await runMigrations(pool);
    for (const migration of result.applied) {
      process.stdout.write(`Applied migration: ${migration}\n`);
    }
    for (const migration of result.skipped) {
      process.stdout.write(`Already applied: ${migration}\n`);
    }
  } catch {
    process.stderr.write("Database migrations failed. No connection details were logged.\n");
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

const isExecutedDirectly =
  process.argv[1] !== undefined &&
  fileURLToPath(import.meta.url) === process.argv[1];

if (isExecutedDirectly) {
  await main();
}
