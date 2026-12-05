import { buildApp } from "./app.js";
import { createDatabasePool } from "./db/database.js";
import { ApiRuntime, installShutdownHandlers } from "./runtime.js";

const app = buildApp();
let runtime: ApiRuntime | undefined;

const pool = createDatabasePool(() => {
  process.exitCode = 1;
  if (runtime) {
    void runtime.close().catch(() => {
      process.exitCode = 1;
    });
  }
});

runtime = new ApiRuntime(app, pool);
const uninstallShutdownHandlers = installShutdownHandlers(runtime);

const port = Number(process.env.PORT ?? 3000);
const host = process.env.HOST ?? "0.0.0.0";

try {
  // Fail startup if PostgreSQL is unavailable; migrations remain an explicit
  // deployment step and are never run automatically by the HTTP process.
  await pool.query("SELECT 1");

  if (!runtime.isClosing) {
    await app.listen({ port, host });
  }
} catch {
  if (!runtime.isClosing) {
    process.exitCode = 1;
  }
  uninstallShutdownHandlers();
  try {
    await runtime.close();
  } catch {
    process.exitCode = 1;
  }
}
