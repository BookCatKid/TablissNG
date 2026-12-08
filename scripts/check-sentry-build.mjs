import { globSync, readFileSync } from "node:fs";
import { join } from "node:path";

const target = process.argv[2];
if (!["chromium", "firefox", "safari", "web"].includes(target)) {
  throw new Error("Specify a supported build target");
}

const dsn = process.env.SENTRY_DSN;
if (!dsn?.trim()) {
  if (process.env.REQUIRE_SENTRY_DSN === "true") {
    throw new Error(
      "SENTRY_DSN must be configured before publishing a release",
    );
  }
  console.log("Sentry is not configured for this non-release build");
  process.exit(0);
}

let parsed;
try {
  parsed = new URL(dsn);
} catch {
  // Report configuration errors without exposing the supplied value.
}
if (
  !parsed ||
  !["http:", "https:"].includes(parsed.protocol) ||
  !/^\w+$/.test(parsed.username) ||
  (parsed.password && !/^\w+$/.test(parsed.password)) ||
  !/^\d+$/.test(parsed.pathname.split("/").at(-1)) ||
  parsed.search ||
  parsed.hash ||
  dsn !== dsn.trim()
) {
  throw new Error("SENTRY_DSN must be a valid Sentry project DSN");
}

const directory = join("dist", target);
const embedded = globSync("**/*.js", { cwd: directory }).some((file) =>
  readFileSync(join(directory, file), "utf8").includes(dsn),
);
if (!embedded) {
  throw new Error(`SENTRY_DSN was not embedded in the ${target} build`);
}
console.log(`Verified Sentry configuration in the ${target} build`);
