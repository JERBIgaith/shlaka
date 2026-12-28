'use strict';
const fs = require('fs');
const path = require('path');
const { parse } = require('./parse');
const { classify, context, clean } = require('./paths');

// level 'block': the slipper lands and the command never runs.
// level 'ask':   the slipper lands and the person decides.
const block = (what, tip) => ({ level: 'block', what, tip });
const ask = (what, tip) => ({ level: 'ask', what, tip });

const KEYWORDS = new Set(['if', 'then', 'else', 'elif', 'do', 'while', 'until', '!', '{', 'time', 'try', 'catch', 'finally']);
const SHELLS = new Set(['sh', 'bash', 'zsh', 'dash', 'ksh', 'fish']);
const POWERSHELLS = new Set(['powershell', 'pwsh']);
const DATABASES = new Set([
  'psql', 'mysql', 'mariadb', 'sqlite3', 'sqlcmd', 'duckdb', 'clickhouse-client', 'cockroach', 'mongosh', 'mongo', 'bq', 'snowsql',
]);
const MAIN = /^(main|master|trunk|production|prod|release)$/i;

const name = (text) => clean(text).split('/').pop().toLowerCase().replace(/\.(exe|cmd|bat)$/, '');

// Strips everything in front of the real command: FOO=1 sudo -u x env timeout 5 nohup ...
function unwrap(words) {
  let w = words.slice();
  for (;;) {
    if (!w.length) return w;
    const first = w[0].text;
    if (!w[0].quoted && KEYWORDS.has(first)) { w = w.slice(1); continue; }
    if (/^[A-Za-z_][A-Za-z0-9_]*\+?=/.test(first)) { w = w.slice(1); continue; }
    const n = name(first);
    if (['sudo', 'doas', 'env', 'nice', 'ionice', 'stdbuf', 'timeout', 'setsid'].includes(n)) {
      const takesValue = { sudo: /^-[ughpCDRT]$/, doas: /^-[uC]$/, env: /^-[uCS]$/, nice: /^-n$/, ionice: /^-[cnp]$/, timeout: /^-[ks]$/ }[n];
      w = w.slice(1);
      while (w.length && w[0].text.startsWith('-')) w = w.slice(takesValue && takesValue.test(w[0].text) ? 2 : 1);
      if (n === 'timeout' && w.length) w = w.slice(1);
      continue;
    }
    if (['command', 'builtin', 'exec', 'nohup', 'busybox', 'rtk'].includes(n)) {
      w = w.slice(1);
      while (w.length && w[0].text.startsWith('-')) w = w.slice(1);
      continue;
    }
    return w;
  }
}

const flag = (args, short, ...long) => args.some((a) => (short && /^-[A-Za-z]+$/.test(a) && [...short].some((s) => a.includes(s)))
  || long.some((l) => a === l || a.startsWith(`${l}=`)));

function deletion(targets, ctx, verb) {
  let worst = null;
  for (const t of targets) {
    const kind = classify(t, ctx);
    if (kind === 'fine') continue;
    if (kind === 'unclear') worst = worst || ask(`${verb} on ${t}, and nobody knows what that expands to`, 'If the variable is empty, this deletes the wrong thing. Use the full path.');
    else if (kind === 'folder') worst = worst || ask(`${verb} on ${t}`, 'Move it aside instead, or let the user confirm that it can go.');
    else return block(`${verb} on ${kind}`, 'Delete only the specific files that need to go.');
  }
  return worst;
}

function branchName(dir) {
  try {
    for (let d = path.resolve(dir); ; d = path.dirname(d)) {
      let git = path.join(d, '.git');
      if (fs.existsSync(git)) {
        if (fs.statSync(git).isFile()) git = path.resolve(d, fs.readFileSync(git, 'utf8').replace(/^gitdir:\s*/, '').trim());
        const head = fs.readFileSync(path.join(git, 'HEAD'), 'utf8').trim();
        return head.startsWith('ref: refs/heads/') ? head.slice(16) : null;
      }
      if (path.dirname(d) === d) return null;
    }
  } catch { return null; }
}

