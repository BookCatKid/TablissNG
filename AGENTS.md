# AGENTS.md

- Follow the patterns used by existing widgets.
- Keep implementations simple. Avoid unnecessary abstractions,
  intermediate types, and separate files for trivial logic.
- Only add comments that explain non-obvious decisions.
- Avoid excessive or redundant tests.
- Leave translations to translators. Only add English source strings
  and run `pnpm run translations`.
- Do not add backwards compatibility, migrations, or fallbacks for
  unreleased code. Only handle legacy behavior that actually exists
  in released versions.
