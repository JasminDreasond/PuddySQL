# Maintaining PuddySQL

This checkout builds the Node.js package `puddysql`. For application code, start
with [the integration guide](docs/usage.md). For changes to the library, follow
the call from the public entry point to the relevant module in `src/`.

## Where behavior lives

- `index.mjs` exposes a default class with static members. Check `package.json`
  exports separately. For example, Engine has its own subpath.
- `PuddySqlInstance.mjs` extends `PuddySqlEngine.mjs`. Trace connection setup,
  the table registry and teardown in Instance, engine selection and connection
  error handling in Engine, and driver imports in `Modules.mjs`.
- `Instance.initTable` constructs a `PuddySqlQuery`. Start in `PuddySqlQuery.mjs`
  for table DDL, CRUD, filters, joins and pagination. Check `Utils.mjs` for shared
  helpers and `PuddySqlTags.mjs` for tag syntax. Check both SQLite and PostgreSQL
  branches when changing SQL or parameter ordering.
- For migrations, trace `Instance.startMigration` into `PuddySqlMigrator.mjs`
  and check event names in `PuddySqlEvents.mjs`.
- Edit source JSDoc for declaration changes. TypeScript emits declarations,
  Rollup builds Node entry points and webpack bundles the tags entry in
  `src/build/`. Both `src/tiny-modules/` and `dist/` are generated.

## Verify a change

1. Install with `npm ci` on a fresh checkout. Run `npm run build:essentials`
   before importing source directly to generate the local helper.
2. Add regression cases in `test/index.mjs` using the source import.
   Run `node test/index.mjs --regressions-only` for a focused pass.
3. Run `npm run build` then `npm test` to include the built SQLite example
   and CommonJS and Babel checks. SQLite results alone do not verify PostgreSQL.
4. Edit `build/exports.json` to change public imports. Run `npm run sync-exports`
   to regenerate `package.json` including the `.js` aliases. The build runs this
   automatically. Use `npm run check:sync-exports` to verify without writing.
5. For public changes, update the matching guide in `docs/`, check entry points
   in `package.json` and Rollup, and review generated declarations. The build
   combines `docs/usage.md` with the export map in `dist/AGENTS.md`.
   Inspect `npm pack --dry-run` for the guides and all exported files.

## Maintaining JSDoc versions

Run `npm run check-since` to find missing `@since` tags, including class members.
Preview inferred versions with `npm run check-since:fix -- --dry-run` and review
them before running `npm run check-since:fix`. Preview removal with
`npm run remove-since -- --dry-run`. Running `npm run remove-since` removes
tags throughout `src/`, including generated files in `src/tiny-modules/`.
Run `npm run build:essentials` to regenerate those files.
