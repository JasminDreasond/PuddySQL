// 🧪 PuddySQL Test Playground
// ╔═══════════════════════════════════════════════╗
// ║        💾 Interactive SQL Test Suite          ║
// ║         Powered by: PuddySQL Engine 🍮         ║
// ╚═══════════════════════════════════════════════╝

import assert from 'node:assert/strict';
import test from 'node:test';
import { cp, mkdir, mkdtemp, rm, symlink } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Source from '../src/index.mjs';
import stringify from 'safe-stable-stringify';
import ColorSafeStringify from 'tiny-essentials/libs/color/ColorSafeStringify';

const colorJsonSafe = new ColorSafeStringify();
const colorSafeStringify = (json, space = 0) =>
  colorJsonSafe.colorize(stringify(json, null, space));

const imageTagMapping = {
  tableName: 'image_taggings',
  itemIdColumn: 'image_id',
  tagLookup: { table: 'tags', idColumn: 'id', tagIdColumn: 'tag_id' },
  column: 'name',
};

if (!process.argv.includes('--regressions-only')) {
  const { default: PuddySql } = await import('../dist/index.mjs');
  const { default: PuddySqlEvents } = await import('../dist/PuddySqlEvents.mjs');
  const db = new PuddySql.Instance();
  console.log('\n🔧 \x1b[1mInitializing SQLite3...\x1b[0m\n');
  await db.initSqlite3();

  console.log('\n🚀 \x1b[1;35m--- Starting Migration Tests ---\x1b[0m\n');

  const users = await db.initTable({ name: 'users', id: 'id', order: 'id ASC' }, [
    ['id', 'INTEGER', 'PRIMARY KEY'],
    ['name', 'TEXT'],
  ]);

  db.on(PuddySqlEvents.MigrationStarting, (v) =>
    console.log(`\x1b[33m[EVENT] Migration-Starting: Version ${v}\x1b[0m`),
  );
  db.on(PuddySqlEvents.MigrationCompleted, (v) =>
    console.log(`\x1b[32m[EVENT] Migration-Completed: Version ${v}\x1b[0m`),
  );
  db.on(PuddySqlEvents.MigrationFinished, () =>
    console.log(`\x1b[32m[EVENT] Migration-Finished: All processes complete.\x1b[0m`),
  );
  db.on(PuddySqlEvents.MigrationError, (err) =>
    console.log(`\x1b[31m[EVENT] Migration-Error: ${JSON.stringify(err)}\x1b[0m`),
  );

  db.migrator.addMigration(1, async () => {
    await users.updateTable([
      ['ADD', 'email', 'TEXT'],
      ['ADD', 'temp_col', 'TEXT'],
      ['REMOVE', 'temp_col'],
    ]);
  });

  db.migrator.addMigration(2, async () => {
    throw new Error('Simulated database failure during migration!');
  });

  console.log('\x1b[1;36m[TEST] Running migrations to version 1...\x1b[0m');
  await db.startMigration(1);

  console.log('\x1b[1;32m[CHECK] Verifying "users" table schema...\x1b[0m');
  await users.add({ name: 'Pudding', email: 'pudding@example.com' });
  const userCheck = await db.get('SELECT email FROM users LIMIT 1');
  if (userCheck && userCheck.email !== undefined) {
    console.log('✅ \x1b[32mMigration Success: "email" column is present.\x1b[0m');
  } else {
    console.error('❌ \x1b[31mMigration Failed: "email" column not found!\x1b[0m');
  }

  console.log('\n\x1b[1;36m[TEST] Attempting migration to version 2 (Expected Failure)...\x1b[0m');
  try {
    await db.startMigration(2);
  } catch (err) {
    console.log(`\x1b[33m✅ Caught expected error: ${err.message}\x1b[0m`);
  }

  console.log('\n\x1b[1;35m--- Migration Tests Completed ---\x1b[0m\n');

  const table = await db.initTable({ name: 'tinytest', id: 'id', order: 'id ASC' }, [
    ['id', 'TEXT', 'PRIMARY KEY'],
    ['prompt', 'TEXT'],
    ['yay', 'BOOLEAN'],
  ]);

  console.log('\n📥 \x1b[36mInserting test data...\x1b[0m\n');
  console.table(
    await Promise.all([
      table.set('1', { prompt: '🍮 pudding', yay: true }),
      table.set('2', { prompt: '🍪 cookie', yay: true }),
      table.set('3', { prompt: '🍫 brigadeiro', yay: true }),
      table.set('4', { prompt: '🍌 banana', yay: false }),
      table.set('5', { prompt: '🍫 chocolate', yay: true }),
    ]),
  );

  console.log('\n📃 \x1b[1mAll Records:\x1b[0m\n');
  console.table(await table.getAll());

  console.log('\n🔍 \x1b[33mGetting record with ID = 1\x1b[0m\n');
  console.log(colorSafeStringify(await table.get('1')));

  console.log('\n📝 \x1b[35mUpdating ID = 4 (yay = true)\x1b[0m\n');
  await table.set('4', { yay: true });
  console.log(colorSafeStringify(await table.get('4')));

  console.log('\n📝 \x1b[35mUpdating ID = 4 (yay = false)\x1b[0m\n');
  await table.set('4', { yay: false });
  console.log(colorSafeStringify(await table.get('4')));

  console.log('\n🗑️ \x1b[31mDeleting ID = 2\x1b[0m\n');
  await table.delete('2');
  console.table(await table.getAll());

  console.log('\n🔎 \x1b[1;34mSearch: prompt = pudding\x1b[0m\n');
  console.log(
    colorSafeStringify(
      await table.search({
        q: { group: 'AND', conditions: [{ column: 'prompt', value: '🍮 pudding' }] },
      }),
      1,
    ),
  );

  console.log('\n🔎 \x1b[1;34mOR Search: pudding or yay = false\x1b[0m\n');
  console.log(
    colorSafeStringify(
      await table.search({
        q: {
          group: 'OR',
          conditions: [
            { column: 'prompt', value: '🍮 pudding' },
            { column: 'yay', value: false },
          ],
        },
      }),
      1,
    ),
  );

  console.log('\n📚 \x1b[32mPaginated Search (2 per page)\x1b[0m\n');
  const page1 = await table.search({ q: {}, perPage: 2, page: 1, order: 'id ASC' });
  console.table(page1.items);

  console.log('\n📚 \x1b[32mPaginated Search (Page 2)\x1b[0m\n');
  const page2 = await table.search({ q: {}, perPage: 2, page: 2, order: 'id ASC' });
  console.table(page2.items);
  console.table({ totalPages: page2.totalPages, totalItems: page2.totalItems });

  console.log('\n📌 \x1b[36mGetting first 3 records\x1b[0m\n');
  console.table(await table.getAmount(3));

  console.log('\n🧹 \x1b[31mDeleting all yay = false...\x1b[0m\n');
  const deleted = await table.advancedDelete({ yay: { value: false } });
  console.log(`\x1b[33mDeleted rows: ${deleted}\x1b[0m`);

  console.log('\n🧾 \x1b[1mFinal Records:\x1b[0m\n');
  console.table(await table.getAll());

  // 🏷️ Tags Test
  console.log('\n🏷️ \x1b[1mCreating tagged_posts table...\x1b[0m\n');
  const tagTable = await db.initTable({ name: 'tagged_posts', id: 'id' }, [
    ['id', 'TEXT', 'PRIMARY KEY'],
    ['title', 'TEXT'],
    ['tags', 'TAGS'],
  ]);

  await tagTable.set('a1', {
    title: 'Post 1',
    tags: ['cute', 'funny', 'smiling', 'safe', 'pony', 'solo'],
  });

  await tagTable.set('a2', {
    title: 'Post 2',
    tags: ['serious', 'portrait', 'grayscale', 'sad', 'moody', 'artistic'],
  });

  await tagTable.set('a3', {
    title: 'Post 3',
    tags: ['cute', 'deep', 'friendship', 'heartwarming', 'sunset'],
  });

  await tagTable.set('a4', {
    title: 'Post 4',
    tags: ['adventure', 'flying', 'rainbow', 'dynamic pose', 'epic'],
  });

  await tagTable.set('a5', {
    title: 'Post 5',
    tags: ['comic', 'dialogue', 'cute', 'humor', 'slice of life', 'safe'],
  });

  await tagTable.set('a6', {
    title: 'Post 6',
    tags: ['serious', 'cute', 'magic', 'sparkles', 'fantasy', 'unicorn', 'glow'],
  });

  await tagTable.set('a7', {
    title: 'Post 7',
    tags: ['background pony', 'deep', 'crowd', 'event', 'festival', 'fun'],
  });

  await tagTable.set('a8', {
    title: 'Post 8',
    tags: ['artist:jasmindreasond', 'digital art', 'soft shading', 'pastel colors', 'aesthetic'],
  });

  await tagTable.set('a9', {
    title: 'Post 9',
    tags: ['meme', 'meta', 'fourth wall', 'funny', 'safe'],
  });

  await tagTable.set('a10', {
    title: 'Post 10',
    tags: ['dark', 'night', 'stars', 'dream', 'mystery', 'atmospheric'],
  });

  console.table(await tagTable.getAll());

  console.log('\n🔖 \x1b[34mSearch: has tag "cute"\x1b[0m\n');
  console.table(
    await tagTable.search({
      tagsQ: { column: 'tags', include: ['cute'] },
    }),
  );

  console.log('\n🧠 \x1b[34mAdvanced Tag Search: cute AND not serious\x1b[0m\n');
  console.table(
    await tagTable.search({
      tagsQ: { column: 'tags', include: ['cute', '!serious'] },
    }),
  );

  await tagTable.set('a11', { title: 'Sunny Morning', tags: ['cute', 'funny', 'smiling', 'safe'] });
  await tagTable.set('a12', { title: 'Deep Reflections', tags: ['deep', 'philosophy', 'serious'] });
  await tagTable.set('a13', {
    title: 'Friendly Hug',
    tags: ['cute', 'deep', 'heartwarming', 'safe'],
  });
  await tagTable.set('a14', {
    title: 'Stormy Night',
    tags: ['dark', 'mystery', 'deep', 'atmospheric'],
  });
  await tagTable.set('a15', {
    title: 'Comic Strip Fun',
    tags: ['comic', 'humor', 'funny', 'safe'],
  });
  await tagTable.set('a16', {
    title: 'Dreamy Meadow',
    tags: ['cute', 'pastel colors', 'peaceful'],
  });
  await tagTable.set('a17', { title: 'Ancient Wisdom', tags: ['deep', 'mythology', 'mystical'] });
  await tagTable.set('a18', {
    title: 'Digital Portrait',
    tags: ['artistic', 'portrait', 'soft shading'],
  });
  await tagTable.set('a19', {
    title: 'Festival of Lights',
    tags: ['celebration', 'crowd', 'fun', 'bright'],
  });
  await tagTable.set('a20', {
    title: 'Philosopher’s Gaze',
    tags: ['deep', 'serious', 'emotional'],
  });
  await tagTable.set('a21', {
    title: 'Cute Picnic',
    tags: ['cute', 'friends', 'outdoors', 'happy'],
  });
  await tagTable.set('a22', { title: 'Silent Library', tags: ['deep', 'quiet', 'mysterious'] });
  await tagTable.set('a23', { title: 'Sleepy Afternoon', tags: ['cute', 'relaxed', 'soft light'] });
  await tagTable.set('a24', { title: 'Galaxy Wonders', tags: ['space', 'stars', 'deep', 'awe'] });
  await tagTable.set('a25', {
    title: 'Breezy Fields',
    tags: ['cute', 'peaceful', 'safe', 'scenic'],
  });
  await tagTable.set('a26', { title: 'Tearful Goodbye', tags: ['deep', 'emotional', 'sad'] });
  await tagTable.set('a27', { title: 'Meme Magic', tags: ['meme', 'funny', 'meta', 'safe'] });
  await tagTable.set('a28', { title: 'Nighttime Thoughts', tags: ['deep', 'dream', 'melancholy'] });
  await tagTable.set('a29', { title: 'Happy Dance', tags: ['cute', 'funny', 'joy', 'safe'] });
  await tagTable.set('a30', { title: 'Old Photograph', tags: ['nostalgia', 'deep', 'monochrome'] });

  console.log('\n⚡ \x1b[35mBoosted Tag Search (cute *2, deep *3)\x1b[0m\n');
  console.table(
    await tagTable.search({
      select: {
        values: ['*'],
        boost: {
          alias: 'p',
          value: [
            { columns: ['tags'], array: true, value: 'deep', weight: 3 },
            { columns: ['tags'], array: true, value: 'cute', weight: 2 },
          ],
        },
      },
      tagsQ: { column: 'tags', include: ['cute', 'deep'] },
    }),
  );

  console.log('\n⚡ \x1b[35mBoosted Tag Search (cute *2 OR deep *3)\x1b[0m\n');
  console.table(
    await tagTable.search({
      select: {
        values: ['*'],
        boost: {
          alias: 'p',
          value: [
            { columns: ['tags'], array: true, value: 'deep', weight: 3 },
            { columns: ['tags'], array: true, value: 'cute', weight: 2 },
          ],
        },
      },
      tagsQ: { column: 'tags', include: [['cute', 'deep']] },
      order: 'p DESC',
    }),
  );

  // Compare the same posts and filter with both tag layouts.
  const posts = [
    { id: 'a1', tagList: ['cute', 'funny', 'safe'] },
    { id: 'a2', tagList: ['cute', 'funny', 'sad'] },
    { id: 'a3', tagList: ['cute', 'safe'] },
  ];
  const expression = 'cute AND funny AND !sad';

  console.log('\n🏷️ One tag list per post');
  const postLists = await db.initTable({ name: 'post_lists', id: 'id' }, [
    ['id', 'TEXT', 'PRIMARY KEY'],
    ['tagList', 'TAGS'],
  ]);
  for (const { id, tagList } of posts) await postLists.set(id, { tagList });
  console.table(await postLists.getAll());

  const listMatches = await postLists.search({
    tagsQ: postLists.getTagEditor('tagList').parseString(expression),
  });
  console.log('Matching lists:', expression);
  console.table(listMatches);
  assert.deepEqual(
    listMatches.map((post) => post.id),
    ['a1'],
  );

  console.log('\n🏷️ One row per post and tag');
  const postTags = await db.initTable({ name: 'post_tags', id: 'id', subId: 'tag' }, [
    ['id', 'TEXT'],
    ['tag', 'TEXT'],
    ['PRIMARY KEY (id, tag)'],
  ]);
  for (const { id, tagList } of posts) {
    for (const tag of tagList) await postTags.add({ id, tag });
  }
  console.table(await postTags.getAll());

  // Search the posts once per ID, even when several tag rows match.
  const mappedMatches = await tagTable.search({
    select: ['id', 'title'],
    tagsQ: {
      ...new PuddySql.Tags('tag').parseString(expression),
      tableName: 'post_tags',
      itemIdColumn: 'id',
    },
  });
  console.log('Matching posts:', expression);
  console.table(mappedMatches);
  assert.deepEqual(
    mappedMatches.map((post) => post.id),
    ['a1'],
  );

  console.log('\n🏷️ Philomena: images → image_taggings → tags');
  const images = await philomenaExample(db);
  const tagsQ = { ...imageTagMapping, include: ['safe', 'tiny_cat', '!spoiler'] };
  console.table(await images.search({ tagsQ }));

  const tagManager = tagTable.getTagEditor('tags');
  tagManager.addSpecialQuery({
    title: 'rating',
    parser: (value) => {
      console.log(`\n🔖 \x1b[34mRating Tag Detected: ${value}\x1b[0m\n`);
      return value;
    },
  });

  const tagsList = `(pinkie pie OR rarity) AND (applejack OR rarity) AND (farm OR boutique) AND (!party OR balloons^2) AND rating:safe AND order:random AND NOT order:random2`;

  console.log('\n🔖 \x1b[34mParse Tags: JSON\x1b[0m\n');
  console.log(tagsList);
  const tagParse = tagManager.safeParseString(tagsList);
  console.log(tagParse);
  console.log('\n🔖 \x1b[34mParse JSON: JSON\x1b[0m\n');
  console.log(tagManager._parseWhere(tagParse));
  console.log('\n🔖 \x1b[34mParse Tags: Normal\x1b[0m\n');
  console.log(tagManager._parseWhereFlat(tagParse));

  console.log('\n✅ \x1b[1;32mAll tag tests done.\x1b[0m');
  console.log('\n🎉 \x1b[1;32mDone. Everything looks delicious! 🍮\x1b[0m\n');
}

