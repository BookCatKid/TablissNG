import * as Sentry from "@sentry/browser";

import { db, dbStorage } from "./db/state";
import { onError } from "./errorHandler";
import { DB } from "./lib";

/** Max errors held while waiting for settings storage to load. */
const MAX_BUFFERED_ERRORS = 20;

const reportingEnabled = () => DB.get(db, "crashReportingEnabled");

// Trello places the access token in the revocation path.
const cleanUrl = (url: string) =>
  url
    .split(/[?#]/, 1)[0]
    .replace(/^((?:https?:)?\/\/)[^/]*@/i, "$1")
    .replace(/\/1\/tokens\/[^/]+/, "/1/tokens/[redacted]");

function startReporting() {
  Sentry.init({
    dsn: SENTRY_DSN,
    // main.tsx already captures browser errors. Session tracking would
    // also send reports on error-free tabs.
    defaultIntegrations: Sentry.getDefaultIntegrations({}).filter(
      ({ name }) =>
        !["BrowserSession", "GlobalHandlers", "BrowserApiErrors"].includes(
          name,
        ),
    ),
    integrations: [
      Sentry.breadcrumbsIntegration({
        fetch: true,
        console: false,
        dom: false,
        history: false,
        sentry: false,
        xhr: false,
      }),
    ],
    release: `tablissng@${VERSION}`,
    environment: "production",
    dist: BUILD_TARGET,
    sendClientReports: false,
    attachStacktrace: true,
    enhanceFetchErrorMessages: "report-only",
    beforeBreadcrumb(crumb) {
      if (crumb.data?.url) {
        crumb.data.url = cleanUrl(crumb.data.url);
      }
      return crumb;
    },
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: { request: false, response: false },
      urlQueryParams: false,
      stackFrameVariables: false,
    },
    beforeSend(event) {
      if (!reportingEnabled()) return null;
      delete event.request?.headers?.Referer;
      return event;
    },
  });

  return onError(({ raw }) => Sentry.captureException(raw));
}

export async function initSentry() {
  if (!SENTRY_DSN || DEV) return;

  // Wait for the saved preference before initializing the SDK.
  const pending: unknown[] = [];
  const stopBuffering = onError(({ raw }) => {
    if (pending.length < MAX_BUFFERED_ERRORS) pending.push(raw);
  });
  try {
    await dbStorage;
  } catch {
    return;
  } finally {
    stopBuffering();
  }

  let unsubscribe = reportingEnabled() ? startReporting() : undefined;
  if (unsubscribe) {
    for (const error of pending) Sentry.captureException(error);
  }

  DB.listen(db, ([key]) => {
    if (key !== "crashReportingEnabled") return;
    if (reportingEnabled()) {
      unsubscribe ??= startReporting();
    } else if (unsubscribe) {
      unsubscribe();
      unsubscribe = undefined;
      void Sentry.close();
      Sentry.getCurrentScope().setClient(undefined);
      Sentry.getIsolationScope().clearBreadcrumbs();
    }
  });
}
