import { type FC, useContext, useEffect, useState } from "react";
import { defineMessages, useIntl } from "react-intl";

import { UiContext } from "../contexts/ui";
import { migrateMediaCache } from "../db/mediaCache";
import { migrate } from "../db/migrate";
import { cacheStorage, db, dbStorage } from "../db/state";
import { capture } from "../errorHandler";
import { useFavicon, useSystemTheme } from "../hooks";
import { Stream } from "../lib";
import { useValue } from "../lib/db/react";
import Dashboard from "./dashboard";
import { Settings } from "./settings";
import Errors from "./shared/Errors";
import StoreError from "./shared/StoreError";

type SettingsStorageError = {
  error: Error;
  operation: "load" | "save" | "migration";
};

const messages = defineMessages({
  pageTitle: {
    id: "app.pageTitle",
    description: "Page title that Tabliss displays in the title bar.",
    defaultMessage: "New Tab",
  },
  saveSettingsError: {
    id: "plugins.storageError.saveTitle",
    defaultMessage: "Couldn't save settings",
    description: "Title shown when settings storage cannot be written",
  },
  openSettingsError: {
    id: "app.error.openSettings",
    defaultMessage:
      "Cannot open settings storage. Your settings cannot be loaded or saved.",
    description: "Error message when settings storage cannot be opened",
  },
  partialSettings: {
    id: "app.error.partialSettings",
    defaultMessage:
      "Some synced settings are missing or damaged. Reload after sync finishes before editing them.",
    description: "Warning for incomplete sync data",
  },
  migrationWarning: {
    id: "app.error.migration",
    defaultMessage:
      "Some settings or uploads could not be restored. Close older tabs and reload to try again.",
    description: "Warning when migrating saved data fails",
  },
  saveCacheWarning: {
    id: "app.error.saveCache",
    defaultMessage: "Cannot save cache. Start up performance may be degraded.",
    description: "Warning message when cache cannot be saved",
  },
  openCacheWarning: {
    id: "app.error.openCache",
    defaultMessage: "Cannot open cache. Start up performance may be degraded.",
    description: "Warning message when cache storage cannot be opened",
  },
});

// Locale changes and Strict Mode can resubscribe while migration is running.
const storageReady = Promise.allSettled([dbStorage, cacheStorage]);
let migration: Promise<void> | undefined;
async function initializeStorage(incomplete: boolean) {
  if (!incomplete && !(await migrate())) return;
  await migrateMediaCache(!incomplete);
}

const Root: FC = () => {
  // Set page title
  const intl = useIntl();
  useEffect(() => {
    document.title = intl.formatMessage(messages.pageTitle);
  }, [intl]);

  // Wait for storage to be ready before displaying
  const [ready, setReady] = useState(false);
  const [storageError, setStorageError] = useState<SettingsStorageError | null>(
    null,
  );
  const themePreference = useValue(db, "themePreference");
  const systemIsDark = useSystemTheme();
  const accent = useValue(db, "accent");
  const highlightingEnabled = useValue(db, "highlightingEnabled");

  useEffect(() => {
    const isDark =
      themePreference === "system" ? systemIsDark : themePreference === "dark";
    document.body.classList.toggle("dark", isDark);
    document.body.classList.toggle(
      "no-highlight",
      highlightingEnabled === false,
    );
  }, [themePreference, systemIsDark, highlightingEnabled]);

  // Update CSS variable when accent color changes
  useEffect(() => {
    if (accent) {
      document.documentElement.style.setProperty("--accent-color", accent);
    }
  }, [accent]);

  useFavicon();

  useEffect(() => {
    const handleError = (
      error: unknown,
      message: string,
      operation: SettingsStorageError["operation"],
    ) => {
      const exception =
        error instanceof Error ? error : new Error(String(error));
      capture(exception, message);
      setStorageError({ error: exception, operation });
    };

    let active = true;
    const unsubscribers: Array<() => void> = [];
    const subscribe = async () => {
      const [config, cache] = await storageReady;
      if (!active) return;
      if (config.status === "fulfilled") {
        unsubscribers.push(
          Stream.subscribe(config.value.errors, (error) =>
            handleError(
              error,
              intl.formatMessage(messages.saveSettingsError),
              "save",
            ),
          ),
        );
        if (config.value.incomplete) {
          capture(
            new Error("Incomplete or corrupt sync storage"),
            intl.formatMessage(messages.partialSettings),
          );
        }
      } else {
        handleError(
          config.reason,
          intl.formatMessage(messages.openSettingsError),
          "load",
        );
      }
      if (cache.status === "fulfilled") {
        unsubscribers.push(
          Stream.subscribe(cache.value.errors, (error) =>
            capture(error, intl.formatMessage(messages.saveCacheWarning)),
          ),
        );
      } else {
        capture(cache.reason, intl.formatMessage(messages.openCacheWarning));
      }

      if (config.status === "fulfilled" && cache.status === "fulfilled") {
        try {
          await (migration ??= initializeStorage(!!config.value.incomplete));
        } catch (error) {
          if (active)
            handleError(
              error,
              intl.formatMessage(messages.migrationWarning),
              "migration",
            );
        }
      }
      if (active) setReady(true);
    };
    void subscribe();
    return () => {
      active = false;
      unsubscribers.forEach((unsubscribe) => unsubscribe());
    };
  }, [intl]);

  const { errors, settings, toggleErrors } = useContext(UiContext);

  return (
    <>
      {ready ? <Dashboard /> : null}
      {ready && settings ? <Settings /> : null}
      {errors ? <Errors onClose={toggleErrors} /> : null}
      {storageError ? (
        <StoreError
          error={storageError.error}
          operation={storageError.operation}
          onClose={() => setStorageError(null)}
        />
      ) : null}
    </>
  );
};

export default Root;
