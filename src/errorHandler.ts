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

function sameError(left: unknown, right: unknown): boolean {
  const seen = new Map<Error, Error>();
  while (left instanceof Error && right instanceof Error) {
    if (seen.has(left)) return seen.get(left) === right;
    if (
      left.name !== right.name ||
      left.message !== right.message ||
      left.stack !== right.stack
    )
      return false;
    seen.set(left, right);
    left = left.cause;
    right = right.cause;
  }
  return Object.is(left, right);
}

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
      sameError(entry.raw, error),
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
      /\b(authorization|(?:refresh|access|auth|github)?[_-]?token|api[_-]?key|(?:(?:client|app|api)[_-]?)?secret|password)["']?\s*[:=]\s*(?:(?:Basic|Bearer)\s+)?(?:"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|[^\s&,;]+)/gi,
      "$1 [redacted]",
    );

function formatStack(error: Error): string {
  const syntax = error instanceof SyntaxError;
  const summary = syntax ? "SyntaxError" : error.toString();
  // Chromium includes the error message, which may span lines. Firefox starts with frames.
  let stack = error.stack ?? "";
  if (stack.startsWith(error.toString()))
    stack = stack.slice(error.toString().length).trimStart();
  const lines = [summary];
  for (const line of stack.split("\n")) {
    if (!/^(?:\s*at |[^@\s]*@).+:\d+:\d+\)?$/.test(line)) {
      if (!syntax && line) lines.push(line);
      continue;
    }
    // Only keep known bundle names. Other paths may contain user data.
    lines.push(
      line.replace(/\b[a-z][\w+.-]*:\/\/\S+(?=:\d+:\d+\)?$)/i, (url) => {
        const file = url.split(/[?#]/, 1)[0].split("/").pop() ?? "";
        return /^(?:main|polyfills|\d+)(?:\.[a-f0-9]{12})?\.js$/.test(file)
          ? file
          : "[URL]";
      }),
    );
  }
  return lines.join("\n");
}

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
        lines.push((seen.size ? "Caused by: " : "") + formatStack(error));
        seen.add(error);
        error = error.cause;
      }
      return redact(lines.join("\n"));
    })
    .join("\n\n");
}
