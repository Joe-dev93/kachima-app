import { Pool } from "pg";
import type { PoolConfig } from "pg";

export interface DatabaseEnvironment {
  readonly DATABASE_URL?: string;
  readonly NODE_ENV?: string;
  readonly PG_SSL?: string;
  readonly PG_POOL_MAX?: string;
  readonly PG_IDLE_TIMEOUT_MS?: string;
  readonly PG_CONNECTION_TIMEOUT_MS?: string;
}

export interface DatabaseConfig {
  readonly connectionString: string;
  readonly max: number;
  readonly idleTimeoutMillis: number;
  readonly connectionTimeoutMillis: number;
  readonly ssl: PoolConfig["ssl"];
}

function parseBoundedInteger(
  name: string,
  value: string | undefined,
  fallback: number,
  minimum: number,
  maximum: number,
): number {
  if (value === undefined || value.trim() === "") return fallback;
  if (!/^\d+$/.test(value)) {
    throw new Error(`${name} must be an integer between ${minimum} and ${maximum}`);
  }
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < minimum || parsed > maximum) {
    throw new Error(`${name} must be an integer between ${minimum} and ${maximum}`);
  }
  return parsed;
}

export function loadDatabaseConfig(
  env: DatabaseEnvironment = process.env,
): DatabaseConfig {
  const connectionString = env.DATABASE_URL?.trim();
  if (!connectionString) {
    throw new Error("DATABASE_URL is required");
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(connectionString);
  } catch {
    throw new Error("DATABASE_URL must be a valid PostgreSQL connection URL");
  }

  if (
    !["postgres:", "postgresql:"].includes(parsedUrl.protocol) ||
    !parsedUrl.hostname ||
    parsedUrl.pathname.length < 2
  ) {
    throw new Error("DATABASE_URL must identify a PostgreSQL host and database");
  }

  const connectionStringTlsParameters = [
    "ssl",
    "sslmode",
    "sslcert",
    "sslkey",
    "sslrootcert",
  ];
  if (connectionStringTlsParameters.some((parameter) => parsedUrl.searchParams.has(parameter))) {
    throw new Error("Configure PostgreSQL TLS with PG_SSL, not DATABASE_URL query parameters");
  }

  const production = env.NODE_ENV === "production";
  const sslMode = (env.PG_SSL ?? (production ? "require" : "disable")).toLowerCase();

  if (!["disable", "require"].includes(sslMode)) {
    throw new Error("PG_SSL must be either 'disable' or 'require'");
  }
  if (production && sslMode !== "require") {
    throw new Error("PG_SSL=require is mandatory in production");
  }

  return {
    connectionString,
    max: parseBoundedInteger("PG_POOL_MAX", env.PG_POOL_MAX, 10, 1, 50),
    idleTimeoutMillis: parseBoundedInteger(
      "PG_IDLE_TIMEOUT_MS",
      env.PG_IDLE_TIMEOUT_MS,
      30_000,
      1_000,
      300_000,
    ),
    connectionTimeoutMillis: parseBoundedInteger(
      "PG_CONNECTION_TIMEOUT_MS",
      env.PG_CONNECTION_TIMEOUT_MS,
      5_000,
      1_000,
      60_000,
    ),
    ssl: sslMode === "require" ? { rejectUnauthorized: true } : false,
  };
}

/**
 * The caller owns the returned pool and must call pool.end() during shutdown.
 * The callback is mandatory so idle-client errors are handled without an
 * implicit console logger that could disclose operational details.
 */
export function createDatabasePool(
  onPoolError: (error: Error) => void,
  env: DatabaseEnvironment = process.env,
): Pool {
  if (typeof onPoolError !== "function") {
    throw new Error("A PostgreSQL pool error handler is required");
  }
  const pool = new Pool({
    ...loadDatabaseConfig(env),
  });
  pool.on("error", onPoolError);
  return pool;
}
