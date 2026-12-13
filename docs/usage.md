# Using PuddySQL in a Node.js application

Start with the default export. Its constructor throws, so create an Instance.
This example uses a temporary in-memory SQLite database.

```js
import PuddySql from 'puddysql';

const db = new PuddySql.Instance();
await db.initSqlite3();
try {
  const users = await db.initTable({ name: 'users', id: 'id', order: 'id ASC' }, [
    ['id', 'INTEGER', 'PRIMARY KEY'],
    ['name', 'TEXT'],
  ]);
  await users.add({ name: 'Ada' });
  console.log(await users.getAll());
} finally {
  await db.destroy();
}
```

In CommonJS use `const PuddySql = require('puddysql')` and wrap the asynchronous
work in an async function. For a persistent SQLite database pass a filename to
`initSqlite3`. For PostgreSQL use `await db.initPostgre(config)` and choose
column definitions appropriate to PostgreSQL.

## Find the right API

- **Connections** — Instance manages the connection and table registry.
  Engine supplies inherited methods. Import Engine via `puddysql/Engine`.
- **Table operations** — keep the Query returned by `await db.initTable(...)`.
  Look up `get`, `set`, `add`, `search` and `getAll` on Query. For tag filters
  check Tags and the table's tag configuration.
- **Schema changes** — register steps with `db.migrator.addMigration(version, callback)`
  and run `await db.startMigration(targetVersion)`. Check Migrator for sequencing,
  Query for `updateTable` and Events for event names.
- **Imports** — the root exposes Instance, Query, Tags, Events, Migrator, Utils,
  pg and sqlite3 as static properties. Modules exports the drivers by name.
  Utils provides named helpers. Import public package paths with exact casing.

For detailed examples see the package's `docs/README.md`. Check signatures and
JSDoc in the installed version's `dist/*.d.mts`. Follow imports for inherited
methods and types. Use the matching runtime file to resolve behavior questions.
