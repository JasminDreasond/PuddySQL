import { openWasm, wasmQueries } from './SqliteWasm.mjs';

/** @type {Awaited<ReturnType<typeof openWasm>> | undefined} */
let db;
/** @type {ReturnType<typeof wasmQueries> | undefined} */
let queries;

if (typeof self === 'undefined' || typeof document !== 'undefined')
  throw new Error('Load puddysql/Worker inside a dedicated browser worker.');

self.onmessage = async ({ data: { id, method, args } }) => {
  try {
    let result;
    if (method === 'open') {
      if (db) throw new Error('SQLite worker already initialized.');
      db = await openWasm(args[0]);
      queries = wasmQueries(db);
    } else if (!db || !queries) {
      throw new Error('SQLite worker is not initialized.');
    } else if (method === 'close') {
      db.close();
      db = queries = undefined;
    } else if (method === 'all' || method === 'get' || method === 'run') {
      result = await queries[/** @type {'all'|'get'|'run'} */ (method)](args[0], args[1]);
    } else {
      throw new Error('Unknown SQLite worker method.');
    }
    self.postMessage({ id, result });
  } catch (cause) {
    const error = cause instanceof Error ? cause : new Error(String(cause));
    self.postMessage({
      id,
      error: {
        name: error.name,
        message: error.message,
        stack: error.stack,
        resultCode: 'resultCode' in error ? error.resultCode : undefined,
      },
    });
  }
};
