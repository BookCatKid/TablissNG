const object = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

const string = (value: unknown): value is string =>
  typeof value === "string" && value.length > 0;

/** Validate the shared settings envelope before replacing the current store. */
export function validateImport(dump: Record<string, unknown>): void {
  const fail = () => {
    throw new TypeError("Invalid settings");
  };
  const plugin = (value: unknown, kind: string) => {
    if (
      !object(value) ||
      !string(value.id) ||
      !string(value.key) ||
      !value.key.startsWith(`${kind}/`) ||
      !object(value.display)
    ) {
      fail();
      return;
    }
    if (kind === "widget") {
      if (
        typeof value.order !== "number" ||
        !Number.isFinite(value.order) ||
        ![
          "topLeft",
          "topCentre",
          "topRight",
          "middleLeft",
          "middleCentre",
          "middleRight",
          "bottomLeft",
          "bottomCentre",
          "bottomRight",
          "free",
        ].includes(value.display.position as string)
      )
        fail();
    }
  };
  plugin(dump.background, "background");
  for (const [key, value] of Object.entries(dump)) {
    if (key.startsWith("widget/") && value !== null) plugin(value, "widget");
    if (
      [
        "focus",
        "highlightingEnabled",
        "hideSettingsIcon",
        "autoHideSettings",
        "crashReportingEnabled",
      ].includes(key) &&
      typeof value !== "boolean"
    )
      fail();
    if (key === "accent" && typeof value !== "string") fail();
    if (
      key === "themePreference" &&
      !["light", "dark", "system"].includes(value as string)
    )
      fail();
    if (
      key === "settingsIconPosition" &&
      ![
        "topLeft",
        "topCentre",
        "topRight",
        "bottomLeft",
        "bottomCentre",
        "bottomRight",
      ].includes(value as string)
    )
      fail();
    if (key === "locale") {
      if (!string(value)) fail();
      Intl.getCanonicalLocales(value as string);
    }
    if (key === "timeZone" && value !== null) {
      if (!string(value)) fail();
      new Intl.DateTimeFormat("en", { timeZone: value as string });
    }
    if (
      key === "favicon" &&
      (!object(value) ||
        ![
          "default",
          "size32",
          "size48",
          "size96",
          "size128",
          "custom",
          "url",
        ].includes(value.mode as string) ||
        typeof value.url !== "string" ||
        (value.data !== null && typeof value.data !== "string"))
    )
      fail();
  }
  // Plugin-specific data remains versioned and interpreted by each plugin.
}
