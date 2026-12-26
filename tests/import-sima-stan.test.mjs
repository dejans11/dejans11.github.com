import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const exporter = fileURLToPath(new URL('../scripts/import-sima-stan.mjs', import.meta.url));
const verifier = fileURLToPath(new URL('../scripts/verify-sima-stan.mjs', import.meta.url));
const digest = data => createHash('sha256').update(data).digest('hex');

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'pages-sima-test-'));
  t.after(() => {
    assert.ok(relative(tmpdir(), root).startsWith('pages-sima-test-'));
    rmSync(root, { recursive: true, force: true });
  });
  const site = join(root, 'site'), source = join(root, 'source');
  for (const dir of [site, join(source, 'dist'), join(source, 'images', 'sima-stan'), join(site, 'friends', 'other')]) mkdirSync(dir, { recursive: true });
  writeFileSync(join(site, '.nojekyll'), '');
  writeFileSync(join(site, 'index.html'), '<a href="/friends/sima-stan/">Simin stan</a>');
  writeFileSync(join(site, 'friends', 'other', 'index.html'), 'Keep this app');
  const html = '<!doctype html><html><head><title>Stan 13</title><link rel="stylesheet" href="style.css"><script defer src="dist/plan.js"></script></head><body><h1>Stan 13</h1><img src="images/sima-stan/plan.jpg"></body></html>';
  writeFileSync(join(source, 'index.html'), html);
  writeFileSync(join(source, 'style.css'), 'body {\n  color: #123;\n}\n');
  writeFileSync(join(source, 'dist', 'plan.js'), 'const photo="images/sima-stan/room.jpg";');
  writeFileSync(join(source, 'dist', 'three.LICENSE.txt'), 'Three.js MIT licence');
  writeFileSync(join(source, 'images', 'sima-stan', 'plan.jpg'), 'plan image');
  writeFileSync(join(source, 'images', 'sima-stan', 'room.jpg'), 'referenced room image');
  writeFileSync(join(source, 'images', 'sima-stan', 'unused.jpg'), 'not referenced');
  writeFileSync(join(source, '.env'), 'private');
  writeFileSync(join(source, 'private.ts'), 'private source');
  const run = () => spawnSync(process.execPath, [exporter, '--source', source], { cwd: site, encoding: 'utf8' });
  const verify = () => spawnSync(process.execPath, [verifier], { cwd: site, encoding: 'utf8' });
  return { source, site, html, destination: join(site, 'friends', 'sima-stan'), run, verify };
}

test('exports the complete referenced runtime, preserves source and other apps, and verifies release hashes', t => {
  const { source, site, html, destination, run, verify } = fixture(t);
  const result = run();
  assert.equal(result.status, 0, result.stderr);
  const published = readFileSync(join(destination, 'index.html'), 'utf8');
  assert.match(published, /href="style\.css\?v=[a-f0-9]{12}"/);
  assert.match(published, /src="dist\/plan\.js\?v=[a-f0-9]{12}"/);
  assert.equal((published.match(/data-site-analytics/g) || []).length, 1);
  assert.equal(readFileSync(join(source, 'index.html'), 'utf8'), html);
  assert.equal(readFileSync(join(site, 'friends', 'other', 'index.html'), 'utf8'), 'Keep this app');
  for (const path of ['style.css', 'dist/plan.js', 'dist/three.LICENSE.txt', 'images/sima-stan/plan.jpg', 'images/sima-stan/room.jpg']) {
    assert.deepEqual(readFileSync(join(destination, path)), readFileSync(join(source, path)));
  }
  for (const path of ['.env', 'private.ts', 'images/sima-stan/unused.jpg']) assert.equal(existsSync(join(destination, path)), false);
  const release = JSON.parse(readFileSync(join(destination, 'release.json')));
  assert.equal(release.app, 'sima-stan');
  assert.equal(release.files['index.html'].sourceSha256, digest(html));
  assert.equal(release.files['index.html'].sha256, digest(published));
  assert.equal(JSON.stringify(release).includes(source), false);
  const checked = verify();
  assert.equal(checked.status, 0, checked.stderr);
});

test('refreshes the managed export and cache revisions without retaining obsolete images', t => {
  const { source, destination, run } = fixture(t);
  assert.equal(run().status, 0);
  const before = readFileSync(join(destination, 'index.html'), 'utf8');
  writeFileSync(join(source, 'dist', 'plan.js'), 'const ready=true;');
  const result = run();
  assert.equal(result.status, 0, result.stderr);
  assert.notEqual(readFileSync(join(destination, 'index.html'), 'utf8'), before);
  assert.equal(existsSync(join(destination, 'images', 'sima-stan', 'room.jpg')), false);
  assert.equal((readFileSync(join(destination, 'index.html'), 'utf8').match(/data-site-analytics/g) || []).length, 1);
});

test('rejects a missing runtime image before changing the prepared release', t => {
  const { source, destination, run } = fixture(t);
  assert.equal(run().status, 0);
  const previous = readFileSync(join(destination, 'release.json'));
  rmSync(join(source, 'images', 'sima-stan', 'room.jpg'));
  const result = run();
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /room\.jpg/);
  assert.deepEqual(readFileSync(join(destination, 'release.json')), previous);
});

test('rejects a stylesheet path escaping the app before writing output', t => {
  const { source, destination, run } = fixture(t);
  writeFileSync(join(source, 'index.html'), '<head><link rel="stylesheet" href="../private.css"><script src="dist/plan.js"></script></head>');
  const result = run();
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /relative|stylesheet|path/i);
  assert.equal(existsSync(destination), false);
});

test('verifier detects a modified public asset', t => {
  const { destination, run, verify } = fixture(t);
  assert.equal(run().status, 0);
  writeFileSync(join(destination, 'style.css'), 'changed after export');
  const result = verify();
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /style\.css/);
});

test('Git newline conversion preserves a verified export on Windows checkouts', t => {
  const { site, destination, run, verify } = fixture(t);
  assert.equal(run().status, 0);
  const attributes = fileURLToPath(new URL('../.gitattributes', import.meta.url));
  writeFileSync(join(site, '.gitattributes'), existsSync(attributes) ? readFileSync(attributes) : '');
  for (const args of [
    ['init'],
    ['-c', 'core.autocrlf=true', 'add', '--', '.gitattributes', 'friends/sima-stan'],
  ]) {
    const result = spawnSync('git', args, { cwd: site, encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
  }
  // Remove only this test's generated app so checkout must recreate its bytes.
  rmSync(destination, { recursive: true });
  const checkout = spawnSync('git', ['-c', 'core.autocrlf=true', 'checkout-index', '--all'], { cwd: site, encoding: 'utf8' });
  assert.equal(checkout.status, 0, checkout.stderr);
  const result = verify();
  assert.equal(result.status, 0, result.stderr);
});
