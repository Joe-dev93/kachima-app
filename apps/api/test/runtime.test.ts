import test from "node:test";
import assert from "node:assert/strict";

import {
  ApiRuntime,
  ApiShutdownError,
  installShutdownHandlers,
  type ShutdownSignal,
  type ShutdownSignalSource,
} from "../src/runtime.js";

class FakeSignalSource implements ShutdownSignalSource {
  exitCode: string | number | null | undefined;
  private readonly listeners = new Map<ShutdownSignal, Set<() => void>>([
    ["SIGINT", new Set()],
    ["SIGTERM", new Set()],
  ]);

  on(signal: ShutdownSignal, listener: () => void): this {
    this.listeners.get(signal)?.add(listener);
    return this;
  }

  off(signal: ShutdownSignal, listener: () => void): this {
    this.listeners.get(signal)?.delete(listener);
    return this;
  }

  emit(signal: ShutdownSignal): void {
    for (const listener of this.listeners.get(signal) ?? []) listener();
  }

  listenerCount(signal: ShutdownSignal): number {
    return this.listeners.get(signal)?.size ?? 0;
  }
}

test("runtime closes Fastify before PostgreSQL", async () => {
  const calls: string[] = [];
  const runtime = new ApiRuntime(
    { async close() { calls.push("http"); } },
    { async end() { calls.push("postgres"); } },
  );

  await runtime.close();

  assert.deepEqual(calls, ["http", "postgres"]);
});

test("concurrent and repeated close calls share one shutdown operation", async () => {
  let releaseHttp!: () => void;
  const httpGate = new Promise<void>((resolve) => { releaseHttp = resolve; });
  let httpCloseCount = 0;
  let poolEndCount = 0;
  const runtime = new ApiRuntime(
    {
      async close() {
        httpCloseCount += 1;
        await httpGate;
      },
    },
    {
      async end() {
        poolEndCount += 1;
      },
    },
  );

  const first = runtime.close();
  const second = runtime.close();
  assert.equal(first, second);

  releaseHttp();
  await Promise.all([first, second, runtime.close()]);

  assert.equal(httpCloseCount, 1);
  assert.equal(poolEndCount, 1);
});

test("PostgreSQL is still closed when Fastify close fails", async () => {
  const calls: string[] = [];
  const httpFailure = new Error("http close failed");
  const runtime = new ApiRuntime(
    {
      async close() {
        calls.push("http");
        throw httpFailure;
      },
    },
    {
      async end() {
        calls.push("postgres");
      },
    },
  );

  await assert.rejects(runtime.close(), (error: unknown) => {
    assert.ok(error instanceof ApiShutdownError);
    assert.deepEqual(error.failures, [httpFailure]);
    return true;
  });
  assert.deepEqual(calls, ["http", "postgres"]);
});

test("runtime preserves both shutdown failures", async () => {
  const httpFailure = new Error("http close failed");
  const poolFailure = new Error("postgres close failed");
  const runtime = new ApiRuntime(
    { async close() { throw httpFailure; } },
    { async end() { throw poolFailure; } },
  );

  await assert.rejects(runtime.close(), (error: unknown) => {
    assert.ok(error instanceof ApiShutdownError);
    assert.deepEqual(error.failures, [httpFailure, poolFailure]);
    return true;
  });
});

test("signal handlers share one shutdown and can be uninstalled", async () => {
  const signals = new FakeSignalSource();
  let httpCloseCount = 0;
  let poolEndCount = 0;
  let releaseClose!: () => void;
  const closeGate = new Promise<void>((resolve) => { releaseClose = resolve; });
  const runtime = new ApiRuntime(
    {
      async close() {
        httpCloseCount += 1;
        await closeGate;
      },
    },
    {
      async end() {
        poolEndCount += 1;
      },
    },
  );
  const uninstall = installShutdownHandlers(runtime, signals);

  assert.equal(signals.listenerCount("SIGINT"), 1);
  assert.equal(signals.listenerCount("SIGTERM"), 1);

  signals.emit("SIGINT");
  signals.emit("SIGTERM");
  releaseClose();
  await new Promise<void>((resolve) => setImmediate(resolve));

  assert.equal(httpCloseCount, 1);
  assert.equal(poolEndCount, 1);
  assert.equal(signals.exitCode, undefined);

  uninstall();
  assert.equal(signals.listenerCount("SIGINT"), 0);
  assert.equal(signals.listenerCount("SIGTERM"), 0);
});

test("signal handler marks the process unsuccessful when shutdown fails", async () => {
  const signals = new FakeSignalSource();
  const uninstall = installShutdownHandlers(
    {
      async close() {
        throw new Error("shutdown failed");
      },
    },
    signals,
  );

  signals.emit("SIGTERM");
  await new Promise<void>((resolve) => setImmediate(resolve));

  assert.equal(signals.exitCode, 1);
  uninstall();
});
