import { postgres, nativeSqlite } from './Drivers.mjs';

/**
 * Undefined when the optional PostgreSQL driver cannot be loaded.
 * @since — v1.0.0
 */
export const pg = postgres.value;

/**
 * Undefined when the optional SQLite native driver cannot be loaded.
 * @since — v1.0.0
 */
export const sqlite3 = nativeSqlite.value;
