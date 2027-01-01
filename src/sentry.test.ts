import { DB } from "./lib";

const sentry = {
  clients: 0,
  closed: 0,
  captured: [] as unknown[],
  options: undefined as Record<string, any> | undefined,
};

rstest.mock("@sentry/browser", () => ({
  BrowserClient: class {
    constructor(options: Record<string, any>) {
      sentry.clients += 1;
      sentry.options = options;
    }
    init() {}
    close() {
      sentry.closed += 1;
      return Promise.resolve(true);
    }
  },
  Scope: class {
    setClient() {}
    captureException(error: unknown) {
      sentry.captured.push(error);
    }
  },
  defaultStackParser: () => [],
  getDefaultIntegrations: () => [
    { name: "InboundFilters" },
    { name: "Breadcrumbs" },
    { name: "GlobalHandlers" },
    { name: "HttpContext" },
  ],
  makeFetchTransport: () => ({}),
}));

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

// `db/state.ts` touches browser storage APIs on import, so it has to be mocked.
const setup = async (crashReportingEnabled: boolean) => {
  rstest.resetModules();
  const db = DB.init({ crashReportingEnabled });
  rstest.doMock("./db/state", () => ({
    db,
    dbStorage: Promise.resolve(null),
  }));
  const { initSentry } = await import("./sentry");
  const { capture } = await import("./errorHandler");
  initSentry();
  return { db, capture };
};

beforeEach(() => {
  sentry.clients = 0;
  sentry.closed = 0;
  sentry.captured = [];
  sentry.options = undefined;
  (globalThis as any).SENTRY_DSN = "https://key@o0.ingest.sentry.io/0";
  (globalThis as any).VERSION = "1.0.0";
  (globalThis as any).DEV = false;
  (globalThis as any).BUILD_TARGET = "web";
});

test("does nothing without a DSN", async () => {
  (globalThis as any).SENTRY_DSN = undefined;
  const { capture } = await setup(true);
  capture(new Error("boom"));
  await tick();
  expect(sentry.clients).toBe(0);
  expect(sentry.captured).toHaveLength(0);
});

test("reports errors once settings confirm reporting is enabled", async () => {
  const { capture } = await setup(true);

  // Captured before storage resolves — buffered, then flushed on load.
  capture(new Error("startup crash"));
  await tick();
  expect(sentry.clients).toBe(1);
  expect(sentry.captured).toHaveLength(1);

  capture(new Error("later crash"));
  expect(sentry.captured).toHaveLength(2);
});

test("reports nothing when the user has opted out", async () => {
  const { capture } = await setup(false);
  capture(new Error("boom"));
  await tick();

  // The client must never be created, so nothing can leave the browser.
  expect(sentry.clients).toBe(0);
  expect(sentry.captured).toHaveLength(0);
});

test("opting out closes the client and drops later errors", async () => {
  const { db, capture } = await setup(true);
  await tick();

  capture(new Error("first"));
  expect(sentry.captured).toHaveLength(1);

  DB.put(db, "crashReportingEnabled", false);
  capture(new Error("second"));
  await tick();
  expect(sentry.closed).toBe(1);
  expect(sentry.captured).toHaveLength(1);

  DB.put(db, "crashReportingEnabled", true);
  capture(new Error("third"));
  await tick();
  expect(sentry.clients).toBe(2);
  expect(sentry.captured).toHaveLength(2);
});

test("beforeSend strips personal data and honours opt-out", async () => {
  const { db } = await setup(true);
  await tick();

  const beforeSend = sentry.options!.beforeSend as (event: any) => any;
  const debugMeta = {
    images: [
      { type: "sourcemap", code_file: "main.js", debug_id: "build-debug-id" },
    ],
  };
  const scrubbed = beforeSend({
    debug_meta: structuredClone(debugMeta),
    user: { ip_address: "1.2.3.4" },
    request: { url: "https://example.com/?secret=1", headers: {} },
    breadcrumbs: [{ message: "clicked" }],
    server_name: "host",
    extra: { debug: true },
    contexts: {
      browser: { name: "firefox" },
      culture: { locale: "en-AU", timezone: "Australia/Sydney" },
      trace: { trace_id: "abc" },
    },
  });

  expect(scrubbed.debug_meta).toEqual(debugMeta);
  expect(scrubbed.user).toBeUndefined();
  expect(scrubbed.request).toBeUndefined();
  expect(scrubbed.breadcrumbs).toBeUndefined();
  expect(scrubbed.server_name).toBeUndefined();
  expect(scrubbed.extra).toBeUndefined();
  expect(scrubbed.contexts.browser).toEqual({ name: "firefox" });
  expect(scrubbed.contexts.culture).toBeUndefined();
  expect(scrubbed.contexts.trace).toBeUndefined();

  DB.put(db, "crashReportingEnabled", false);
  expect(beforeSend({})).toBeNull();
});

test("keeps the original exception alongside a localized message", async () => {
  const { capture } = await setup(true);
  const error = new TypeError("broken", { cause: new Error("cause") });
  capture(error, "Could not save");
  await tick();
  expect(sentry.captured).toHaveLength(1);
  expect(sentry.captured[0]).toBe(error);
  const { getErrorLog } = await import("./errorHandler");
  expect(getErrorLog()[0].message).toBe("Could not save");
  for (let i = 0; i < 110; i++) capture(new Error(String(i)));
  expect(getErrorLog()).toHaveLength(100);
  expect(getErrorLog()[0].message).toBe("10");
});

