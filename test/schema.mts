import PuddySql from 'puddysql';
import type { ColumnNames, TableRow } from 'puddysql/Query';

const db = new PuddySql.Instance();
const users = await db.initTable({ name: 'users', id: 'id' }, [
  ['id', 'Integer', 'Primary KEY'],
  ['email', 'TEXT'],
  ['active', 'Bool', 'Not NULL'],
  ['tags', 'TAGS'],
  ['UNIQUE (email)'],
]);

const user = await users.get(1);
if (user) {
  user satisfies TableRow<typeof users.columns>;
  user.id satisfies number;
  user.email satisfies string | null;
  user.active satisfies boolean;
  user.tags satisfies string[] | null;
  // @ts-expect-error A nullable column needs a null check.
  user.email.toUpperCase();
}

await users.set(1, { email: null, active: true });
// @ts-expect-error The id is numeric.
await users.set(1, { id: '1' });
// @ts-expect-error The boolean column is required when supplied.
await users.update(1, { active: null });
// @ts-expect-error Table constraints are not columns.
'UNIQUE (email)' satisfies ColumnNames<typeof users.columns>;

const posts = new PuddySql.Query({ db, settings: { name: 'posts' }, columns: [['title', 'TEXT']] });
// @ts-expect-error A second table has its own columns.
await posts.update(1, { email: 'x' });
// @ts-expect-error The SQL builder rejects four-element tuples.
await db.initTable({ name: 'invalid' }, [['id', 'INT', '', 'metadata']]);

const rows = await users.search();
rows[0].id satisfies number;
rows[0].email satisfies string | null;
// @ts-expect-error Plain searches return an array.
rows.items;
const page = await users.search({ perPage: 10, page: 1 });
page.items[0].active satisfies boolean;
page.totalItems satisfies number;
page.totalPages satisfies number;
// @ts-expect-error Pagination wraps the rows.
page[0];
const selected = await users.search({ select: ['id', 'active'], perPage: null });
selected[0].id satisfies number;
// @ts-expect-error Only selected columns are available.
selected[0].email;
const names = await users.search({ select: 'email', perPage: 2 });
names.items[0].email satisfies string | null;
declare const perPage: number | null;
const dynamic = await users.search({ perPage });
(Array.isArray(dynamic) ? dynamic : dynamic.items)[0].id satisfies number;
