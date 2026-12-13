// Keep PostgreSQL-only consumers independent of the SQLite wrapper's declarations.
/** @ts-ignore The optional sqlite peer may be absent in the consuming application. */
type OptionalDatabase = import('sqlite').Database;

// An unresolved import becomes any, which would erase PgPool from getDb().
export type SqliteDb = 0 extends 1 & OptionalDatabase ? never : OptionalDatabase;

/** @ts-ignore The optional WASM peer may be absent in the consuming application. */
type OptionalWasm = import('@sqlite.org/sqlite-wasm').Database;
export type WasmDb = 0 extends 1 & OptionalWasm ? never : OptionalWasm;

export type WasmOptions = { filename?: string; flags?: string; opfs?: boolean };

// Node-only consumers may compile without the DOM library.
export type BrowserWorker = typeof globalThis extends { Worker: { prototype: infer W } }
  ? W
  : never;

export type BrowserWorkerOptions = typeof globalThis extends {
  Worker: infer W extends new (...args: any[]) => unknown;
}
  ? ConstructorParameters<W>[1]
  : never;
