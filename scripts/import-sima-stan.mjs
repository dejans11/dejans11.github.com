import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { withSiteAnalytics } from './site-analytics.mjs';

const usage = 'Usage: npm run import:sima-stan -- --source <built-project-folder>\nReads an existing build; never builds, commits, pushes, or changes the source.';
const hash = bytes => createHash('sha256').update(bytes).digest('hex');

function inside(parent, child) {
  const offset = relative(parent, child);
  if (!offset || offset === '..' || offset.startsWith('..' + sep) || isAbsolute(offset)) throw new Error('Path must stay inside its parent directory.');
}

function directory(path) {
  if (existsSync(path) && (!lstatSync(path).isDirectory() || lstatSync(path).isSymbolicLink())) throw new Error(`Expected a regular directory: ${path}`);
}

function sourceFile(source, name) {
  if (!/^[a-zA-Z0-9_./-]+$/.test(name) || name.split('/').some(part => !part || part === '.' || part === '..')) throw new Error(`Invalid relative runtime path: ${name}`);
  const path = resolve(source, name);
  inside(source, path);
  if (!existsSync(path) || !lstatSync(path).isFile() || lstatSync(path).isSymbolicLink()) throw new Error(`Missing regular runtime file: ${name}`);
  inside(source, realpathSync(path));
  return readFileSync(path);
}

function sourceRevision(source) {
  if (!existsSync(join(source, '.git'))) return { sourceCommit: null, sourceWorkingTreeDirty: null };
  const git = args => {
    const result = spawnSync('git', ['--no-optional-locks', '-c', `safe.directory=${source.replaceAll('\\', '/')}`, '-C', source, ...args], { encoding: 'utf8' });
    if (result.status !== 0) throw new Error('Cannot read the source Git revision.');
    return result.stdout.trim();
  };
  return { sourceCommit: git(['rev-parse', 'HEAD']), sourceWorkingTreeDirty: git(['status', '--porcelain']).length > 0 };
}

function main(args) {
  if (args.length === 1 && args[0] === '--help') { console.log(usage); return; }
  if (args.length !== 2 || args[0] !== '--source' || !args[1]) throw new Error(usage);
  const site = realpathSync(process.cwd()), source = realpathSync(resolve(args[1]));
  if (!existsSync(join(site, '.nojekyll'))) throw new Error('Run from the website repository root.');
  const friends = join(site, 'friends'), destination = join(friends, 'sima-stan');
  inside(site, destination);
  directory(friends); directory(destination);
  const sourceOffset = relative(destination, source);
  if (!sourceOffset || (!isAbsolute(sourceOffset) && sourceOffset !== '..' && !sourceOffset.startsWith('..' + sep))) throw new Error('Source must be separate from the website export.');
  if (existsSync(destination)) {
    const prior = join(destination, 'release.json');
    if (!existsSync(prior) || JSON.parse(readFileSync(prior, 'utf8')).app !== 'sima-stan') throw new Error('Refusing to replace an unmanaged app directory.');
  }

  const revision = sourceRevision(source);
  const files = new Map();
  const add = name => {
    if (!files.has(name)) files.set(name, sourceFile(source, name));
    return files.get(name);
  };
  const html = add('index.html').toString('utf8');
  const attribute = (tag, name) => tag.match(new RegExp(`\\b${name}\\s*=\\s*(["'])(.*?)\\1`, 'i'))?.[2];
  for (const [tag] of html.matchAll(/<link\b[^>]*>/gi)) {
    if (attribute(tag, 'rel') !== 'stylesheet') continue;
    const name = attribute(tag, 'href');
    if (!name || !/^[a-zA-Z0-9_-]+\.css$/.test(name)) throw new Error(`Use a root-relative-within-app stylesheet filename: ${name}`);
    add(name);
  }
  for (const [tag] of html.matchAll(/<script\b[^>]*>/gi)) {
    if (/\bdata-site-analytics\b/i.test(tag)) continue;
    const name = attribute(tag, 'src');
    if (name && name !== 'dist/plan.js') throw new Error(`Unsupported runtime script path: ${name}. Use the built app.`);
    if (name) add(name);
  }
  if (!files.has('dist/plan.js')) throw new Error('Missing built dist/plan.js script. Run the source build first.');
  add('dist/three.LICENSE.txt');
  for (const [name, bytes] of [...files]) {
    if (!/\.(?:html|css|js)$/.test(name)) continue;
    for (const [image] of bytes.toString('utf8').matchAll(/images\/[a-zA-Z0-9_./-]+\.(?:jpe?g|png|webp|svg|gif)\b/g)) add(image);
  }

  const publishedHtml = withSiteAnalytics(html.replace(/\b(href|src)\s*=\s*(["'])([^"']+)\2/gi, (tag, attribute, quote, name) => {
    if (!files.has(name) || !/\.(?:css|js)$/.test(name)) return tag;
    return `${attribute}=${quote}${name}?v=${hash(files.get(name)).slice(0, 12)}${quote}`;
  }));
  const published = new Map(files);
  published.set('index.html', Buffer.from(publishedHtml));
  const release = {
    app: 'sima-stan', schemaVersion: 1, sourceRepository: 'dejans11/sima-stan', ...revision,
    files: Object.fromEntries([...published].sort(([a], [b]) => a.localeCompare(b)).map(([name, bytes]) => [name, { sourceSha256: hash(files.get(name)), sha256: hash(bytes) }]))
  };
  // Capture a consistent runtime snapshot while leaving active source work alone.
  for (const [name, bytes] of files) if (hash(sourceFile(source, name)) !== hash(bytes)) throw new Error(`Source changed during export: ${name}. Retry after the source update finishes.`);
  if (sourceRevision(source).sourceCommit !== revision.sourceCommit) throw new Error('Source revision changed during export. Retry after the source update finishes.');

  const staging = mkdtempSync(join(site, '.game-export-sima-'));
  const next = join(staging, 'next'), previous = join(staging, 'previous');
  let movedPrevious = false, keepRecovery = false;
  try {
    for (const [name, bytes] of published) {
      const target = join(next, name);
      inside(staging, target);
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, bytes);
    }
    writeFileSync(join(next, 'release.json'), JSON.stringify(release, null, 2) + '\n');
    mkdirSync(friends, { recursive: true });
    if (existsSync(destination)) { renameSync(destination, previous); movedPrevious = true; }
    try { renameSync(next, destination); }
    catch (error) {
      if (movedPrevious) {
        try { renameSync(previous, destination); }
        catch (restoreError) { keepRecovery = true; throw new Error(`${error.message}; restore failed: ${restoreError.message}. Recovery retained at ${staging}`); }
      }
      throw error;
    }
  } finally {
    if (!keepRecovery) { inside(site, staging); rmSync(staging, { recursive: true }); }
  }
  console.log(`Exported Simin stan: ${published.size} runtime files to friends/sima-stan/. Source working tree dirty: ${revision.sourceWorkingTreeDirty ?? 'not a Git checkout'}. No source changes, commits or pushes.`);
}

try { main(process.argv.slice(2)); }
catch (error) { console.error(error.message); process.exitCode = 1; }