test("a failure after opt-in is reported even when grouped in the local log", async () => {
  const { db, capture } = await setup(false);
  const error = new Error("failed");
  capture(error);
  await tick();
  DB.put(db, "crashReportingEnabled", true);
  await tick();
  expect(sentry.captured).toHaveLength(0);
  capture(error);
  expect(sentry.captured).toEqual([error]);
  const { getErrorLog } = await import("./errorHandler");
  expect(getErrorLog()).toHaveLength(1);
});

test("keeps cancellations, permission denials and offline fetches local", async () => {
  const { capture } = await setup(true);
  await tick();
  rstest.stubGlobal("navigator", { onLine: false });
  try {
    capture(new DOMException("Cancelled", "AbortError"));
    capture(new DOMException("Blocked", "NotAllowedError"));
    capture(new TypeError("Failed to fetch"));
    const bug = new ReferenceError("fetchData is not defined");
    capture(bug);
    expect(sentry.captured).toEqual([bug]);
  } finally {
    rstest.unstubAllGlobals();
  }
});

test("redacts endpoints and credentials from exception chains", async () => {
  await setup(true);
  await tick();
  const event = sentry.options!.beforeSend({
    message: "request to https://private.example/path?token=test",
    exception: {
      values: [
        { value: "token=abc" },
        { value: "authToken=abc GITHUB_TOKEN=xyz" },
        { type: "SyntaxError", value: "Unexpected token in private response" },
        { value: "Authorization: Bearer xyz" },
        { value: "Authorization: Basic abc123" },
        { value: "refresh_token=abc" },
        { value: '{"password":"private value"}' },
        { value: "Unexpected token '<'" },
      ],
    },
  });
  expect(event.message).toBe("Syntax error");
  expect(event.exception.values.map((v: { value: string }) => v.value)).toEqual(
    [
      "token [redacted]",
      "authToken [redacted] GITHUB_TOKEN [redacted]",
      "Syntax error",
      "Authorization [redacted]",
      "Authorization [redacted]",
      "refresh_token [redacted]",
      '{"password [redacted]}',
      "Unexpected token '<'",
    ],
  );
});

test("copied reports include nested causes once and redact private data", async () => {
  const { capture } = await setup(false);
  const { formatErrorLog } = await import("./errorHandler");
  const cause = new Error(
    "Quota exceeded at https://private.example/path:99:88",
  );
  cause.stack = "save@moz-extension://example/main.js:12:34";
  const wrapper = new Error("Write failed", { cause });
  wrapper.stack =
    "Error: Write failed\n    at write (https://private.example/main.123456abcdef.js?q=private:7:11)\n    at https://private.example/private.js:5:6";
  cause.cause = wrapper;
  capture(wrapper, "Could not save");
  capture(new SyntaxError("Unexpected token in private response"));
  const report = formatErrorLog();
  expect(report).toContain("Could not save");
  expect(report).toContain("Caused by: Error: Quota exceeded at [URL]");
  expect(report).toContain("write (main.123456abcdef.js:7:11)");
  expect(report).toContain("at [URL]:5:6");
  expect(report).toContain("save@main.js:12:34");
  expect(report).not.toContain("99:88");
  expect(report.match(/Caused by:/g)).toHaveLength(1);
  expect(report).not.toContain("private");
});

test("strips search parameters from source locations and secrets from reports", async () => {
  const { capture } = await setup(true);
  await tick();
  const message =
    'client_secret=private {"apiSecret":"private value"} https://example.org/private';
  const frame = {
    filename: "https://example.org/search?q=private",
    abs_path: "main.js#private",
    lineno: 12,
    colno: 4,
  };
  const event = sentry.options!.beforeSend({
    message,
    exception: {
      values: [{ value: message, stacktrace: { frames: [frame] } }],
    },
  });
  expect(JSON.stringify(event)).not.toContain("private");
  expect(event.exception.values[0].stacktrace.frames[0]).toEqual({
    filename: "https://example.org/search",
    abs_path: "main.js",
    lineno: 12,
    colno: 4,
  });
  capture(new Error(message));
  const { formatErrorLog } = await import("./errorHandler");
  expect(formatErrorLog()).not.toContain("private");
});

test("keeps distinct nested causes even when browser stacks match", async () => {
  const { capture } = await setup(false);
  const { getErrorLog } = await import("./errorHandler");
  for (const message of ["quota", "unavailable", "quota"]) {
    const cause = new Error(message);
    const write = new Error("write", { cause });
    const save = new Error("save", { cause: write });
    cause.stack = write.stack = save.stack = "save@main.js:1:2";
    capture(save);
  }
  expect(getErrorLog()).toHaveLength(2);
});

test("copied syntax errors retain source positions without parser text", async () => {
  const { capture } = await setup(false);
  const { formatErrorLog } = await import("./errorHandler");
  const error = new SyntaxError("private\nresponse");
  error.stack =
    error.toString() +
    "\n    at parse (https://example.org/app.js?q=private:12:9)";
  capture(error);
  const firefox = new SyntaxError("private");
  firefox.stack = "read@moz-extension://example/main.js:22:3";
  capture(firefox);
  const report = formatErrorLog();
  expect(report).toContain("parse ([URL]:12:9)");
  expect(report).toContain("read@main.js:22:3");
  expect(report).not.toMatch(/private|response/);
});
