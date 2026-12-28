'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');

const FILE = path.join(os.homedir(), '.shlaka.json');
const DEFAULTS = { throwable: 'slipper', sound: true, animation: true, allow: [] };

// Settings live only in the home folder. A project can't switch the slipper off by shipping its
// own file. A broken file falls back to the defaults, never to "allow everything".
function config(file = FILE) {
  try {
    const own = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
    return {
      throwable: typeof own.throwable === 'string' ? own.throwable : DEFAULTS.throwable,
      sound: own.sound !== false,
      animation: own.animation !== false,
      allow: Array.isArray(own.allow) ? own.allow.filter((a) => typeof a === 'string').map((a) => a.trim()) : [],
    };
  } catch { return { ...DEFAULTS }; }
}

module.exports = { config, FILE };
