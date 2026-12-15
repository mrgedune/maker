import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// tools/deploy holds the wrangler the site and the room service go online with (tools/deploy-tools.mjs). These check
// the pin itself, without installing anything: an exact version, and a lockfile that names it, every package hashed,
// from npm's registry.
const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const pkg = JSON.parse(read('tools/deploy/package.json'));
const lock = JSON.parse(read('tools/deploy/package-lock.json'));

test('the deploy tools are pinned to exact versions', () => {
  assert.ok(pkg.dependencies.wrangler);
  for (const [name, version] of Object.entries(pkg.dependencies)) {
    assert.match(version, /^\d+\.\d+\.\d+$/, `${name} must be an exact version, not "${version}"`);
  }
});

test('the lockfile is the one for those pins', () => {
  assert.deepEqual(lock.packages[''].dependencies, pkg.dependencies, 'make the lockfile again in tools/deploy');
  for (const [name, version] of Object.entries(pkg.dependencies)) {
    assert.equal(lock.packages[`node_modules/${name}`]?.version, version, name);
  }
});

test('every locked package comes from the npm registry with its hash', () => {
  for (const [path, entry] of Object.entries(lock.packages)) {
    if (!path) continue;
    assert.ok(entry.resolved?.startsWith('https://registry.npmjs.org/'), `${path} comes from ${entry.resolved}`);
    assert.match(entry.integrity ?? '', /^sha512-/, `${path} has no sha512 integrity`);
  }
});

test('the deploy notes name the pinned wrangler, not npx', () => {
  for (const f of ['README.md', 'server/rooms/wrangler.jsonc', 'server/rooms/worker.js']) {
    assert.doesNotMatch(read(f), /(^|[^`])npx\s+wrangler|`npx wrangler (deploy|pages)/m, f);
  }
});