// await db.getTable('users').find({ perPage: 30, q: { userId: { value: 1, operator: '>' } } });
/* await db.getTable('users').search({
      q: {
        group: 'AND',
        conditions: [
          { column: 'userId', value: 'jasmindreasond' },
          {
            group: 'OR',
            conditions: [
              { column: 'password', operator: '!==', value: 'admin' },
              { column: 'password', operator: 'LIKE', value: 'admin' },
              { column: 'password', operator: 'LOWER', value: 'admin', funcName: null },
              { column: 'password', value: 'mod' },
            ],
          },
        ],
      },
    });
    .search(
        { q: { nickname: { value: 'Tiny Jasmini' }, userId: { value: 'jasmindreasond' } } },
        '*',
        2,
        1,
      ); */

// Run only these source checks with node test/index.mjs --regressions-only
async function sqlite(t) {
  const db = new Source.Instance();
  await db.initSqlite3();
  t.after(() => db.destroy());
  return db;
}

async function records(t) {
  const db = await sqlite(t);
  const table = await db.initTable({ name: 'records', id: 'id', order: 'id ASC' }, [
    ['id', 'INTEGER', 'PRIMARY KEY'],
    ['label', 'TEXT'],
    ['tags', 'TAGS'],
  ]);
  await db.run(`INSERT INTO records VALUES (1, 'Alpha', '["red"]'), (2, 'Beta', '["blue"]')`);
  return { db, table };
}

