export interface ClosableHttpApplication {
  close(): Promise<void>;
}

export interface ClosableDatabasePool {
  end(): Promise<void>;
}

export class ApiShutdownError extends Error {
  readonly failures: readonly unknown[];

  constructor(failures: readonly unknown[]) {
    super("One or more API resources could not be closed");
    this.name = "ApiShutdownError";
    this.failures = failures;
  }
}

/**
 * Owns the HTTP application and its single PostgreSQL pool.
 * Shutdown is ordered, exhaustive and safe to request more than once.
 */
export class ApiRuntime {
  private shutdownPromise: Promise<void> | undefined;

  constructor(
    private readonly app: ClosableHttpApplication,
    private readonly pool: ClosableDatabasePool,
  ) {}

  get isClosing(): boolean {
    return this.shutdownPromise !== undefined;
  }

  close(): Promise<void> {
    this.shutdownPromise ??= this.closeResources();
    return this.shutdownPromise;
  }

  private async closeResources(): Promise<void> {
    const failures: unknown[] = [];

    try {
      await this.app.close();
    } catch (error) {
      failures.push(error);
    }

    try {
      await this.pool.end();
    } catch (error) {
      failures.push(error);
    }

    if (failures.length > 0) {
      throw new ApiShutdownError(failures);
    }
  }
}

export type ShutdownSignal = "SIGINT" | "SIGTERM";

export interface ShutdownSignalSource {
  on(signal: ShutdownSignal, listener: () => void): unknown;
  off(signal: ShutdownSignal, listener: () => void): unknown;
  exitCode?: string | number | null;
}

/**
 * Installs process signal handlers without forcing process.exit().
 * The runtime owns idempotency; repeated signals share one shutdown.
 */
export function installShutdownHandlers(
  runtime: Pick<ApiRuntime, "close">,
  signalSource: ShutdownSignalSource = process,
): () => void {
  let installed = true;
  const uninstall = (): void => {
    if (!installed) return;
    installed = false;
    signalSource.off("SIGINT", handleSignal);
    signalSource.off("SIGTERM", handleSignal);
  };

  const handleSignal = (): void => {
    void runtime.close().then(
      uninstall,
      () => {
        signalSource.exitCode = 1;
        uninstall();
      },
    );
  };

  signalSource.on("SIGINT", handleSignal);
  signalSource.on("SIGTERM", handleSignal);

  return uninstall;
}
