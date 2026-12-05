import assert from "node:assert/strict";
import test from "node:test";

import { createDatabasePool, loadDatabaseConfig } from "../src/db/database.js";

const validEnvironment = {
  DATABASE_URL: "postgresql://kachima:secret@localhost:5432/kachima_test",
};

test("database configuration requires a PostgreSQL URL", () => {
  assert.throws(() => loadDatabaseConfig({}), /DATABASE_URL is required/);
  assert.throws(
    () => loadDatabaseConfig({ DATABASE_URL: "https://example.com/db" }),
    /PostgreSQL host and database/,
  );
  assert.throws(
    () => loadDatabaseConfig({ DATABASE_URL: "postgresql://localhost" }),
    /PostgreSQL host and database/,
  );
});

test("database configuration applies bounded defaults without exposing credentials", () => {
  const config = loadDatabaseConfig(validEnvironment);
  assert.equal(config.connectionString, validEnvironment.DATABASE_URL);
  assert.equal(config.max, 10);
  assert.equal(config.idleTimeoutMillis, 30_000);
  assert.equal(config.connectionTimeoutMillis, 5_000);
  assert.equal(config.ssl, false);
});

test("database pool settings reject malformed and out-of-range values", () => {
  assert.throws(
    () => loadDatabaseConfig({ ...validEnvironment, PG_POOL_MAX: "0" }),
    /PG_POOL_MAX/,
  );
  assert.throws(
    () => loadDatabaseConfig({ ...validEnvironment, PG_IDLE_TIMEOUT_MS: "1.5" }),
    /PG_IDLE_TIMEOUT_MS/,
  );
  assert.throws(
    () => loadDatabaseConfig({ ...validEnvironment, PG_CONNECTION_TIMEOUT_MS: "70000" }),
    /PG_CONNECTION_TIMEOUT_MS/,
  );
});

test("production defaults to verified TLS and cannot disable it", () => {
  const defaultConfig = loadDatabaseConfig({
    ...validEnvironment,
    NODE_ENV: "production",
  });
  assert.deepEqual(defaultConfig.ssl, { rejectUnauthorized: true });

  assert.throws(
    () =>
      loadDatabaseConfig({
        ...validEnvironment,
        NODE_ENV: "production",
        PG_SSL: "disable",
      }),
    /PG_SSL=require is mandatory/,
  );

  const explicitConfig = loadDatabaseConfig({
    ...validEnvironment,
    NODE_ENV: "production",
    PG_SSL: "require",
  });
  assert.deepEqual(explicitConfig.ssl, { rejectUnauthorized: true });
});

test("TLS mode is explicit and validated", () => {
  assert.throws(
    () =>
      loadDatabaseConfig({
        ...validEnvironment,
        PG_SSL: "allow",
      }),
    /PG_SSL must be either/,
  );

  const config = loadDatabaseConfig({
    ...validEnvironment,
    PG_SSL: "require",
  });
  assert.deepEqual(config.ssl, { rejectUnauthorized: true });
});

test("database pool registers the caller-owned idle-client error handler", async () => {
  let handled = false;
  const pool = createDatabasePool(
    () => {
      handled = true;
    },
    validEnvironment,
  );

  assert.equal(pool.listenerCount("error"), 1);
  pool.emit("error", new Error("simulated idle client error"));
  assert.equal(handled, true);
  await pool.end();
});

test("connection URL cannot override the explicit TLS policy", () => {
  assert.throws(
    () =>
      loadDatabaseConfig({
        DATABASE_URL:
          "postgresql://kachima:secret@localhost:5432/kachima_test?sslmode=no-verify",
        PG_SSL: "require",
      }),
    /Configure PostgreSQL TLS with PG_SSL/,
  );
});
