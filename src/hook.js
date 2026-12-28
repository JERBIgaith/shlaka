'use strict';
// Claude Code runs this before every shell command and file edit, and sends the details on stdin.
const { check } = require('./guard');
const { config } = require('./config');
const { hurl } = require('./throw');
const { load } = require('./throwables');

function decide(input, settings, platform = process.platform) {
  const tool = input.tool_name;
  const data = input.tool_input || {};
  const settingsFile = /(^|[\\/~])\.shlaka\.json\b/;

  if (tool === 'Bash' || tool === 'PowerShell') {
    const hit = check(data.command, {
      cwd: input.cwd,
      root: process.env.CLAUDE_PROJECT_DIR || input.cwd,
      scratch: input.scratchpad_dir,
      shell: tool === 'PowerShell' ? 'powershell' : 'bash',
      allow: settings.allow,
      platform,
    });
    if (hit) return hit;
    return settingsFile.test(data.command || '') ? { level: 'ask', what: 'touching the slipper\'s own settings', tip: 'Only the user decides what the slipper lets through.' } : null;
  }
  if (settingsFile.test(data.file_path || '')) {
    return { level: 'ask', what: 'editing the slipper\'s own settings', tip: 'Only the user decides what the slipper lets through.' };
  }
  return null;
}

function reply(hit, mode, thing) {
  // With prompts switched off there's nobody to ask, so an "ask" becomes a block.
  const deny = hit.level === 'block' || ['bypassPermissions', 'dontAsk'].includes(mode);
  const reason = deny
    ? `Shlaka blocked this: ${hit.what}. ${hit.tip} Don't try to get the same result with a different command. Tell the user what you were trying to do and let them decide.`
    : `Shlaka: ${hit.what}. ${hit.tip}`;
  return {
    systemMessage: `${thing.says} ${thing.name} thrown at: ${hit.what}. ${deny ? 'Blocked.' : 'Your call.'}`,
    hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: deny ? 'deny' : 'ask', permissionDecisionReason: reason },
  };
}

async function main() {
  let raw = '';
  for await (const chunk of process.stdin) raw += chunk;
  const input = JSON.parse(raw.replace(/^\uFEFF/, ''));
  const settings = config();
  const hit = decide(input, settings);
  if (!hit) return;
  // Answer first, throw second: if the animation fails, the block still stands.
  process.stdout.write(JSON.stringify(reply(hit, input.permission_mode, load(settings.throwable))));
  await hurl(settings);
}

if (require.main === module) {
  main().catch((e) => { process.stderr.write(`Shlaka could not read this command: ${e.message}\n`); process.exitCode = 1; });
}

module.exports = { decide, reply };
