import PuddySql from 'puddysql';

const db = new PuddySql.Instance();
const byId = (id) => document.getElementById(id);
const verification = byId('verification');
const summary = byId('summary');
const results = byId('results');
const mode = byId('mode');
const workerMode = new URLSearchParams(location.search).get('mode') === 'worker';
mode.value = workerMode ? 'worker' : 'main';
const pending = 'puddysql.lab.pending.' + mode.value;
mode.onchange = async () => {
  mode.disabled = true;
  if (!db.isSqlEngineEmpty()) await db.destroy();
  location.href = mode.value === 'worker' ? '/?mode=worker' : '/';
};

function report(element, state, message) {
  element.textContent = message;
  element.dataset.state = state;
}

function render(rows) {
  if (!rows.length) return;
  const table = document.createElement('table');
  const keys = Object.keys(rows[0]);
  const header = table.createTHead().insertRow();
  for (const key of keys) {
    const cell = document.createElement('th');
    cell.textContent = key;
    header.append(cell);
  }
  const body = table.createTBody();
  for (const row of rows) {
    const tr = body.insertRow();
    for (const key of keys)
      tr.insertCell().textContent = row[key] === null ? 'NULL' : String(row[key]);
  }
  results.append(table);
}

async function execute() {
  results.replaceChildren();
  const start = performance.now();
  try {
    const params = JSON.parse(byId('params').value);
    if (!Array.isArray(params)) throw new Error('Parameters must be a JSON array.');
    const method = byId('method').value;
    db.setIsDebug(byId('debug').checked);
    const data = await db[method](byId('sql').value, params);
    const rows = Array.isArray(data) ? data : data === null ? [] : [data];
    const duration = (performance.now() - start).toFixed(1);
    render(rows);
    const count = method === 'run' ? 'Statement completed' : rows.length + ' rows';
    report(summary, 'pass', count + ' · ' + duration + ' ms');
    byId('storage').textContent = workerMode
      ? '/puddysql-lab.sqlite3'
      : db.getDb().storageSize() + ' B';
  } catch (error) {
    report(summary, 'fail', String(error));
  }
}

function preset(id, sql, method = 'all', params = []) {
  byId(id).onclick = () => {
    byId('sql').value = sql;
    byId('method').value = method;
    byId('params').value = JSON.stringify(params);
    byId('sql').focus();
  };
}

async function verify() {
  byId('verify').disabled = true;
  try {
    const token = crypto.randomUUID();
    // BEGIN rejects if the console already has an open transaction.
    await db.run('BEGIN', []);
    try {
      await db.run(
        'CREATE TABLE IF NOT EXISTS lab_refresh (id INTEGER PRIMARY KEY, token TEXT)',
        [],
      );
      await db.run('INSERT OR REPLACE INTO lab_refresh VALUES (1, $1)', [token]);
      await db.run('COMMIT', []);
    } catch (error) {
      await db.run('ROLLBACK', []).catch(() => {});
      throw error;
    }
    sessionStorage.setItem(pending, token);
    await db.destroy();
    location.reload();
  } catch (error) {
    report(verification, 'fail', String(error));
    byId('verify').disabled = false;
  }
}

try {
  if (workerMode) {
    await db.initSqliteWasmWorker({
      workerUrl: '/opfs-worker.mjs',
      filename: '/puddysql-lab.sqlite3',
      opfs: true,
    });
  } else {
    const { default: init } = await import('@sqlite.org/sqlite-wasm');
    const sqlite = await init();
    db.setSqliteWasm(new sqlite.oo1.JsStorageDb('local'));
  }
  const expected = sessionStorage.getItem(pending);
  if (expected) {
    sessionStorage.removeItem(pending);
    try {
      const row = await db.get('SELECT token FROM lab_refresh WHERE id = 1');
      if (row?.token !== expected)
        throw new Error('Expected ' + expected + ', found ' + (row?.token ?? 'no row'));
      report(verification, 'pass', 'PASS · Recovered after reload · ' + row.token);
    } catch (error) {
      report(verification, 'fail', 'FAIL · ' + error);
    }
  } else {
    report(verification, 'ready', 'Connected · No reload test pending.');
  }
  await db.run(
    'CREATE TABLE IF NOT EXISTS lab_notes (id INTEGER PRIMARY KEY, body TEXT, created_at TEXT DEFAULT CURRENT_TIMESTAMP)',
    [],
  );
  preset('notes', byId('sql').value);
  preset('sample', 'INSERT INTO lab_notes (body) VALUES ($1)', 'run', ['Hello from SQLite']);
  preset('schema', "SELECT name, sql FROM sqlite_schema WHERE type = 'table' ORDER BY name");
  byId('execute').onclick = execute;
  byId('sql').onkeydown = (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      event.preventDefault();
      execute();
    }
  };
  byId('verify').onclick = verify;
  byId('verify').disabled = byId('editor').disabled = false;
  await execute();
} catch (error) {
  report(verification, 'fail', 'Persistent storage unavailable · ' + error);
}
