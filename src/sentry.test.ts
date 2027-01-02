import { DB } from "./lib";

const sentry = {
  clients: 0,
  closed: 0,
  captured: [] as unknown[],
  options: undefined as Record<string, any> | undefined,
};

rstest.mock("@sentry/browser", () => ({
  getDefaultIntegrations: () => [
    { name: "BrowserSession" },
    { name: "GlobalHandlers" },
    { name: "BrowserApiErrors" },
    { name: "HttpContext" },
  ],
  breadcrumbsIntegration: (options: unknown) => ({
    name: "Breadcrumbs",
    options,
  }),
  init(options: Record<string, any>) {
    sentry.clients++;
    sentry.options = options;
  },
  close() {
    sentry.closed++;
    return Promise.resolve(true);
  },
  captureException(error: unknown) {
    sentry.captured.push(error);
  },
  getIsolationScope: () => ({ clearBreadcrumbs() {} }),
  getCurrentScope: () => ({ setClient() {} }),
}));

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

// `db/state.ts` touches browser storage APIs on import, so it has to be mocked.
const setup = async (
  crashReportingEnabled: boolean,
  dbStorage = Promise.resolve(),
) => {
  rstest.resetModules();
  const db = DB.init({ crashReportingEnabled });
  rstest.doMock("./db/state", () => ({
    db,
    dbStorage,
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

test("passes buffered and live values directly to Sentry", async () => {
  const storage = Promise.withResolvers<void>();
  const { capture } = await setup(true, storage.promise);
  const startup = { code: 42 };
  capture(startup);
  expect(sentry.captured).toHaveLength(0);
  storage.resolve();
  await tick();
  expect(sentry.captured[0]).toBe(startup);

  capture("later crash");
  expect(sentry.captured[1]).toBe("later crash");
});

test("discards startup errors when storage fails and keeps local logging", async () => {
  const storage = Promise.withResolvers<void>();
  const { capture } = await setup(true, storage.promise);
  capture(new Error("startup"));
  storage.reject(new Error("storage failed"));
  await tick();
  capture(new Error("later"));
  const { getErrorLog } = await import("./errorHandler");
  expect(getErrorLog().map((entry) => entry.message)).toEqual([
    "startup",
    "later",
  ]);
  expect(sentry.clients).toBe(0);
  expect(sentry.captured).toHaveLength(0);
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

test("keeps SDK diagnostics and honours opt-out before sending", async () => {
  const { db } = await setup(true);
  await tick();
  const { beforeSend } = sentry.options!;
  const event = {
    message: "Unexpected token",
    exception: {
      values: [
        {
          type: "SyntaxError",
          value: "Unexpected token",
          stacktrace: { frames: [{ filename: "main.js?build=1" }] },
        },
      ],
    },
    extra: { debug: true },
    server_name: "host",
    contexts: { culture: { locale: "en-AU" }, trace: { trace_id: "abc" } },
  };
  expect(beforeSend(structuredClone(event))).toEqual(event);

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

test("reports offline fetch failures, cancellations and permission denials", async () => {
  const { capture } = await setup(true);
  await tick();
  rstest.stubGlobal("navigator", { onLine: false });
  try {
    const errors = [
      new DOMException("Cancelled", "AbortError"),
      new DOMException("Blocked", "NotAllowedError"),
      new Error("Permission denied"),
      new TypeError("Failed to fetch"),
    ];
    for (const error of errors) capture(error);
    expect(sentry.captured).toEqual(errors);
  } finally {
    rstest.unstubAllGlobals();
  }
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

test("redacts credentials and URLs in copied reports", async () => {
  const { capture } = await setup(false);
  capture(
    new Error(
      'client_secret=private {"apiSecret":"private value"} https://example.org/api?q=private',
    ),
  );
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

test("leaves browser errors to the local handler and disables session reporting", async () => {
  await setup(true);
  await tick();
  expect(sentry.options!.defaultIntegrations).toEqual([
    { name: "HttpContext" },
  ]);
});

test("keeps the raw user agent and fetch route without credentials", async () => {
  await setup(true);
  await tick();
  const { integrations, beforeBreadcrumb, beforeSend } = sentry.options!;
  expect(integrations).toContainEqual({
    name: "Breadcrumbs",
    options: expect.objectContaining({ fetch: true }),
  });
  const ua = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Firefox/162.0";
  const crumb = beforeBreadcrumb({
    category: "fetch",
    data: {
      url: "https://user:secret@api.trello.com/1/tokens/secret/?key=secret#secret",
      method: "DELETE",
      status_code: 403,
    },
  });
  const event = beforeSend({
    request: {
      url: "https://example.org/newtab?view=home",
      headers: { "User-Agent": ua, Referer: "secret" },
    },
    breadcrumbs: [crumb],
  });
  expect(event.request).toEqual({
    url: "https://example.org/newtab?view=home",
    headers: { "User-Agent": ua },
  });
  expect(event.breadcrumbs[0].data).toEqual({
    url: "https://api.trello.com/1/tokens/[redacted]/",
    method: "DELETE",
    status_code: 403,
  });
  const relative = beforeBreadcrumb({
    category: "fetch",
    data: { url: "//user:secret@example.org/@name" },
  });
  expect(relative.data.url).toBe("//example.org/@name");
  const withoutUrl = { category: "fetch" };
  expect(beforeBreadcrumb(withoutUrl)).toBe(withoutUrl);
  expect(JSON.stringify(event)).not.toContain("secret");
});
