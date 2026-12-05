import { buildApp } from "./app.js";

const app = buildApp();
const port = Number(process.env.PORT ?? 3000);
const host = process.env.HOST ?? "0.0.0.0";

try {
  await app.listen({ port, host });
} catch {
  // Do not print potentially sensitive runtime details to standard output.
  process.exitCode = 1;
}
