import { createHash } from 'node:crypto';
import { lstatSync, readFileSync, realpathSync } from 'node:fs';
import { isAbsolute, join, relative, sep } from 'node:path';

const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const check = (condition, message) => { if (!condition) throw new Error(message); };
const usage = 'Usage: npm run verify:sima-stan [-- --url https://dejans11.github.io/friends/sima-stan/]\nRead-only release verification; never builds, commits or pushes.';

async function main(args) {
  if (args.length === 1 && args[0] === '--help') { console.log(usage); return; }
  check(args.length === 0 || (args.length === 2 && args[0] === '--url'), usage);
  const site = realpathSync(process.cwd());
  const root = realpathSync(join(site, 'friends', 'sima-stan'));
  const releaseBytes = readFileSync(join(root, 'release.json'));
  const release = JSON.parse(releaseBytes);
  check(release.app === 'sima-stan' && release.schemaVersion === 1 && release.files && typeof release.files === 'object', 'Invalid Simin stan release manifest.');
  const entries = Object.entries(release.files);
  for (const required of ['index.html', 'dist/plan.js', 'dist/three.LICENSE.txt']) check(release.files[required], `Missing required runtime: ${required}`);
  for (const [name, info] of entries) {
    check(/^[a-zA-Z0-9_./-]+$/.test(name) && !name.split('/').some(part => !part || part === '.' || part === '..'), `Invalid runtime path: ${name}`);
    const file = join(root, name), offset = relative(root, realpathSync(file));
    check(offset && offset !== '..' && !offset.startsWith('..' + sep) && !isAbsolute(offset) && lstatSync(file).isFile() && !lstatSync(file).isSymbolicLink(), `Invalid runtime file: ${name}`);
    check(hash(readFileSync(file)) === info.sha256, `Hash mismatch: ${name}`);
  }
  const html = readFileSync(join(root, 'index.html'), 'utf8');
  check((html.match(/data-site-analytics/g) || []).length === 1, 'Expected exactly one shared analytics loader.');
  for (const [name, info] of entries) if (/\.(?:css|js)$/.test(name)) check(html.includes(`${name}?v=${info.sha256.slice(0, 12)}`), `Missing cache revision: ${name}`);
  check(/href=["']\/friends\/sima-stan\/["']/.test(readFileSync(join(site, 'index.html'), 'utf8')), 'Homepage must link to /friends/sima-stan/.');
  console.log(`Verified local Simin stan: ${entries.length} runtime files, hashes, cache revisions, licence, analytics and homepage link.`);
  if (args.length === 0) return;

  const base = new URL(args[1]);
  check(['https:', 'http:'].includes(base.protocol) && base.pathname.endsWith('/') && !base.search && !base.hash && !base.username && !base.password, usage);
  const fetchBytes = async path => {
    const url = new URL(path, base);
    const response = await fetch(url, { headers: { 'Cache-Control': 'no-cache' }, signal: AbortSignal.timeout(15000) });
    check(response.ok, `HTTP ${response.status}: ${url}`);
    return Buffer.from(await response.arrayBuffer());
  };
  check(hash(await fetchBytes('release.json')) === hash(releaseBytes), 'Published release manifest differs from the prepared export.');
  check(hash(await fetchBytes('')) === release.files['index.html'].sha256, 'Published app route differs from the prepared HTML.');
  for (let i = 0; i < entries.length; i += 6) {
    await Promise.all(entries.slice(i, i + 6).map(async ([name, info]) => check(hash(await fetchBytes(name)) === info.sha256, `Published hash mismatch: ${name}`)));
  }
  const homepage = (await fetchBytes('/')).toString('utf8');
  check(/href=["']\/friends\/sima-stan\/["']/.test(homepage), 'Published homepage must link to the running app.');
  console.log(`Verified published Simin stan: app route, release manifest, ${entries.length} runtime assets and homepage link at ${base}`);
}

try { await main(process.argv.slice(2)); }
catch (error) { console.error(error.message); process.exitCode = 1; }
