import { access, readFile, writeFile } from 'node:fs/promises';
import { basename } from 'node:path';

const { name, version, exports: entries } = JSON.parse(await readFile('package.json', 'utf8'));
const usage = await readFile('docs/usage.md', 'utf8');
const lines = [
  usage.trimEnd().replaceAll('](./', '](../docs/'),
  '',
  `## Public imports for ${name} ${version}`,
  '',
  'File links are relative to this guide inside dist/.',
  '',
  '| Import | Types | Node ESM | CommonJS | Browser ESM |',
  '| --- | --- | --- | --- | --- |',
];

for (const [key, entry] of Object.entries(entries)) {
  const files = [entry.types, entry.import, entry.require, entry.browser];
  await Promise.all(files.map((file) => access(file)));
  const links = files.map((file) => `[${basename(file)}](${file.slice('./dist/'.length)})`);
  lines.push(`| \`${name}${key.slice(1)}\` | ${links.join(' | ')} |`);
}

await writeFile('dist/AGENTS.md', lines.join('\n') + '\n');
