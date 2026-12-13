import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, readdir } from 'node:fs/promises';
import { once } from 'node:events';
import { extname } from 'node:path';
import { chromium } from 'playwright';

const manual = process.argv.includes('--serve');
const pkg = JSON.parse(await readFile('package.json', 'utf8'));
const imports = { '@sqlite.org/sqlite-wasm': '/sqlite/index.mjs' };
for (const [key, entry] of Object.entries(pkg.exports)) {
  imports[pkg.name + key.slice(1)] = entry.browser.slice(1);
}

const page = (await readFile('test/browser.html', 'utf8')).replace(
  '<!-- imports -->',
  `<script type="importmap">${JSON.stringify({ imports })}</script>`,
);

// Only expose the test page and runtime assets on loopback.
const assets = new Map([['/console.mjs', 'test/console.mjs']]);
assets.set('/opfs-worker.mjs', 'test/opfs-worker.mjs');
for (const [url, dir] of [
  ['/dist/browser/', 'dist/browser'],
  ['/sqlite/', 'node_modules/@sqlite.org/sqlite-wasm/dist'],
]) {
  for (const name of await readdir(dir)) {
    if (/\.(m?js|wasm)$/.test(name)) assets.set(url + name, dir + '/' + name);
  }
}

const server = createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader('Cross-Origin-Embedder-Policy', 'require-corp');
  const pathname = req.url.split('?')[0];
  if (pathname === '/') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    return res.end(page);
  }
  const path = assets.get(pathname);
  if (!path) return res.writeHead(404).end();
  try {
    let data = await readFile(path);
    // Module workers do not inherit the page's import map.
    if (path.startsWith('dist/browser/'))
      data = data
        .toString()
        .replaceAll('@sqlite.org/sqlite-wasm', imports['@sqlite.org/sqlite-wasm']);
    res.writeHead(200, {
      'Content-Type': extname(path) === '.wasm' ? 'application/wasm' : 'text/javascript',
    });
    res.end(data);
  } catch (error) {
    console.error(error);
    res.writeHead(500).end();
  }
});
server.listen(manual ? Number(process.env.PORT || 4173) : 0, '127.0.0.1');
await once(server, 'listening');
const url = `http://127.0.0.1:${server.address().port}/`;
console.log(`PuddySQL browser tests at ${url}`);

if (!manual) {
  let browser;
  try {
    browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
    const tab = await browser.newPage();
    tab.on('pageerror', (error) => {
      console.error(error);
      process.exitCode = 1;
    });
    tab.on('requestfailed', (request) => console.error(request.url(), request.failure()));
    await tab.goto(url);
    async function checkSuite() {
      await tab.waitForSelector('#suite[data-result]');
      assert.equal(
        await tab.getAttribute('#suite', 'data-result'),
        'pass',
        await tab.innerText('#suite'),
      );
      await tab.waitForSelector('#verification[data-state]');
      assert.notEqual(
        await tab.getAttribute('#verification', 'data-state'),
        'fail',
        await tab.innerText('#verification'),
      );
      await tab.waitForSelector('#summary[data-state]');
    }
    await checkSuite();
    console.log(await tab.innerText('#suite'));
    for (const mode of ['main', 'worker']) {
      if (mode === 'worker') {
        await Promise.all([tab.waitForEvent('load'), tab.selectOption('#mode', mode)]);
        await checkSuite();
        assert.ok(!(await tab.innerText('#results')).includes('Saved main'));
      }
      assert.equal(await tab.inputValue('#mode'), mode);
      await tab.click('#sample');
      const note = 'Saved ' + mode + ' ' + Date.now();
      await tab.fill('#params', JSON.stringify([note]));
      await tab.evaluate(() => document.querySelector('#summary').removeAttribute('data-state'));
      await tab.click('#execute');
      await tab.waitForSelector('#summary[data-state]');
      assert.equal(
        await tab.getAttribute('#summary', 'data-state'),
        'pass',
        await tab.innerText('#summary'),
      );
      await Promise.all([tab.waitForEvent('load'), tab.click('#verify')]);
      await checkSuite();
      assert.equal(await tab.getAttribute('#verification', 'data-state'), 'pass');
      assert.ok(
        (await tab.innerText('#results')).includes(note),
        'Console note missing after reload',
      );
      console.log(await tab.innerText('#verification'));
      console.log('PASS · Console note survived reload');
      await tab.reload();
      await checkSuite();
      assert.ok(
        (await tab.innerText('#results')).includes(note),
        'Note missing after ordinary refresh',
      );
      console.log('PASS · Ordinary refresh preserved console data');
    }
    await Promise.all([tab.waitForEvent('load'), tab.selectOption('#mode', 'main')]);
    await checkSuite();
    assert.match(await tab.innerText('#results'), /Saved main/);
    assert.doesNotMatch(await tab.innerText('#results'), /Saved worker/);

    // Simulate storage loss only in Playwright's disposable browser context.
    await tab.addInitScript(() => localStorage.clear());
    await Promise.all([tab.waitForEvent('load'), tab.click('#verify')]);
    await tab.waitForSelector('#verification[data-state]');
    assert.equal(await tab.getAttribute('#verification', 'data-state'), 'fail');
    assert.match(await tab.innerText('#verification'), /no such table: lab_refresh/);
    console.log('PASS · Missing database detected');
  } finally {
    server.close();
    await browser?.close();
  }
}