function git(args, ctx) {
  let dir = ctx.cwd;
  while (args.length && args[0].startsWith('-')) {
    if (args[0] === '-C' && args[1]) dir = path.resolve(dir || '.', args[1]);
    args = args.slice(/^(-C|-c|--git-dir|--work-tree|--namespace)$/.test(args[0]) ? 2 : 1);
  }
  const [sub, ...rest] = args;
  const plain = rest.filter((a) => !a.startsWith('-'));

  if (sub === 'push') {
    if (flag(rest, 'n', '--dry-run')) return null;
    const lease = flag(rest, '', '--force-with-lease');
    const refs = plain.slice(1);
    const force = flag(rest, 'f', '--force') || refs.some((r) => r.startsWith('+'));
    const targets = refs.length ? refs.map((r) => r.replace(/^\+/, '').split(':').pop().replace(/^refs\/heads\//, '')) : [];
    const here = () => branchName(dir || '.');
    const names = targets.length ? targets.map((t) => (t === 'HEAD' ? here() : t)) : [here()];
    const main = names.find((n) => n && MAIN.test(n));
    if (flag(rest, '', '--mirror')) return block('git push --mirror', 'It can delete every branch on the remote. Push one branch.');
    if (flag(rest, 'd', '--delete') || refs.some((r) => r.startsWith(':'))) {
      return main ? block(`deleting ${main} on the remote`, 'Leave the main branch alone.') : ask('deleting a branch on the remote', 'Check that nobody else needs it.');
    }
    if (force && main) return block(`a force-push to ${main}`, 'It erases teammates\' work. Push to a new branch and open a pull request.');
    if (force) return ask('a force-push', 'Use --force-with-lease, which stops if someone else has pushed.');
    if (lease && main) return ask(`a force-push to ${main}`, 'Push to a new branch and open a pull request.');
    return null;
  }
  if (sub === 'reset' && rest.includes('--hard')) return ask('git reset --hard', 'It throws away uncommitted work. Run git stash first.');
  if (sub === 'clean' && flag(rest, 'f', '--force') && !flag(rest, 'n', '--dry-run')) return ask('git clean', 'It deletes files git has never saved. Run git clean -n first to see which.');
  if (sub === 'checkout' && (rest.includes('.') || rest.includes('./') || rest.includes(':/'))) return ask('git checkout on everything', 'It throws away uncommitted work. Run git stash first.');
  if (sub === 'restore' && !(flag(rest, 'S', '--staged') && !flag(rest, 'W', '--worktree')) && plain.some((a) => ['.', './', ':/', '*'].includes(a))) {
    return ask('git restore on everything', 'It throws away uncommitted work. Run git stash first.');
  }
  if (sub === 'stash' && rest[0] === 'clear') return ask('git stash clear', 'It deletes every stash at once.');
  if (sub === 'branch' && flag(rest, 'D') && plain.some((b) => MAIN.test(b))) return block(`deleting the ${plain.find((b) => MAIN.test(b))} branch`, 'Leave the main branch alone.');
  if (sub === 'filter-branch' || sub === 'filter-repo') return ask(`git ${sub}`, 'It rewrites the whole history. Make a backup clone first.');
  if (sub === 'reflog' && rest[0] === 'expire') return ask('git reflog expire', 'The reflog is the last way to get lost commits back.');
  return null;
}

function sql(text) {
  if (/\bdrop\s+(database|schema)\b/i.test(text) || /\bdropDatabase\s*\(/.test(text)) return block('dropping a whole database', 'Take a backup and let the user run it.');
  if (/\bdrop\s+table\b/i.test(text)) return ask('DROP TABLE', 'Take a backup first.');
  if (/\btruncate\s+(table\s+)?["`\w]/i.test(text)) return ask('TRUNCATE', 'It empties the whole table. Take a backup first.');
  const all = text.split(';').find((q) => /\bdelete\s+from\b/i.test(q) && !/\bwhere\b/i.test(q));
  return all ? ask('DELETE with no WHERE', 'It empties the whole table. Add a WHERE.') : null;
}

function powershellDelete(args, ctx) {
  const switches = args.filter((a) => /^-[a-z]/i.test(a)).map((a) => a.toLowerCase());
  const recurse = switches.some((s) => s.length > 1 && '-recurse'.startsWith(s)) || switches.some((s) => /^-(rf|fr|r)$/.test(s));
  if (!recurse || switches.includes('-whatif')) return null;
  const targets = [];
  for (let i = 0; i < args.length; i++) {
    if (/^-(path|literalpath)$/i.test(args[i])) continue;
    if (/^-(filter|include|exclude|stream|erroraction|ea|warningaction)$/i.test(args[i])) { i++; continue; }
    if (!/^-[a-z]/i.test(args[i])) targets.push(args[i]);
  }
  return deletion(targets.length ? targets : ['$_'], ctx, 'a recursive delete');
}

// Judges one simple command. `siblings` are the commands in the same pipeline.
function judge(command, ctx, siblings, shell, depth) {
  for (const target of command.redirects) {
    if (/^\/dev\/(sd|hd|vd|xvd|nvme|mmcblk|r?disk)/.test(target)) return block('writing straight to a disk', 'That destroys everything on it.');
  }
  const words = unwrap(command.words);
  if (!words.length) return null;
  const cmd = name(words[0].text);
  const args = words.slice(1).map((w) => w.text);
  const before = siblings.slice(0, siblings.indexOf(command));

  // Commands that carry another command inside them.
  if (depth < 5) {
    let inner = null;
    let kind = 'bash';
    const at = (re) => args.findIndex((a) => re.test(a));
    if (SHELLS.has(cmd)) {
      const c = at(/^-[a-z]*c$/);
      if (c >= 0) inner = args[c + 1];
      else if (command.heredocs.length) inner = command.heredocs.map((h) => h.text).join('\n');
    } else if (POWERSHELLS.has(cmd)) {
      kind = 'powershell';
      const c = at(/^-c(o(m(m(a(n(d)?)?)?)?)?)?$/i);
      if (c >= 0) inner = args.slice(c + 1).join(' ');
    } else if (cmd === 'cmd') {
      const c = at(/^\/{1,2}[ck]$/i);
      if (c >= 0) inner = args.slice(c + 1).join(' ').replace(/\\/g, '/');
    } else if (cmd === 'eval') inner = args.join(' ');
    else if (cmd === 'ssh' && args.length > 1) {
      let i = 0;
      while (i < args.length && args[i].startsWith('-')) i += /^-[bcDeFiJLlmOopRSWw]$/.test(args[i]) ? 2 : 1;
      inner = args.slice(i + 1).join(' ');
      if (inner) return review(inner, { ...ctx, cwd: null, root: null, home: '/home/remote', windows: false }, 'bash', depth + 1);
    } else if (cmd === 'xargs') {
      let i = 0;
      while (i < args.length && args[i].startsWith('-')) i += /^-[IPnLsadE]$/.test(args[i]) ? 2 : 1;
      if (name(args[i] || '') === 'rm' && flag(args.slice(i + 1), 'rR', '--recursive')) return ask('rm -r on a piped list', 'Print the list first and check it.');
    }
    if (inner) {
      const hit = review(inner, ctx, kind, depth + 1);
      if (hit) return hit;
    }
  }

  // Piping the internet into a shell.
  const downloads = (c) => ['curl', 'wget', 'iwr', 'irm', 'invoke-webrequest', 'invoke-restmethod'].includes(name((unwrap(c.words)[0] || { text: '' }).text));
  if (SHELLS.has(cmd) || POWERSHELLS.has(cmd) || ['iex', 'invoke-expression', 'eval', 'source', '.'].includes(cmd)) {
    if (before.some(downloads) || words.some((w) => w.subs.some(downloads))) {
      return ask('running a script straight from the internet', 'Download it, read it, then run it.');
    }
  }

  if (cmd === 'rm') {
    if (shell === 'powershell') return powershellDelete(args, ctx);
    const stop = args.indexOf('--');
    const flags = stop < 0 ? args : args.slice(0, stop);
    const targets = [...flags.filter((a) => !a.startsWith('-')), ...(stop < 0 ? [] : args.slice(stop + 1))];
    if (flags.includes('--no-preserve-root')) return block('rm --no-preserve-root', 'There is no good reason to type that.');
    if (flag(flags, 'rR', '--recursive')) return deletion(targets, ctx, 'rm -r');
    const git0 = targets.find((t) => /(^|\/)\.git\/?\*?$/.test(t));
    return git0 ? block('rm on the .git folder', 'It holds the whole project history.') : null;
  }
  if (['remove-item', 'ri', 'del', 'erase', 'rd', 'rmdir'].includes(cmd)) {
    if (args.some((a) => /^\/{1,2}s$/i.test(a))) return deletion(args.filter((a) => !/^\/{1,2}[a-z]$/i.test(a)), ctx, `${cmd} /s`);
    return powershellDelete(args, ctx);
  }
  if (cmd === 'find') {
    const removes = args.includes('-delete') || args.some((a, i) => /^-(exec|execdir|ok)$/.test(a) && name(args[i + 1] || '') === 'rm');
    if (!removes || args.some((a) => /^-(i?name|i?path|i?regex|mtime|mmin|empty|newer|size)$/.test(a))) return null;
    const roots = [];
    for (const a of args) { if (/^[-(!]/.test(a)) break; roots.push(a); }
    return deletion(roots.length ? roots : ['.'], ctx, 'find -delete');
  }
  if (cmd === 'git') return git(args, ctx);

  if (/^mkfs(\.|$)/.test(cmd) || cmd === 'wipefs' || cmd === 'format-volume' || cmd === 'clear-disk') return block('formatting a disk', 'That destroys everything on it.');
  if (cmd === 'format' && args.some((a) => /^[a-z]:/i.test(a))) return block('formatting a disk', 'That destroys everything on it.');
  if (cmd === 'diskutil' && args.some((a) => /^(erase|zero|secureErase|partitionDisk)/i.test(a))) return block('erasing a disk', 'That destroys everything on it.');
  if (cmd === 'dd' && args.some((a) => /^of=\/dev\/(sd|hd|vd|xvd|nvme|mmcblk|r?disk)/.test(a))) return block('dd onto a disk', 'That destroys everything on it.');

  if (cmd === 'chmod' && flag(args, 'R', '--recursive') && args.some((a) => /^(0?777|a\+rwx|ugo\+rwx)$/.test(a))) {
    const kind = classify(args.filter((a) => !a.startsWith('-') && !/^(0?777|a\+rwx|ugo\+rwx)$/.test(a)).pop() || '.', ctx);
    return /drive|system|home/.test(kind) ? block(`chmod -R 777 on ${kind}`, 'It breaks the system and opens it to everyone.') : ask('chmod -R 777', 'It lets every user change every file. Set the one permission you need.');
  }
  if (cmd === 'chown' && flag(args, 'R', '--recursive')) {
    const kind = classify(args.filter((a) => !a.startsWith('-')).pop() || '.', ctx);
    if (/drive|system/.test(kind)) return block(`chown -R on ${kind}`, 'It breaks the system.');
  }

  const all = siblings.map((c) => [...c.words.map((w) => w.text), ...c.heredocs.map((h) => h.text)].join(' ')).join(' ');
  if (DATABASES.has(cmd) || (['docker', 'podman', 'kubectl', 'docker-compose'].includes(cmd) && args.some((a) => DATABASES.has(name(a))))) {
    const hit = sql(all);
    if (hit) return hit;
  }
  if (cmd === 'dropdb') return block('dropping a whole database', 'Take a backup and let the user run it.');
  if (cmd === 'redis-cli' && args.some((a) => /^flush(all|db)$/i.test(a))) return ask('emptying Redis', 'Check which server this is first.');

  const line = [cmd, ...args].join(' ').toLowerCase();
  if (/\bprisma\b.*\b(migrate reset|db push\b.*--force-reset)/.test(line) || /\b(rails|rake)\b.*\bdb:(drop|reset)\b/.test(line)
    || /\bartisan\b.*\b(migrate:fresh|migrate:reset|db:wipe)\b/.test(line) || /\bmanage\.py flush\b/.test(line)
    || /\bsupabase db reset\b/.test(line)) return ask('wiping the database', 'Check that this isn\'t the real one.');

  if (['terraform', 'tofu', 'pulumi'].includes(cmd) && (args.includes('destroy') || (args[0] === 'apply' && args.includes('-destroy')))) {
    return args.some((a) => /^--?(auto-approve|yes|y)$/.test(a)) ? block(`${cmd} destroy with no confirmation`, 'Let the user run it.') : ask(`${cmd} destroy`, 'Show the plan first.');
  }
  if (cmd === 'kubectl' && args.includes('delete') && !args.some((a) => a.startsWith('--dry-run')) && (args.includes('--all') || args.some((a) => /^(ns|namespaces?|pvc?|crds?)(\/|$)/.test(a)))) {
    return ask('a big kubectl delete', 'Check the cluster with kubectl config current-context first.');
  }
  if (['docker', 'podman'].includes(cmd) && ((args[0] === 'system' && args[1] === 'prune' && args.includes('--volumes')) || (args[0] === 'volume' && ['prune', 'rm'].includes(args[1])))) {
    return ask('deleting Docker volumes', 'Volumes often hold databases.');
  }
  if (['docker', 'podman', 'docker-compose'].includes(cmd) && args.includes('down') && flag(args, 'v', '--volumes')) return ask('deleting Docker volumes', 'Volumes often hold databases.');
  if (cmd === 'aws' && args.includes('s3') && ((args.includes('rb') && args.includes('--force')) || (args.includes('rm') && args.includes('--recursive')))) return ask('emptying an S3 bucket', 'Run it with --dryrun first.');
  if (cmd === 'gh' && args[0] === 'repo' && args[1] === 'delete') return block('deleting a GitHub repo', 'Let the user do it on github.com.');
  if (cmd === 'npm' && args[0] === 'unpublish') return ask('npm unpublish', 'It breaks everyone who depends on the package.');
  return null;
}

function review(source, ctx, shell, depth = 0) {
  if (/:\s*\(\s*\)\s*\{\s*:\s*\|\s*:\s*&\s*\}\s*;\s*:/.test(source)) return block('a fork bomb', 'Very funny.');
  const commands = parse(source, shell);
  const where = { 0: ctx.cwd };
  let worst = null;
  for (const c of commands) {
    if (!(c.scope in where)) {
      let up = c.scope;
      while (!(up in where)) up = up.slice(0, up.lastIndexOf('.'));
      where[c.scope] = where[up];
    }
    const local = { ...ctx, cwd: where[c.scope] };
    const words = unwrap(c.words);
    const cmd = words.length ? name(words[0].text) : '';
    if (['cd', 'pushd', 'set-location', 'sl', 'chdir'].includes(cmd)) {
      const to = words.slice(1).map((w) => w.text).find((a) => !/^(-[a-z]+|\/d|--)$/i.test(a));
      where[c.scope] = require('./paths').resolve(to || '~', local);
      continue;
    }
    const hit = judge(c, local, commands.filter((o) => o.pipe === c.pipe), shell, depth);
    if (hit && hit.level === 'block') return hit;
    worst = worst || hit;
  }
  return worst;
}

// Returns null when the command is fine, or { level, what, tip }.
function check(command, options = {}) {
  if (typeof command !== 'string' || !command.trim()) return null;
  if ((options.allow || []).some((a) => a === command.trim())) return null;
  return review(command, context(options), options.shell || 'bash');
}

module.exports = { check };
