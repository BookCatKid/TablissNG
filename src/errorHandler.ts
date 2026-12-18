export type ErrorLogEntry = {
  timestamp: string;
  message: string;
  stack?: string;
  raw?: unknown;
};

let errorLog: ErrorLogEntry[] = [];
const MAX_ERRORS = 100;
const listeners: Array<(entry: ErrorLogEntry) => void> = [];

/** Subscribe to new error log entries. Returns an unsubscribe function. */
export function onError(listener: (entry: ErrorLogEntry) => void): () => void {
  listeners.push(listener);
  return () => {
    const idx = listeners.indexOf(listener);
    if (idx >= 0) listeners.splice(idx, 1);
  };
}

const causeStack = (value: unknown) =>
  value instanceof Error && value.cause instanceof Error
    ? value.cause.stack
    : undefined;

/** Record an error to the in-memory log */
export function capture(error: unknown, message?: string): void {
  const detail =
    message ?? (error instanceof Error ? error.message : String(error));
  const stack = error instanceof Error ? error.stack : undefined;
  const now = Date.now();
  const duplicate = errorLog.some(
    (entry) =>
      now - Date.parse(entry.timestamp) < 60_000 &&
      entry.message === detail &&
      entry.stack === stack &&
      causeStack(entry.raw) === causeStack(error),
  );
  if (duplicate) return;
  const entry: ErrorLogEntry = {
    timestamp: new Date().toISOString(),
    message: detail,
    stack,
    raw: error,
  };
  errorLog = [...errorLog.slice(1 - MAX_ERRORS), entry];
  for (const fn of listeners) {
    try {
      fn(entry);
    } catch {
      // Prevent a failing listener from blocking others
    }
  }
}

/** Get all recorded error log entries */
export function getErrorLog(): ReadonlyArray<ErrorLogEntry> {
  return errorLog;
}

/** Format the entire error log as a shareable string */
export function formatErrorLog(): string {
  if (errorLog.length === 0) {
    return "No errors recorded.";
  }
  return errorLog
    .map(
      (entry, i) =>
        `--- Error ${i + 1} [${entry.timestamp}] ---\n${entry.message}${entry.stack ? `\n${entry.stack}` : ""}`,
    )
    .join("\n\n");
}