test('the .js alias resolves to the same ESM entry as the original subpath', () => {
  assert.equal(import.meta.resolve('puddysql/Instance.js'), import.meta.resolve('puddysql/Instance'));
});

test('each engine works without installing the other driver', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'puddysql-peers-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  for (const drivers of [[], ['pg'], ['sqlite', 'sqlite3']]) {
    const dir = join(root, drivers[0] ?? 'none');
    await mkdir(join(dir, 'node_modules'), { recursive: true });
    await cp(new URL('../src/', import.meta.url), join(dir, 'src'), { recursive: true });
    for (const name of ['lodash', ...drivers]) {
      await symlink(
        new URL(`../node_modules/${name}/`, import.meta.url),
        join(dir, 'node_modules', name),
        'junction',
      );
    }
    const { default: Sql } = await import(pathToFileURL(join(dir, 'src/index.mjs')).href);
    const db = new Sql.Instance();
    if (drivers.includes('pg')) {
      db.setPostgre(new Sql.pg.Pool());
      await db.destroy();
    } else {
      assert.equal(Sql.pg, undefined);
      await assert.rejects(db.initPostgre({}), /npm install pg/);
    }
    const local = new Sql.Instance();
    if (drivers.includes('sqlite3')) {
      await local.initSqlite3();
      try {
        const table = await local.initTable({ name: 'books', id: 'id' }, [
          ['id', 'INTEGER', 'PRIMARY KEY'],
          ['title', 'TEXT'],
        ]);
        await table.add({ title: "Ada's book" });
        const boost = {
          alias: 'score',
          value: [{ columns: ['title'], operator: 'LIKE', value: "Ada's" }],
        };
        assert.equal((await table.search({ select: { boost } }))[0].score, 1);
      } finally {
        await local.destroy();
      }
    } else {
      assert.equal(Sql.sqlite3, undefined);
      await assert.rejects(local.initSqlite3(), /npm install sqlite sqlite3/);
    }
  }
});

