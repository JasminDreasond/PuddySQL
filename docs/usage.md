# Integrating PuddySQL in Node.js and browsers

Read this guide when adding or changing application code that uses `puddysql`.
Check the project's package manager, installed version, module format, database
engine, existing schema and migration owner first. Reuse the application's
connection and shutdown hooks. Keep changes in the application. Dependencies
under `node_modules` can be replaced on install.

## Install only the selected engine

Drivers are optional peer dependencies. Install them as runtime dependencies
of the application or workspace that imports PuddySQL. On upgrade, declare
any drivers previously supplied transitively. Keep existing compatible
versions and the project's lockfile. For npm choose the matching command.

| Use | Install |
| --- | --- |
| SQLite WASM (browser or Node.js 22+) | `npm install puddysql @sqlite.org/sqlite-wasm` |
| Native SQLite | `npm install puddysql sqlite@5 sqlite3@5` |
| PostgreSQL | `npm install puddysql pg@8` |
| Both Node.js drivers | `npm install puddysql pg@8 sqlite@5 sqlite3@5` |
| Helpers only, e.g. Tags | `npm install puddysql` |

Check the installed package's peerDependencies for exact ranges. For example,
to upgrade the native SQLite driver separately use `npm install sqlite3@6`
on a compatible Node platform and rerun the SQLite tests. The sqlite package
provides the promise wrapper. The sqlite3 package supplies the native driver.
The pg client version is independent of the PostgreSQL server version.
Keep credentials and database access on the server.

If a native driver fails to load, its root and Modules exports are undefined.
Initialization of that engine reports the install command. Inspect the
error's cause for a missing dependency or a native binary mismatch. Check
`npm ls puddysql pg sqlite sqlite3` for duplicate versions when passing an
external pool or database handle. Instance checks driver class identity.

## SQLite WASM in the browser

