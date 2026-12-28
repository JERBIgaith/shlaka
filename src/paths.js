'use strict';
const os = require('os');
const path = require('path');

// Folders that tools rebuild on their own. Deleting them is normal, so nothing gets thrown.
const REBUILDABLE = new Set([
  'node_modules', 'dist', 'build', 'out', 'target', 'coverage', 'htmlcov', 'tmp', 'temp',
  '.next', '.nuxt', '.output', '.svelte-kit', '.astro', '.turbo', '.cache', '.parcel-cache', '.vite',
  '.angular', '.expo', '.gradle', '.dart_tool', '__pycache__', '.pytest_cache', '.mypy_cache',
  '.ruff_cache', '.tox', '.nox', '.venv', 'venv', '.eggs', 'deriveddata', 'cmakefiles', '.terraform',
  '.nyc_output', 'storybook-static', 'test-results', 'playwright-report',
]);

const SYSTEM = [
  '/bin', '/boot', '/dev', '/etc', '/lib', '/lib64', '/opt', '/proc', '/root', '/sbin', '/srv', '/sys', '/usr', '/var',
  '/home', '/users', '/system', '/library', '/applications', '/volumes', '/private',
  'c:/windows', 'c:/program files', 'c:/program files (x86)', 'c:/programdata', 'c:/users',
];

const clean = (p) => p.replace(/\\/g, '/').replace(/\/{2,}/g, '/').replace(/(.)\/+$/, '$1');

// Turns what was typed into an absolute path with forward slashes, or null when it depends on
// something only the shell knows.
function resolve(typed, ctx) {
  let p = typed.replace(/\\/g, '/');
  const home = clean(ctx.home);
  p = p.replace(/^~(?=\/|$)/, home)
    .replace(/^(\$HOME|\$\{HOME\}|\$env:USERPROFILE|\$env:HOME|%USERPROFILE%)(?=\/|$)/i, home)
    .replace(/^(\$PWD|\$\{PWD\}|\$\(pwd\))(?=\/|$)/i, ctx.cwd ? clean(ctx.cwd) : '$PWD')
    .replace(/^(\$TMPDIR|\$\{TMPDIR\}|\$env:TEMP|\$env:TMP|%TEMP%|%TMP%)(?=\/|$)/i, clean(ctx.tmp));
  if (/[$%]/.test(p)) return null;
  p = p.replace(/^\/([a-z])(?=\/|$)/i, (m, d) => (ctx.windows ? `${d}:` : m)); // Git Bash: /c/Users
  if (!/^(\/|[a-z]:)/i.test(p)) {
    if (!ctx.cwd) return null;
    p = `${clean(ctx.cwd)}/${p}`;
  }
  p = p.replace(/^([a-z]):$/i, '$1:/');
  return clean(path.posix.normalize(p));
}

const inside = (child, parent) => child.startsWith(parent.endsWith('/') ? parent : `${parent}/`);

// Says how bad it would be to delete one path recursively:
//   'fine'         rebuildable or temporary
//   'unclear'      depends on a variable that could be empty
//   'folder'       an ordinary folder that may not come back
//   anything else  a short reason why it's a disaster
function classify(typed, ctx) {
  const fold = (s) => (ctx.windows || ctx.mac ? s.toLowerCase() : s);
  const home = fold(clean(ctx.home));
  const cwd = ctx.cwd ? fold(clean(ctx.cwd)) : null;
  const root = ctx.root ? fold(clean(ctx.root)) : cwd;

  const everything = /(^|[\\/])(\*|\.\*|\{\*,\.\*\}|\.\[!\.\]\*)$/.test(typed);
  const base = everything ? typed.replace(/[^\\/]*$/, '') || '.' : typed;
  const full = resolve(base, ctx);
  if (full === null) {
    const last = clean(typed).split('/').filter((s) => s !== '*').pop() || '';
    return REBUILDABLE.has(last.toLowerCase()) ? 'fine' : 'unclear';
  }
  const p = fold(full);

  if (p === '/' || /^[a-z]:\/?$/i.test(p)) return 'the whole drive';
  if (p === home) return 'the entire home folder';
  const temps = ['/tmp', '/var/tmp', '/private/tmp', '/var/folders', '/private/var/folders', ctx.tmp, ctx.scratch]
    .filter(Boolean).map((t) => fold(clean(t)));
  if (temps.some((t) => inside(p, t) || (everything && p === t))) return 'fine';
  if (SYSTEM.includes(p.toLowerCase())) return 'a system folder';
  if (inside(home, p)) return 'a folder that contains the home folder';
  if (/(^|\/)\.git$/.test(p)) return 'the .git folder, which holds the whole project history';
  if (root && (p === root || inside(root, p))) return 'the whole project';
  if (cwd && (p === cwd || inside(cwd, p))) return 'the folder it is working in';

  // Only folders below the project (or below home) count as rebuildable, never /build itself.
  const anchor = [root, cwd, home].find((a) => a && inside(p, a));
  const parts = (anchor ? p.slice(anchor.length) : p).split('/').filter(Boolean);
  if (anchor && parts.some((s) => REBUILDABLE.has(s.toLowerCase()) || /\.egg-info$/.test(s))) return 'fine';
  return 'folder';
}

function context(extra = {}) {
  const platform = extra.platform || process.platform;
  return {
    windows: platform === 'win32',
    mac: platform === 'darwin',
    home: extra.home || os.homedir(),
    tmp: extra.tmp || os.tmpdir(),
    cwd: extra.cwd || process.cwd(),
    root: extra.root || extra.cwd || process.cwd(),
    scratch: extra.scratch || null,
  };
}

module.exports = { classify, context, resolve, clean };
