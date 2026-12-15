// The deploy tools are this repo's own, pinned by tools/deploy's lockfile.
//
// The site's upload (dist/ to the Pages project rabbithouse-maker) and the room service (server/rooms) used to go out
// with `npx wrangler`, which fetches whatever wrangler was published last. Now wrangler lives in tools/deploy with a
// lockfile of its own, as in Beyond Dawn: `npm ci` installs exactly what the lockfile names and checks every
// package against its recorded hash, and --ignore-scripts lets no package run code while it installs. A version changes
// only when someone edits tools/deploy/package.json on purpose, vets the new version (studio-hq docs/handbook/DAVID.md,
// safe installs), runs `npm install --package-lock-only --ignore-scripts --before=<a date a week back>` in tools/deploy
// (no package in the tree newer than a week) and commits both files.
//
//   node tools/deploy-tools.mjs                   install if needed, then print the pinned versions
//   node tools/deploy-tools.mjs wrangler <args>   run the pinned wrangler (installs first if needed), e.g.
//       node tools/deploy-tools.mjs wrangler pages deploy dist --project-name rabbithouse-maker --branch preview
//       cd server/rooms && node ../../tools/deploy-tools.mjs wrangler deploy        (only on David's word)
//
// The install is skipped when the lockfile is the one last installed (its hash is kept beside the installed tree) and
// every pinned package is at its pinned version. Install messages go to stderr, so a tool's own output stays clean.
import { execSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const DEPLOY_DIR = fileURLToPath(new URL('./deploy/', import.meta.url));
const TOOLS = { wrangler: ['wrangler', 'bin/wrangler.js'] };

const read = (f) => readFileSync(join(DEPLOY_DIR, f), 'utf8');
const pins = () => JSON.parse(read('package.json')).dependencies;
const installed = (pkg) => {
  try {
    return JSON.parse(read(`node_modules/${pkg}/package.json`)).version;
  } catch {
    return null;
  }
};
let ready = false;

/** Install the pinned tools unless the installed tree is already exactly the lockfile's. */
export function installDeployTools() {
  if (ready) return;
  const lock = createHash('sha256').update(read('package-lock.json')).digest('hex');
  let stamp = null;
  try {
    stamp = read('node_modules/.installed-lock').trim();
  } catch {
    // never installed in this checkout
  }
  const atPins = () => Object.entries(pins()).every(([pkg, version]) => installed(pkg) === version);
  if (stamp !== lock || !atPins()) {
    console.error('deploy-tools: installing the pinned deploy tools (npm ci --ignore-scripts in tools/deploy)');
    execSync('npm ci --ignore-scripts --no-audit --no-fund', { cwd: DEPLOY_DIR, stdio: ['ignore', 2, 2] });
    for (const [pkg, version] of Object.entries(pins())) {
      if (installed(pkg) !== version) throw new Error(`deploy-tools: ${pkg} is ${installed(pkg)} after the install, not the pinned ${version}`);
    }
    writeFileSync(join(DEPLOY_DIR, 'node_modules', '.installed-lock'), `${lock}\n`);
  }
  ready = true;
}

/** Full path of a pinned tool's script, run as `node <path> ...`. Installs first if needed. */
export function deployTool(name) {
  const tool = TOOLS[name];
  if (!tool) throw new Error(`deploy-tools: no tool "${name}" (${Object.keys(TOOLS).join(', ')})`);
  installDeployTools();
  return join(DEPLOY_DIR, 'node_modules', tool[0], tool[1]);
}

if (/deploy-tools\.mjs$/.test(process.argv[1] ?? '')) {
  const [name, ...args] = process.argv.slice(2);
  if (name) {
    const r = spawnSync(process.execPath, [deployTool(name), ...args], { stdio: 'inherit' });
    process.exit(r.status ?? 1);
  }
  installDeployTools();
  for (const [pkg, version] of Object.entries(pins())) console.log(`${pkg} ${installed(pkg)} (pinned ${version})`);
}