test('hasTable returns false for an unregistered name', async (t) => {
  assert.equal((await sqlite(t)).hasTable('missing'), false);
});

test('table registry ignores inherited object properties', async (t) => {
  assert.equal((await sqlite(t)).hasTable('constructor'), false);
});

test('PostgreSQL accepts a pool before engine selection', async (t) => {
  const pool = new Source.pg.Pool();
  t.after(() => pool.end());
  const db = new Source.Instance();
  db.setPostgre(pool);
  assert.equal(db.getSqlEngine(), 'postgre');
  assert.equal(db.getDb(), pool);
});

test('an externally supplied SQLite handle is available via getDb', async (t) => {
  const owner = await sqlite(t);
  const db = new Source.Instance();
  db.setSqlite3(owner.getDb());
  assert.equal(db.getDb(), owner.getDb());
});

test('rejected SQLite writes leave data unchanged', async (t) => {
  const { db } = await records(t);
  await assert.rejects(db.run('UPDATE records SET label = $1 WHERE id = 1', []), /references/);
  assert.equal((await db.get('SELECT label FROM records WHERE id = 1')).label, 'Alpha');
});

test('SQLite binds numbered parameters by index even when reversed', async (t) => {
  const db = await sqlite(t);
  assert.deepEqual(await db.get('SELECT $2 AS second, $1 AS first', [1, 2]), {
    first: 1,
    second: 2,
  });
});

