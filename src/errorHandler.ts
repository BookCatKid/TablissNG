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
  const entry: ErrorLogEntry = {
    timestamp: new Date().toISOString(),
    message: detail,
    stack,
    raw: error,
  };
  if (!duplicate) errorLog = [...errorLog.slice(1 - MAX_ERRORS), entry];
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

// Exception text can include user-configured endpoints and credentials.
export const redact = (text: string) =>
  text
    .replace(/\b[a-z][\w+.-]*:\/\/[^\s"'<>]+/gi, "[URL]")
    .replace(/\b(Basic|Bearer)\s+[a-z0-9._~+/-]+=*/gi, "$1 [redacted]")
    .replace(
      /\b(authorization|(?:refresh|access|auth|github)?[_-]?token|api[_-]?key|password)["']?\s*[:=]\s*(?:(?:Basic|Bearer)\s+)?(?:"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|[^\s&,;]+)/gi,
      "$1 [redacted]",
    );

/** Format the entire error log as a shareable string */
export function formatErrorLog(): string {
  if (errorLog.length === 0) return "No errors recorded.";
  return errorLog
    .map((entry, i) => {
      const lines = [`--- Error ${i + 1} [${entry.timestamp}] ---`];
      let error = entry.raw;
      if (!(error instanceof SyntaxError) || entry.message !== error.message)
        lines.push(entry.message);
      const seen = new Set<Error>();
      while (error instanceof Error && !seen.has(error)) {
        const syntax = error instanceof SyntaxError;
        const summary = syntax ? "SyntaxError" : error.toString();
        const stack = syntax ? "" : error.stack || "";
        // Firefox stacks start with the first frame, Chromium includes the error.
        const detail = stack.startsWith(summary)
          ? stack
          : [summary, stack].filter(Boolean).join("\n");
        lines.push((seen.size ? "Caused by: " : "") + detail);
        seen.add(error);
        error = error.cause;
      }
      return redact(lines.join("\n"));
    })
    .join("\n\n");
}
