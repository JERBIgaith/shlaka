'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, execFileSync } = require('child_process');
const { choreograph } = require('./choreo');
const { load, list } = require('./throwables');

const OVERLAY = path.join(__dirname, '..', 'overlay');
const LIMIT = 7000; // the slipper never holds anyone up for longer than this

function wsl() {
  try { return process.platform === 'linux' && /microsoft/i.test(fs.readFileSync('/proc/version', 'utf8')); } catch { return false; }
}

// Which player to start, or null when there's no screen to throw at.
function player(spec, env = process.env, platform = process.platform) {
  if (env.SHLAKA_QUIET || env.SSH_CONNECTION || env.SSH_TTY || (env.CI && !env.SHLAKA_FORCE)) return null;
  const windows = (script, file) => [
    'powershell.exe', ['-NoProfile', '-NonInteractive', '-STA', '-ExecutionPolicy', 'Bypass', '-File', script, file],
  ];
  if (platform === 'win32') return windows(path.join(OVERLAY, 'windows.ps1'), spec);
  if (platform === 'darwin') return ['/usr/bin/osascript', ['-l', 'JavaScript', path.join(OVERLAY, 'macos.js'), spec]];
  if (wsl()) {
    const win = (p) => execFileSync('wslpath', ['-w', p], { encoding: 'utf8' }).trim();
    const data = JSON.parse(fs.readFileSync(spec, 'utf8'));
    data.object.png = win(data.object.png);
    data.burst.png = win(data.burst.png);
    if (data.sound) data.sound = win(data.sound);
    fs.writeFileSync(spec, JSON.stringify(data));
    return windows(win(path.join(OVERLAY, 'windows.ps1')), win(spec));
  }
  if (platform === 'linux' && (env.DISPLAY || env.WAYLAND_DISPLAY)) {
    // The system's own Python has GTK. One from conda or pyenv usually doesn't.
    const python = env.SHLAKA_PYTHON || (fs.existsSync('/usr/bin/python3') ? '/usr/bin/python3' : 'python3');
    return [python, [path.join(OVERLAY, 'linux.py'), spec]];
  }
  return null;
}

// Throws one thing and resolves when it has fallen off the screen. It never rejects: the block
// has already happened by now, and a missing animation must not change that.
function hurl(settings) {
  return new Promise((done) => {
    let spec;
    const finish = (result) => { if (spec) fs.rm(spec, { force: true }, () => done(result)); else done(result); };
    try {
      if (!settings.animation && !settings.sound) return finish('off');
      const everything = list();
      const id = settings.throwable === 'random' ? everything[Math.floor(Math.random() * everything.length)] : settings.throwable;
      const thing = load(id);
      const moves = choreograph({ ...thing, side: Math.random() < 0.5 ? 'left' : 'right' });
      moves.object.png = thing.object;
      moves.burst.png = thing.burst;
      moves.sound = settings.sound ? thing.sound : null;
      moves.show = settings.animation;
      spec = path.join(os.tmpdir(), `shlaka-${process.pid}-${Date.now()}.json`);
      fs.writeFileSync(spec, JSON.stringify(moves), { mode: 0o600 });

      const start = player(spec);
      if (!start) return finish('no screen');
      let errors = '';
      const child = spawn(start[0], start[1], { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true });
      const timer = setTimeout(() => child.kill(), LIMIT);
      child.stderr.on('data', (d) => { errors += d; });
      child.on('error', (e) => { clearTimeout(timer); finish(`failed: ${e.message}`); });
      child.on('close', (code) => { clearTimeout(timer); finish(code === 0 ? 'thrown' : `failed: ${errors.trim() || `exit ${code}`}`); });
    } catch (e) { finish(`failed: ${e.message}`); }
  });
}

module.exports = { hurl, player };
