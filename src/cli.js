#!/usr/bin/env node
'use strict';
const { check } = require('./guard');
const { config, FILE } = require('./config');
const { hurl } = require('./throw');
const { list, load, problems } = require('./throwables');

const HELP = `Shlaka: a flying slipper that stops your AI agent from doing something stupid.

  node src/cli.js throw [thing]      throw something now (nothing gets blocked)
  node src/cli.js check "<command>"  say what would happen, without running it
  node src/cli.js list               list everything that can be thrown
  node src/cli.js validate [thing]   check a throwable you're adding

Settings: ${FILE}`;

async function main([verb, ...rest]) {
  if (verb === 'throw') {
    const thing = rest[0];
    if (thing && thing !== 'random' && !list().includes(thing)) {
      console.log(`There is no "${thing}". Try: ${list().join(', ')}, random`);
      return 1;
    }
    const settings = { ...config(), animation: true };
    if (thing) settings.throwable = thing;
    const result = await hurl(settings);
    if (result !== 'thrown') { console.log(`Nothing was thrown (${result}).`); return 1; }
    console.log(settings.throwable === 'random' ? 'SMACK!' : load(settings.throwable).says);
    return 0;
  }
  if (verb === 'check' && rest.length) {
    const hit = check(rest.join(' '), { allow: config().allow });
    console.log(hit ? `${hit.level === 'block' ? 'BLOCKED' : 'ASKS YOU FIRST'}: ${hit.what}\n${hit.tip}` : 'Fine. No slipper.');
    return 0;
  }
  if (verb === 'list') { for (const id of list()) console.log(`${id.padEnd(14)} ${load(id).name}`); return 0; }
  if (verb === 'validate') {
    let bad = 0;
    for (const id of rest.length ? rest : list()) {
      const found = problems(id);
      bad += found.length;
      console.log(found.length ? `${id}\n${found.map((p) => `  - ${p}`).join('\n')}` : `${id}: ready to throw`);
    }
    return bad ? 1 : 0;
  }
  console.log(HELP);
  return verb && verb !== 'help' && verb !== '--help' ? 1 : 0;
}

main(process.argv.slice(2)).then((code) => { process.exitCode = code; });
