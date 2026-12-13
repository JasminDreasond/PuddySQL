// Native drivers are never imported in the browser build.
const unavailable = {
  value: undefined,
  require() {
    throw new Error('Native drivers require Node.js. Use initSqliteWasm() in the browser.');
  },
};

export { unavailable as postgres, unavailable as nativeSqlite, unavailable as sqlite };
