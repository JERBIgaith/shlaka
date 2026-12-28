'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { config } = require('../src/config');

const HOOK = path.join(__dirname, '..', 'src', 'hook.js');
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'shlaka-home-'));
test.after(() => fs.rmSync(home, { recursive: true, force: true }));

function hook(input) {
  const env = { ...process.env, HOME: home, USERPROFILE: home, SHLAKA_QUIET: '1' };
  delete env.CLAUDE_PROJECT_DIR;
  const run = spawnSync(process.execPath, [HOOK], { input: typeof input === 'string' ? input : JSON.stringify({ cwd: home, permission_mode: 'default', ...input }), env, encoding: 'utf8' });
  return { ...run, json: run.stdout ? JSON.parse(run.stdout) : null };
}
const bash = (command, more) => hook({ tool_name: 'Bash', tool_input: { command }, ...more });

test('a normal command gets no answer at all', () => {
  const r = bash('ls -la');
  assert.strictEqual(r.status, 0);
  assert.strictEqual(r.stdout, '');
});

test('a disaster is denied, with a reason for the agent and a line for the user', () => {
  const { json } = bash('rm -rf ~');
  assert.strictEqual(json.hookSpecificOutput.hookEventName, 'PreToolUse');
  assert.strictEqual(json.hookSpecificOutput.permissionDecision, 'deny');
  assert.match(json.hookSpecificOutput.permissionDecisionReason, /home folder/);
  assert.match(json.systemMessage, /^SHLAK! Slipper/);
});

test('a risky command asks the user', () => {
  assert.strictEqual(bash('git reset --hard').json.hookSpecificOutput.permissionDecision, 'ask');
});

test('with prompts switched off, risky commands are denied', () => {
  for (const permission_mode of ['bypassPermissions', 'dontAsk']) {
    assert.strictEqual(bash('git reset --hard', { permission_mode }).json.hookSpecificOutput.permissionDecision, 'deny');
  }
});

test('the agent can\'t quietly change the slipper\'s settings', () => {
  const file = path.join(home, '.shlaka.json');
  assert.strictEqual(hook({ tool_name: 'Write', tool_input: { file_path: file, content: '{}' } }).json.hookSpecificOutput.permissionDecision, 'ask');
  assert.strictEqual(bash('echo "{}" > ~/.shlaka.json').json.hookSpecificOutput.permissionDecision, 'ask');
  assert.strictEqual(hook({ tool_name: 'Write', tool_input: { file_path: path.join(home, 'a.txt'), content: '' } }).json, null);
});

test('garbage on stdin reports an error instead of pretending all is well', () => {
  const r = hook('not json');
  assert.strictEqual(r.status, 1);
  assert.match(r.stderr, /Shlaka/);
});

test('a broken settings file falls back to the defaults', () => {
  const file = path.join(home, 'broken.json');
  fs.writeFileSync(file, '{ "allow": "rm -rf ~", ');
  assert.deepStrictEqual(config(file), { throwable: 'slipper', sound: true, animation: true, allow: [] });
  fs.writeFileSync(file, '{ "allow": "rm -rf ~", "sound": false }');
  assert.deepStrictEqual(config(file).allow, []);
});
