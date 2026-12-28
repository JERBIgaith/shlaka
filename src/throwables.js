'use strict';
const fs = require('fs');
const path = require('path');

const FOLDER = path.join(__dirname, '..', 'throwables');
const ID = /^[a-z0-9][a-z0-9-]{0,30}$/;

const list = () => fs.readdirSync(FOLDER, { withFileTypes: true })
  .filter((d) => d.isDirectory() && ID.test(d.name)).map((d) => d.name).sort();

function load(id) {
  const dir = path.join(FOLDER, ID.test(id || '') && fs.existsSync(path.join(FOLDER, id, 'throwable.json')) ? id : 'slipper');
  const info = JSON.parse(fs.readFileSync(path.join(dir, 'throwable.json'), 'utf8'));
  const own = (file) => (fs.existsSync(path.join(dir, file)) ? path.join(dir, file) : path.join(FOLDER, file));
  return { ...info, id: path.basename(dir), object: path.join(dir, 'object.png'), burst: own('burst.png'), sound: own('sound.wav') };
}

// Used by the tests, so a contributor hears about a mistake before a reviewer does.
function problems(id) {
  const out = [];
  const dir = path.join(FOLDER, id);
  let info;
  try { info = JSON.parse(fs.readFileSync(path.join(dir, 'throwable.json'), 'utf8')); } catch (e) { return [`throwable.json: ${e.message}`]; }
  if (typeof info.name !== 'string' || !info.name) out.push('throwable.json needs a "name"');
  if (typeof info.says !== 'string' || !info.says || info.says.length > 10) out.push('"says" must be 1 to 10 characters');
  for (const [key, min, max] of [['size', 0.2, 0.8], ['spins', 0, 6], ['lands', -360, 360]]) {
    if (key in info && !(typeof info[key] === 'number' && info[key] >= min && info[key] <= max)) out.push(`"${key}" must be a number from ${min} to ${max}`);
  }
  const picture = (file, needed) => {
    const p = path.join(dir, file);
    if (!fs.existsSync(p)) { if (needed) out.push(`${file} is missing`); return; }
    const b = fs.readFileSync(p);
    if (b.length < 33 || b.toString('latin1', 1, 4) !== 'PNG') { out.push(`${file} is not a PNG`); return; }
    const [w, h] = [b.readUInt32BE(16), b.readUInt32BE(20)];
    if (w !== h || w < 256 || w > 1024) out.push(`${file} must be square, 256 to 1024 pixels (it is ${w}x${h})`);
    if (b[25] !== 6 && b[25] !== 3) out.push(`${file} needs a transparent background`);
    if (b.length > 400 * 1024) out.push(`${file} must be under 400 KB`);
  };
  picture('object.png', true);
  picture('burst.png', false);
  const wav = path.join(dir, 'sound.wav');
  if (fs.existsSync(wav)) {
    const b = fs.readFileSync(wav);
    if (b.toString('latin1', 0, 4) !== 'RIFF') out.push('sound.wav is not a WAV file');
    if (b.length > 300 * 1024) out.push('sound.wav must be under 300 KB');
  }
  return out;
}

module.exports = { list, load, problems, FOLDER };