test('validation skips quoted dollar amounts', () => {
  assert.equal(Source.Utils.validatePostgresParams("SELECT '$20', $1", [1]), true);
});

test('conversion preserves dollar amounts and ignores SQL comments', () => {
  assert.deepEqual(Source.Utils.convertPgToMySQLSyntax("SELECT '$1', $1 -- $1", [7]), {
    query: "SELECT '$1', ? -- $1",
    params: [7],
  });
});

test('conversion reorders and repeats real parameters', () => {
  assert.deepEqual(Source.Utils.convertPgToMySQLSyntax('SELECT $2, $1, $2', [1, 2]), {
    query: 'SELECT ?, ?, ?',
    params: [2, 1, 2],
  });
});

test('renamed columns accept writes through the same table instance', async (t) => {
  const { table } = await records(t);
  await table.updateTable([['RENAME', 'label', 'title']]);
  assert.equal(await table.update(1, { title: 'New' }), 1);
  assert.equal((await table.get(1)).title, 'New');
});

test('failed column rename stops migration and preserves the version', async (t) => {
  const { db, table } = await records(t);
  db.migrator.addMigration(3, () => table.updateTable([['RENAME', 'missing', 'title']]));
  const [migration] = await Promise.allSettled([db.startMigration(3)]);
  const { version } = await db.get('SELECT version FROM puddy_migrations');
  assert.deepEqual({ status: migration.status, version }, { status: 'rejected', version: 0 });
  assert.match(migration.reason.message, /Migration to version 3 failed/);
});

test('shorthand filters generate a single numbered placeholder', async (t) => {
  const { table } = await records(t);
  const cache = { index: 2, values: [] };
  assert.equal(table._parseWhere(cache, { id: { value: 1 } }), '(id = $2)');
  assert.deepEqual(cache.values, [1]);
});

test('shorthand LOWER applies to the named column', async (t) => {
  const { table } = await records(t);
  const rows = await table.search({ q: { label: { operator: 'LOWER', value: 'alpha' } } });
  assert.deepEqual(
    rows.map((row) => row.id),
    [1],
  );
});

test('search intersects ordinary and tag criteria', async (t) => {
  const { table } = await records(t);
  const rows = await table.search({
    q: { column: 'id', operator: '>', value: 0 },
    tagsQ: { column: 'tags', include: ['blue'] },
  });
  assert.deepEqual(
    rows.map((row) => row.id),
    [2],
  );
});

test('table constraints stay in the schema and out of returned rows', async (t) => {
  const db = await sqlite(t);
  const columns = /** @type {const} */ ([
    ['id', 'Integer', 'Primary KEY'],
    ['email', 'TEXT'],
    ['active', 'Bool', 'Not NULL'],
    ['UNIQUE (email)'],
  ]);
  const users = await db.initTable({ name: 'users', id: 'id' }, columns);
  assert.deepEqual(users.columns, columns);
  await db.run('INSERT INTO users VALUES (1, NULL, 1)');
  assert.deepEqual(await users.get(1), { id: 1, email: null, active: true });
});

test('has matches any subkey when the secondary key is omitted', async (t) => {
  const db = await sqlite(t);
  const table = await db.initTable({ name: 'pairs', id: 'a', subId: 'b' }, [
    ['a', 'INTEGER'],
    ['b', 'INTEGER'],
    ['PRIMARY KEY (a,b)'],
  ]);
  await db.run('INSERT INTO pairs VALUES (1,1),(1,2)');
  assert.equal(await table.has(1, 3), false);
  assert.equal(await table.has(1, 2), true);
  assert.equal(await table.has(1), true);
});

