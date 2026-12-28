'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { choreograph, IMPACT, FPS } = require('../src/choreo');
const { list, load, problems } = require('../src/throwables');
const { player } = require('../src/throw');

for (const id of list()) {
  test(`${id} is ready to throw`, () => assert.deepStrictEqual(problems(id), []));
  test(`${id} starts off the screen, hits the middle and leaves`, () => {
    for (const side of ['left', 'right']) {
      const { object, burst } = choreograph({ ...load(id), side });
      const hit = Math.round(IMPACT * FPS) + 1;
      assert.ok(object.frames[0][0] < 0 || object.frames[0][0] > 1);
      assert.ok(Math.abs(object.frames[hit][0] - 0.5) < 0.05);
      assert.ok(object.frames.at(-1)[1] > 1);
      assert.strictEqual(burst.frames[0][4], 0);
      assert.strictEqual(burst.frames.at(-1)[4], 0);
      assert.strictEqual(object.frames.length, burst.frames.length);
      assert.ok([...object.frames, ...burst.frames].flat().every(Number.isFinite));
    }
  });
}

test('an unknown or sneaky name falls back to the slipper', () => {
  for (const name of ['nope', '../src', '', undefined, 'slipper/../../src']) assert.strictEqual(load(name).id, 'slipper');
});

test('each system gets its own player, and nothing opens over SSH or in CI', () => {
  assert.strictEqual(player('/tmp/s', {}, 'win32')[0], 'powershell.exe');
  assert.strictEqual(player('/tmp/s', {}, 'darwin')[0], '/usr/bin/osascript');
  for (const env of [{ SSH_CONNECTION: 'x' }, { CI: 'true' }, { SHLAKA_QUIET: '1' }]) {
    for (const platform of ['win32', 'darwin', 'linux']) assert.strictEqual(player('/tmp/s', { DISPLAY: ':0', ...env }, platform), null);
  }
});

test('the sounds smack at the moment the slipper lands', () => {
  const root = path.join(__dirname, '..', 'throwables');
  const files = [path.join(root, 'sound.wav'), ...list().map((id) => path.join(root, id, 'sound.wav')).filter((f) => fs.existsSync(f))];
  for (const file of files) {
    const b = fs.readFileSync(file);
    const rate = b.readUInt32LE(24);
    let peak = 0;
    let at = 0;
    for (let i = 44; i + 1 < b.length; i += 2) { const v = Math.abs(b.readInt16LE(i)); if (v > peak) { peak = v; at = (i - 44) / 2 / rate; } }
    assert.ok(Math.abs(at - IMPACT) < 0.08, `${path.relative(root, file)} peaks at ${at.toFixed(2)}s, not ${IMPACT}s`);
  }
});