Use an ESM bundler that honors the `browser` export condition and serves
the driver's `sqlite3.wasm` asset. The browser build excludes Node.js drivers.
For an unbundled example, run `npm run dev` from a repository checkout
with development dependencies installed. Open http://127.0.0.1:4173/ to run
the browser suite. Select **Worker · OPFS** or open
[the worker lab](http://127.0.0.1:4173/?mode=worker) to run the console through
the proxy. Each mode has its own persistent database. The local server generates an import map from the package
exports and serves the WASM file with the `application/wasm` MIME type.

```js
import PuddySql from 'puddysql';

const db = new PuddySql.Instance();
await db.initSqliteWasm();
try {
  await db.run('CREATE TABLE notes (body TEXT)', []);
  await db.run('INSERT INTO notes VALUES ($1)', ['Hello']);
  console.log(await db.all('SELECT body FROM notes'));
} finally {
  await db.destroy();
}
```

The driver loads on demand. The in-memory database disappears on close or
page reload. To control storage, open an OO1 database with the driver and
pass it to `db.setSqliteWasm(connection)` instead of calling `initSqliteWasm()`.
`getDb()` returns that connection and `destroy()` closes it. Both SQLite
drivers report `sqlite3` from `getSqlEngine()`. WASM executes synchronously
inside the promise API. Run heavy queries in a worker to keep the UI responsive.

### Main thread without OPFS

Call `await db.initSqliteWasm({ filename: '/notes.sqlite3', flags: 'ct' })`
to open a named file in the WASM virtual filesystem. The OO1 flags here
enable creation and SQL tracing. Omit `flags` for the driver defaults.
The virtual file does not survive a page reload.

### Dedicated worker with OPFS

Serve the page and worker over HTTPS or localhost with these response headers
for [SQLite OPFS](https://sqlite.org/wasm/doc/trunk/persistence.md).

```http
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Embedder-Policy: require-corp
```

Bundle the worker as an ES module and serve the driver's WASM and
`sqlite3-opfs-async-proxy.js` assets. Workers do not inherit page import maps.
Use a bundler that handles module workers created with `new URL(..., import.meta.url)`.
The packaged worker runs SQLite while the instance stays on the page.

```js
import PuddySql from 'puddysql';

const db = new PuddySql.Instance();
await db.initSqliteWasmWorker({ opfs: true, filename: '/notes.sqlite3' });
try {
  await db.run('CREATE TABLE IF NOT EXISTS notes (body TEXT)', []);
  await db.run('INSERT INTO notes VALUES ($1)', ['Hello']);
  console.log(await db.all('SELECT body FROM notes'));
} finally {
  await db.destroy();
}
```

OPFS requires an absolute path and initialization rejects if OPFS is unavailable.
Use `await db.initSqliteWasmWorker()` for an in-memory worker.

To serve the worker at a custom URL, bundle an entry containing
`import 'puddysql/Worker';` and replace the initialization call above with
the following code. The worker script and its dependencies must be accessible
to a module worker.

```js
await db.initSqliteWasmWorker({
  workerUrl: '/assets/notes-worker.js',
  workerOptions: { name: 'notes', credentials: 'same-origin' },
  opfs: true,
  filename: '/notes.sqlite3',
});
```

`workerUrl` accepts a string or a `URL`. Relative strings resolve against the
page. Use `new URL('./notes-worker.js', import.meta.url)` for a module-relative
path. Omit the option to use the packaged worker.

The optional `workerOptions` object configures the browser's `Worker` constructor.
The default type is `'module'`. Use `workerOptions: { type: 'classic' }` only
with a custom `workerUrl` serving a classic-compatible bundle of the proxy.

You can also create the worker yourself from the same entry.

```js
const worker = new Worker(new URL('./notes-worker.js', import.meta.url), { type: 'module' });
await db.setSqliteWasmWorker(worker, { opfs: true, filename: '/notes.sqlite3' });
```

Use one fresh dedicated worker per instance. PuddySQL owns its message handlers
and terminates it after closing the database. Use the instance for queries.
`getDb()` returns the proxy in this mode. For direct OO1 access inside your
own worker, use `initSqliteWasm` there.

## Working SQLite integration

Run this as an ES module. It creates an isolated database, exercises an upsert,
a filtered page and a parameterized read, then closes the database.

```js
import PuddySql from 'puddysql';
import assert from 'node:assert/strict';

const db = new PuddySql.Instance();
await db.initSqlite3();
try {
  const users = await db.initTable({ name: 'users', id: 'id', order: 'id ASC' }, [
    ['id', 'INTEGER', 'PRIMARY KEY'],
    ['name', 'TEXT', 'NOT NULL'],
    ['tags', 'TAGS'],
  ]);
  await users.set(1, { name: 'Ada', tags: ['author'] });
  assert.equal((await users.get(1))?.name, 'Ada');

  const page = await users.search({
    q: { column: 'name', value: 'Ada' },
    tagsQ: { column: 'tags', include: ['author'] },
    perPage: 10,
    page: 1,
  });
  assert.equal(page.totalItems, 1);
  assert.equal(page.items[0].id, 1);

  const row = await db.get('SELECT name FROM users WHERE id = $1', [1]);
  assert.equal(row?.name, 'Ada');
} finally {
  await db.destroy();
}
```

For CommonJS use `const PuddySql = require('puddysql')` and put asynchronous
work inside an async function. The default export is a static namespace.
Constructing it throws. Use exact public subpaths such as
`import Instance from 'puddysql/Instance'`. Each public subpath also accepts
the `.js` suffix. For example, `puddysql/Instance.js` resolves to the same module.
Avoid deep imports into dist.

## Connection ownership and diagnostics

- Create one Instance per independent database connection or pool. Initialize
  once before serving requests. For a service, close after pending work drains
  at shutdown. For a job, use the example's finally block. Create a fresh
  Instance to reconnect. Engine selection is permanent.
- Native SQLite defaults to `:memory:` and loses data on close. For persistence call
  `await db.initSqlite3(filePath)` with a stable path in a writable directory.
- PostgreSQL accepts pg Pool options. After validating the application's
  environment, use `await db.initPostgre({ connectionString: process.env.DATABASE_URL })`.
  This creates a pool and checks out and releases a client. Alternatively
  `db.setPostgre(pool)` attaches an existing pg.Pool synchronously.
  **destroy() ends even a supplied pool.** Coordinate ownership and cleanup
  if initialization fails after the pool has been attached.
- Instance extends Engine (available separately via `puddysql/Engine`).
  Check `db.isSqlEngineEmpty()` before `db.getSqlEngine()` (`sqlite3` or
  `postgre`). Use `await db.isDbOpen()` for a connection check and
  `db.getDb()` for driver-specific work. For PostgreSQL transactions use
  one checked-out client throughout and release it in finally. Instance
  methods delegate to the pool and can run on different clients.
- Register `db.on(PuddySql.Events.ConnectionError, handler)` for recognized
  connection failures. Catch rejected operations separately. Debug mode
  (`db.setIsDebug(true)`) can log SQL, parameters and results. Keep it off
  for sensitive data.

## Table definitions and types

`await db.initTable(settings, columns)` creates the table if absent and
registers a Query under `settings.name`. It does not reconcile schema drift.
A duplicate registration throws. Keep the returned Query or check
`db.hasTable(name)` before `db.getTable(name)`. These inspect the local
registry. `db.removeTable(name)` only unregisters. **await db.dropTable(name)
drops the physical table and unregisters it.**

Use tuples `[name, SQLType, optionalConstraints]` and single-element table
constraints such as `['UNIQUE (email)']`. Match `id` and optional `subId`
to a primary or unique conflict target. Use SQLite INTEGER PRIMARY KEY
or a PostgreSQL identity definition for generated numeric IDs. Match existing
defaults, nullability and indexes. Use fresh tuples for each initialization
because TAGS is rewritten to JSON during setup.

In TypeScript keep column literals inline for inference. Import types with
`import type { ColumnNames, TableRow } from 'puddysql/Query'` and derive
`type User = TableRow<typeof users.columns>`. Check nullable fields, narrowed
projections and driver conversions in real results. A declaration alone
cannot validate stored data.

## Choosing a Query method

| Intent | Call and behavior |
| --- | --- |
| Insert | `await users.add({ name: 'Ada' })` uses insert-only conflict handling. Supply required fields without defaults. |
| Upsert | `await users.set(1, { name: 'Ada' })` updates supplied columns on key conflict. Pass true as argument three to skip conflicts. |
| Read one | `await users.has(1)` returns a boolean. `await users.get(1)` returns a row or null. |
| List | `await users.getAll()` reads all rows. `await users.getAmount(5)` limits rows. Both accept an optional ID filter followed by a projection. |
| Change existing rows | `await users.update(1, { name: 'Grace' })` and `await users.delete(1)` return affected counts. Check zero when a match is required. |
| Filtered writes | `await users.advancedUpdate({ name: 'Grace' }, filter)` and `await users.advancedDelete(filter)` take the predicate directly. Preview with `users.search({ q: filter })` and verify scope before writing. |

Insert results depend on generated RETURNING columns. A null result alone
does not establish failure. Read by key when a complete row is needed.
For composite keys pass the second key to get, has and delete, and include
the configured subId field in set and update values. Omitting it can broaden
a write to every row with the same first key.

## Filters, tags, joins and pagination

- A predicate can be a leaf as above or a nested group such as
  `{ group: 'OR', conditions: [{ column: 'id', value: 1 }, { column: 'id', value: 2 }] }`.
  Groups default to AND. Flat filters such as `{ name: { value: 'Ada' } }`
  also combine with AND. Check operators with `users.hasCondition(key)`.
  Unknown operators can fall back to equality. Review custom SQL generated
  by `addCondition` before using it.
- `search()` returns an array. With positive integer `perPage` it returns
  `{ items, totalItems, totalPages }`. Pages start at 1. Set a deterministic
  order with a unique tie breaker. Use `select: ['id', 'name']` to project.
- `find({ q, order, perPage: 10 })` returns null or the first filtered match
  with page, pages, total, position and item. Use `select: null` to omit item.
  Ranking happens after filtering, so position is relative to the filtered set.
- Declare TAGS for string arrays. Use `users.getTagEditor('tags')` to access
  the column parser. Check the Tags guide for wildcards, strict parsing,
  special queries and parse limits. For multiple groups use **tagsQ and
  tagsOpsQ** in search, **tagCriteria and tagCriteriaOps** in find.
  Test JSON and tag behavior on the actual database engine.
- The base alias is `t`. A per-query join such as
  `{ table: 'profiles', type: 'left', compare: 'j1.user_id = t.id' }`
  uses `j1`, then `j2` for a second join. The default LEFT JOIN helper
  for table settings uses `j` with `joinCompare`. Prefer explicit join
  objects for search. Qualify ambiguous columns and test one-to-many
  joins for duplicated rows and inflated page totals.

## Raw SQL and extensions

Use `db.get(sql, params)` for one row, `db.all(sql, params)` for rows and
`db.run(sql, params)` for driver write metadata. Use numbered placeholders
`$1`, `$2` with a values array on both engines. SQLite translates them to
numbered question marks. Never interpolate request values. Map external
choices to trusted identifiers, operators, projections, sort directions,
join expressions and DDL. Parameter binding covers values only.

The root exposes Instance, Query, Tags, Events, Migrator, Utils, pg and sqlite3.
`puddysql/Modules` exports pg and sqlite3 by name. `puddysql/Utils` provides
sqlitePlaceholders, validatePostgresParams and convertPgToMySQLSyntax.
The conversion helper does not add a MySQL engine.

## Migrations and deployment

If PuddySQL owns migrations, register all steps before starting. For example,
run this after connecting and before serving traffic, with users already
registered and an existing users table.

```js
db.migrator.addMigration(1, async (connection) => {
  await connection.run('CREATE INDEX IF NOT EXISTS users_name_idx ON users (name)', []);
});
await db.startMigration(1);
```

Use unique increasing integer versions. Registration at the same version
replaces the callback. The migrator runs registered versions above the stored
version through the target in ascending order. Gaps are skipped. Each success
updates the version in `puddy_migrations` (override via Instance constructor).
There is no automatic downgrade, transaction or rollback. Serialize migration
runners and design retryable steps. For Query schema changes check
`users.updateTable([['ADD', 'email', 'TEXT']])` against the dialect and
the fresh-install schema. Avoid adding the same column twice.

Listen via db.on with PuddySql.Events constants. MigrationStarting and
MigrationCompleted receive the version. MigrationError receives
`{ version, error }` and the operation rejects. MigrationFinished follows
the loop and is skipped on an early return for an already reached target.

Before deployment, test a fresh database and an upgrade from a previous
schema, then reopen and verify the stored version and data. On PostgreSQL
specifically verify that the version row exists. The initializer compares
COUNT(*) strictly to numeric zero, while pg can return a string. An empty
version table can cause steps to run again. Also test conflicts, missing keys,
filter boundaries, pagination, connection failure and teardown on each
supported engine.

## Installed reference

Start with [the module index](./README.md), then consult
[Instance](./PuddySqlInstance.md), [Engine](./PuddySqlEngine.md),
[Query](./PuddySqlQuery.md), [Tags](./PuddySqlTags.md) or
[Migrator](./PuddySqlMigrator.md). Check the installed version's declarations
for overloads and inherited members and its matching runtime for behavior.