test('bulk writes align reordered fields and decode tags', async (t) => {
  const { table } = await records(t);
  await table.set(
    [3, 4],
    [
      { label: 'Gamma', tags: [] },
      { tags: ['new'], label: 'Delta' },
    ],
  );
  assert.deepEqual(await table.getAmount(1, 4), [{ id: 4, label: 'Delta', tags: ['new'] }]);
});

test('empty update filters are rejected without mutating rows', async (t) => {
  const { table } = await records(t);
  await assert.rejects(table.advancedUpdate({ label: 'changed' }, {}), /Empty WHERE/);
  assert.deepEqual(
    (await table.getAll()).map((row) => row.label),
    ['Alpha', 'Beta'],
  );
});

test('removing a registered tag input succeeds exactly once', () => {
  const tags = new Source.Tags();
  tags.addTagInput('@', 'authors', 'author');
  tags.removeTagInput('@');
  assert.equal(tags.hasTagInput('@'), false);
  assert.throws(() => tags.removeTagInput('@'), /does not exist/);
});

test('first registered special query is present', () => {
  const tags = new Source.Tags();
  tags.addSpecialQuery({ title: 'author', parser: (value) => value });
  assert.equal(tags.hasSpecialQuery('author'), true);
});

test('unregistered special query is absent', () => {
  assert.equal(new Source.Tags().hasSpecialQuery('unknown'), false);
});

test('find can return pagination metadata without item data', async (t) => {
  const { table } = await records(t);
  const result = await table.find({ perPage: 1, select: null });
  assert.deepEqual(result, { page: 1, pages: 2, total: 2, position: 1 });
});

test('find intersects ordinary and tag criteria', async (t) => {
  const { table } = await records(t);
  const result = await table.find({
    perPage: 1,
    q: { column: 'id', operator: '>', value: 0 },
    tagCriteria: { column: 'tags', include: ['blue'] },
  });
  assert.equal(result.item.id, 2);
});

function postgresQuery() {
  const db = new Source.Instance();
  db.setSqlEngine('postgre');
  const table = new Source.Query({
    db,
    settings: { name: 'records', id: 'id' },
    columns: [['id', 'INTEGER', 'PRIMARY KEY']],
  });
  return { db, table };
}

test('PostgreSQL pagination continues numbering after filter parameters', async () => {
  const { db, table } = postgresQuery();
  db.get = async () => ({ total: 3 });
  db.all = async (query, params) => {
    assert.match(query, /LIMIT \$2 OFFSET \$3/i);
    assert.deepEqual(params, [10, 2, 2]);
    return [];
  };
  await table.execPagination('SELECT id FROM records WHERE id > $1', [10], 2, 2);
});

test('PostgreSQL pagination accepts string counts', async () => {
  const { db, table } = postgresQuery();
  db.get = async () => ({ total: '3' });
  db.all = async () => [];
  const result = await table.execPagination('SELECT id FROM records', [], 2, 1);
  assert.equal(result.totalItems, 3);
  assert.equal(result.totalPages, 2);
});

for (const method of ['get', 'all']) {
  test(`SQLite ${method} validates before executing a write with RETURNING`, async (t) => {
    const { db } = await records(t);
    await assert.rejects(
      db[method]('UPDATE records SET label = $1 RETURNING id', []),
      /references/,
    );
    assert.equal((await db.get('SELECT COUNT(label) AS n FROM records')).n, 2);
  });
}

test('SQLite combines repeated numbered parameters with pagination', async (t) => {
  const { table } = await records(t);
  const result = await table.execPagination(
    'SELECT id FROM records WHERE id <= $2 AND id >= $1 AND $1 > 0 ORDER BY id',
    [1, 2],
    1,
    2,
  );
  assert.deepEqual(result, { items: [{ id: 2 }], totalItems: 2, totalPages: 2 });
});

test('a new tag column keeps its editor across rename and is removed from metadata on drop', async (t) => {
  const { table } = await records(t);
  await table.updateTable([['ADD', 'topics', 'TAGS']]);
  const editor = table.getTagEditor('topics');
  await table.updateTable([['RENAME', 'topics', 'subjects']]);
  assert.equal(table.getTagEditor('subjects'), editor);
  assert.equal(editor.getColumnName(), 'subjects');
  await table.update(1, { subjects: ['art'] });
  assert.deepEqual((await table.get(1)).subjects, ['art']);
  await table.updateTable([['REMOVE', 'subjects']]);
  assert.equal(table.hasTagEditor('subjects'), false);
  assert.equal(
    table.columns.some(([name]) => name === 'subjects'),
    false,
  );
  await assert.rejects(table.update(1, { subjects: [] }), /does not exist/);
});

test('PostgreSQL column metadata changes only after successful ALTER', async () => {
  const { db, table } = postgresQuery();
  db.run = async () => {
    throw new Error('alter failed');
  };
  await assert.rejects(table.updateTable([['MODIFY', 'id', 'BIGINT']]), /alter failed/);
  assert.equal(table.columns[0][1], 'INTEGER');
  db.run = async () => ({});
  await table.updateTable([['MODIFY', 'id', 'BIGINT']]);
  assert.deepEqual(table.columns[0], ['id', 'BIGINT', 'PRIMARY KEY']);
});

