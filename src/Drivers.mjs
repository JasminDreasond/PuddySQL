import { createRequire } from 'node:module';

const load = createRequire(import.meta.url);

/**
 * Keep a missing or broken native addon from blocking the other engine.
 * Preserve the original error for diagnostics when that driver is requested.
 * @template T
 * @param {string} name
 * @param {string} packages
 * @returns {{ value: T | undefined, require: () => T }}
 */
function optionalDriver(name, packages) {
  try {
    const value = load(name);
    return { value, require: () => value };
  } catch (cause) {
    return {
      value: undefined,
      require() {
        throw new Error(
          `Cannot load ${name}. Install compatible drivers with npm install ${packages} and check the installation.`,
          { cause },
        );
      },
    };
  }
}

/**
 * @type {ReturnType<typeof optionalDriver<typeof import('pg')>>}
 * @since — v1.0.0
 */
export const postgres = optionalDriver('pg', 'pg');
/**
 * @type {ReturnType<typeof optionalDriver<typeof import('sqlite3')>>}
 * @since — v1.0.0
 */
export const nativeSqlite = optionalDriver('sqlite3', 'sqlite sqlite3');
/**
 * @type {ReturnType<typeof optionalDriver<typeof import('sqlite')>>}
 * @since — v1.0.0
 */
export const sqlite = optionalDriver('sqlite', 'sqlite sqlite3');
