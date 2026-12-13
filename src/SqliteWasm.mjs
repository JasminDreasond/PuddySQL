/** @typedef {import('./SqliteTypes.mjs').WasmOptions} WasmOptions */

/**
 * @param {WasmOptions} [options]
 * @since — v1.0.0
 */
export async function openWasm({ filename = ':memory:', flags, opfs = false } = {}) {
  if (typeof opfs !== 'boolean') throw new TypeError('opfs must be a boolean.');
  if (typeof filename !== 'string' || !filename || (opfs && !/^\/[^/]/.test(filename)))
    throw new TypeError('Expected a filename or an absolute OPFS path like /notes.sqlite3.');
  const { default: init } = await import('@sqlite.org/sqlite-wasm');
  const sqlite3 = await init();
  if (opfs && !sqlite3.oo1.OpfsDb)
    throw new Error(
      'SQLite WASM OPFS requires a cross-origin isolated browser worker with OPFS support.',
    );
  const Database = opfs ? sqlite3.oo1.OpfsDb : sqlite3.oo1.DB;
  return new Database(filename, flags);
}

/**
 * @param {import('./SqliteTypes.mjs').WasmDb} db
 * @since — v1.0.0
 */
export function wasmQueries(db) {
  return {
    /** @param {string} sql @param {any[]} params */
    async all(sql, params) {
      return db.selectObjects(sql, params?.length ? params : undefined).map((row) => ({ ...row }));
    },
    /** @param {string} sql @param {any[]} params */
    async get(sql, params) {
      const row = db.selectObject(sql, params?.length ? params : undefined);
      return row && { ...row };
    },
    /** @param {string} sql @param {any[]} params */
    async run(sql, params) {
      db.exec({ sql, bind: params?.length ? params : undefined });
      return { changes: db.changes(), lastID: db.selectValue('SELECT last_insert_rowid()') };
    },
  };
}