test('placeholder scanning skips escaped quotes, block comments and dollar-quoted bodies', () => {
  const sql = "SELECT 'it''s $9', /* $8 */ $body$ $7 $body$, $1";
  assert.equal(Source.Utils.validatePostgresParams(sql, [4]), true);
  assert.deepEqual(Source.Utils.convertPgToMySQLSyntax(sql, [4]), {
    query: sql.replace('$1', '?'),
    params: [4],
  });
});

test('tag mappings match whole items across rows in search and find', async (t) => {
  const { db, table } = await records(t);
  await db.run('CREATE TABLE item_tags (id INTEGER, tag TEXT)');
  await db.run("INSERT INTO item_tags VALUES (1,'red'),(1,'blue'),(1,'red'),(2,'red')");
  const tags = new Source.Tags('tag');
  const tagsQ = {
    ...tags.parseString('red AND (blue OR green)'),
    tableName: 'item_tags',
    itemIdColumn: 'id',
  };
  assert.deepEqual(
    (await table.search({ tagsQ })).map((row) => row.id),
    [1],
  );
  const result = await table.find({ tagCriteria: [tagsQ], perPage: 1 });
  assert.equal(result.total, 1);
  const exclude = { ...tagsQ, include: ['red', '!bl*'], allowWildcards: true };
  assert.deepEqual(
    (await table.search({ tagsQ: [exclude] })).map((row) => row.id),
    [2],
  );
  assert.deepEqual(
    (await table.search({ tagsQ: { column: 'tags', include: ['blue'] } })).map((row) => row.id),
    [2],
  );
  tags.setIsPgMode(true);
  const cache = { index: 2, values: [42] };
  assert.match(tags._parseWhereFlat(exclude, cache), /= \$2.*NOT EXISTS.*LIKE \$3/);
  assert.deepEqual(cache.values, [42, 'red', 'bl%']);
  assert.throws(() => tags._parseWhere({ ...tagsQ, tableName: 'invalid name' }), /identifier/);
});

// Minimal SQLite fixture with the same lookup keys as Philomena.
async function philomenaExample(db) {
  const images = await db.initTable({ name: 'images', id: 'id', order: 'id ASC' }, [
    ['id', 'INTEGER', 'PRIMARY KEY'],
  ]);
  await db.run('CREATE TABLE tags (id INTEGER PRIMARY KEY, name TEXT UNIQUE)');
  await db.run(
    'CREATE TABLE image_taggings (image_id BIGINT, tag_id BIGINT, PRIMARY KEY (image_id, tag_id))',
  );
  await db.run('INSERT INTO images VALUES (1), (2), (3), (4)');
  await db.run(`INSERT INTO tags VALUES
    (10, 'safe'), (11, 'tiny_cat'), (12, 'spoiler'), (14, 'tiny cat')`);
  await db.run(`INSERT INTO image_taggings VALUES
    (1, 10), (1, 11), (2, 10), (2, 11), (2, 12), (3, 10), (3, 14)`);
  return images;
}

test('tag lookup joins image and tag IDs without changing tag names', async (t) => {
  const images = await philomenaExample(await sqlite(t));
  const tagsQ = { ...imageTagMapping, include: ['safe', 'tiny_cat', '!spoiler'] };
  assert.deepEqual(await images.search({ tagsQ }), [{ id: 1 }]);
  const result = await images.find({
    perPage: 1,
    q: { column: 'id', operator: '>', value: 1 },
    tagCriteria: { ...imageTagMapping, include: ['tiny_cat', 'safe'] },
  });
  assert.equal(result.item.id, 2);
  assert.equal(result.total, 1);
  assert.deepEqual(await images.search({ tagsQ: { ...imageTagMapping, include: ['!safe'] } }), [
    { id: 4 },
  ]);
});

test('SQLite worker URL and options are used only when constructing the worker', async (t) => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'Worker');
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'Worker', original);
    else delete globalThis.Worker;
  });
  const workerUrl = new URL('https://example.test/assets/db.mjs?v=2');
  let expected;
  globalThis.Worker = class {
    constructor(url, options) {
      assert.equal(url, workerUrl);
      assert.deepEqual(options, expected);
    }
    postMessage({ id, method, args }) {
      if (method === 'open') assert.deepEqual(args, [{ filename: '/notes.sqlite3', opfs: true }]);
      queueMicrotask(() => this.onmessage({ data: { id } }));
    }
    terminate() {}
  };
  for (const workerOptions of [
    undefined,
    { name: 'notes' },
    { type: 'classic', credentials: 'omit' },
  ]) {
    expected = { type: 'module', ...workerOptions };
    const db = new Source.Instance();
    await db.initSqliteWasmWorker({
      workerUrl,
      workerOptions,
      filename: '/notes.sqlite3',
      opfs: true,
    });
    await db.destroy();
  }
});

test('SQLite worker startup errors release the worker and leave the instance reusable', async () => {
  const db = new Source.Instance();
  let terminated = false;
  const worker = {
    postMessage({ id }) {
      queueMicrotask(() => this.onmessage({ data: { id, error: { message: 'open failed' } } }));
    },
    terminate() {
      terminated = true;
    },
  };
  await assert.rejects(db.setSqliteWasmWorker(worker), /open failed/);
  assert.ok(terminated);
  assert.ok(db.isSqlEngineEmpty());
});

test('SQLite WASM requires an OPFS path and never falls back to volatile storage', async () => {
  const db = new Source.Instance();
  await assert.rejects(db.initSqliteWasm({ opfs: true }), /absolute OPFS path/);
  await assert.rejects(
    db.initSqliteWasm({ opfs: true, filename: '/notes.sqlite3' }),
    /browser worker/,
  );
  assert.ok(db.isSqlEngineEmpty());
});

test('SQLite WASM supports table operations, numbered parameters and teardown', async (t) => {
  const db = new Source.Instance();
  await db.initSqliteWasm();
  const raw = db.getDb();
  t.after(() => raw.isOpen() && db.destroy());
  assert.equal(db.getSqlEngine(), 'sqlite3');
  assert.ok(await db.isDbOpen());
  await assert.rejects(db.initSqliteWasm(), /already/);
  const users = await db.initTable({ name: 'users', id: 'id', order: 'id ASC' }, [
    ['id', 'INTEGER', 'PRIMARY KEY'],
    ['name', 'TEXT', 'NOT NULL'],
  ]);
  await users.set(1, { name: 'Ada' });
  assert.equal((await users.get(1)).name, 'Ada');
  assert.deepEqual(await db.run('INSERT INTO users(name) VALUES ($1)', ['Bob']), {
    changes: 1,
    lastID: 2,
  });
  assert.deepEqual(await db.all('SELECT $2 AS a, $1 AS b, $2 AS c', [1, 2]), [
    { a: 2, b: 1, c: 2 },
  ]);
  assert.equal(await db.get('SELECT * FROM users WHERE id = 3'), null);
  await assert.rejects(db.get('SELECT * FROM missing'), /no such table/);
  await db.destroy();
  assert.equal(raw.isOpen(), false);
  assert.equal(await db.isDbOpen(), false);
});

function boostExpression(table, rule) {
  return table.selectGenerator({ boost: { alias: 'score', value: [rule] } });
}

for (const init of ['initSqlite3', 'initSqliteWasm']) {
  test(`${init} preserves boost literals in comparisons and lists`, async (t) => {
    const db = new Source.Instance();
    await db[init]();
    t.after(() => db.destroy());
    const table = await db.initTable({ name: 'records', id: 'id' }, [
      ['id', 'INTEGER', 'PRIMARY KEY'],
      ['title', 'TEXT'],
    ]);
    const text = "O'Brien\\'s $9 — 🍮";
    for (const rule of [
      { operator: '=', value: text },
      { value: text },
      { operator: 'IN', value: ['other', text] },
      { array: true, value: [text] },
    ]) {
      const expression = boostExpression(table, { columns: ['title'], ...rule });
      const sql = `SELECT ${expression} FROM (SELECT $1 AS title)`;
      for (const [value, score] of [
        [text, 1],
        ['different', 0],
      ]) {
        assert.deepEqual(await db.get(sql, [rule.array ? JSON.stringify([value]) : value]), {
          score,
        });
      }
    }
  });
}

test('boost literals use the selected dialect and reject malformed inputs', () => {
  const { table } = postgresQuery();
  const text = "O'Brien\\🍮";
  const rule = { columns: ['title'], operator: '=', value: text };
  assert.equal(
    boostExpression(table, rule),
    `CASE WHEN title = ${Source.pg.escapeLiteral(text)} THEN 1 ELSE 0 END AS score`,
  );
  for (const value of ['a\0b', 'a\ud800', '\udfff']) {
    assert.throws(() => boostExpression(table, { ...rule, value }), RangeError);
    assert.throws(
      () => boostExpression(table, { ...rule, operator: 'IN', value: [value] }),
      RangeError,
    );
  }
  for (const columns of [null, undefined, false, '', [], [' ']]) {
    assert.throws(() => boostExpression(table, { ...rule, columns }), TypeError);
  }
  assert.match(boostExpression(table, { value: 'id > 0' }), /WHEN id > 0 THEN/);
  for (const engine of ['mysql', 'mariadb', 'unknown']) {
    const db = new Source.Instance();
    db.setSqlEngine(engine);
    const query = new Source.Query({
      db,
      settings: { name: 'records', id: 'id' },
      columns: [['id', 'INTEGER']],
    });
    if (engine === 'unknown')
      assert.throws(() => boostExpression(query, rule), /Unsupported SQL engine/);
    else
      assert.ok(
        boostExpression(query, rule).includes(
          `CONVERT(X'${Buffer.from(text).toString('hex')}' USING utf8mb4)`,
        ),
      );
  }
});
