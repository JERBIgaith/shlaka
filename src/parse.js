'use strict';
// A small shell reader. It doesn't run anything: it splits a command line into the simple
// commands inside it, so the rules look at what would run and not at text that mentions it.
//   git commit -m "stop using rm -rf /"   -> one command: git
//   cd /tmp && rm -rf "$(pwd)"            -> cd, rm, pwd

const SPACE = /[ \t\r]/;

function parse(source, shell = 'bash') {
  const powershell = shell === 'powershell';
  const escape = powershell ? '`' : '\\';
  const commands = [];
  let pipeline = 0;
  let scopes = 0;

  // `scope` marks subshells, so a `cd` inside (...) doesn't leak out of it.
  function list(i, close, scope) {
    let words = [];
    let heredocs = [];
    let redirects = [];
    let pipe = ++pipeline;
    let sources = [];

    const finish = () => {
      if (words.length || redirects.length) {
        commands.push({ words, redirects, heredocs: heredocs.slice(), pipe, sources, scope });
      }
      words = [];
      redirects = [];
      sources = [];
    };

    let pending = [];
    const bodies = (at) => {
      // `at` is the index just after a newline: swallow any heredoc bodies that start here.
      for (const doc of pending) {
        const lines = [];
        while (at < source.length) {
          let end = source.indexOf('\n', at);
          if (end < 0) end = source.length;
          const line = source.slice(at, end).replace(/\r$/, '');
          at = Math.min(end + 1, source.length);
          if ((doc.dash ? line.replace(/^\t+/, '') : line).trimEnd() === doc.tag) break;
          lines.push(line);
          if (end === source.length) break;
        }
        doc.text = lines.join('\n');
      }
      pending = [];
      return at;
    };

    while (i < source.length) {
      const c = source[i];
      const next = source[i + 1];

      if (close && c === close) { finish(); return i + 1; }
      if (c === '\n') { finish(); heredocs = []; pipe = ++pipeline; i = bodies(i + 1); continue; }
      if (SPACE.test(c)) { i++; continue; }
      if (c === escape && next === '\n') { i += 2; continue; }
      if (c === '#') { while (i < source.length && source[i] !== '\n') i++; continue; }
      if (c === ';') { finish(); heredocs = []; pipe = ++pipeline; i++; continue; }

      if (c === '|') {
        const same = pipe;
        finish(); heredocs = [];
        if (next === '|') { pipe = ++pipeline; i += 2; } else { pipe = same; i += next === '&' ? 2 : 1; }
        continue;
      }
      if (c === '&') {
        if (next === '>') { i++; continue; }
        if (powershell && !words.length && next !== '&') { i++; continue; } // call operator
        finish(); heredocs = []; pipe = ++pipeline;
        i += next === '&' ? 2 : 1;
        continue;
      }

      if (powershell && c === '(' && words.length) { // iex (irm ...): the inner result is an argument
        const start = commands.length;
        const from = i;
        i = list(i + 1, ')', `${scope}.${++scopes}`);
        words.push({ text: `$${source.slice(from, i)}`, quoted: false, subs: commands.slice(start) });
        continue;
      }
      if (c === '(' || (c === '{' && (powershell || /\s/.test(next || '')))) {
        i = c === '(' ? list(i + 1, ')', `${scope}.${++scopes}`) : list(i + 1, '}', scope);
        continue;
      }
      if (c === ')' || c === '}') { i++; continue; }

      if (!powershell && c === '<' && next === '<' && source[i + 2] !== '<') {
        const dash = source[i + 2] === '-';
        i += dash ? 3 : 2;
        while (SPACE.test(source[i] || '')) i++;
        const [tag, after] = word(i, scope);
        const doc = { tag: tag.text, dash, text: '' };
        pending.push(doc);
        heredocs.push(doc);
        i = after;
        continue;
      }
      if ((c === '<' || c === '>') && next === '(') {
        const start = commands.length;
        i = list(i + 2, ')', `${scope}.${++scopes}`);
        words.push({ text: '<(...)', quoted: false, subs: commands.slice(start) });
        continue;
      }
      if (c === '<' || c === '>') {
        while (/[<>&|]/.test(source[i] || '')) i++;
        while (SPACE.test(source[i] || '')) i++;
        const [target, after] = word(i, scope);
        if (c === '>') redirects.push(target.text);
        else sources.push(target.text);
        i = Math.max(after, i);
        continue;
      }

      const [w, after] = word(i, scope);
      if (after === i) { i++; continue; }
      if (/^\d$/.test(w.text) && /[<>]/.test(source[after] || '')) { i = after; continue; }
      words.push(w);
      i = after;
    }
    finish();
    return i;
  }

  function word(i, scope) {
    let text = '';
    let quoted = false;
    const subs = [];
    const nested = (at) => {
      const start = commands.length;
      const end = list(at, ')', `${scope}.${++scopes}`);
      subs.push(...commands.slice(start));
      text += source.slice(at - 2, end);
      return end;
    };
    const nestedTicks = (at) => {
      let end = at;
      while (end < source.length && source[end] !== '`') end += source[end] === '\\' ? 2 : 1;
      const inside = `${scope}.${++scopes}`;
      const inner = parse(source.slice(at, end), shell).map((c) => ({ ...c, pipe: `t${scopes}.${c.pipe}`, scope: inside }));
      commands.push(...inner);
      subs.push(...inner);
      text += `$(${source.slice(at, end)})`;
      return end + 1;
    };

    while (i < source.length) {
      const c = source[i];
      if (/[\s;|&()<>]/.test(c)) break;
      if (powershell && (c === '{' || c === '}' || c === ',')) {
        if (c === ',') { i++; break; }
        break;
      }
      if (c === escape && i + 1 < source.length) { text += source[i + 1]; i += 2; continue; }
      if (c === "'") {
        quoted = true;
        let end = source.indexOf("'", i + 1);
        if (end < 0) end = source.length;
        text += source.slice(i + 1, end);
        i = end + 1;
        continue;
      }
      if (c === '"') {
        quoted = true;
        i++;
        while (i < source.length && source[i] !== '"') {
          if (source[i] === escape && /["\\$`\n]/.test(source[i + 1] || '')) { text += source[i + 1]; i += 2; continue; }
          if (source[i] === '$' && source[i + 1] === '(' && source[i + 2] !== '(') { i = nested(i + 2); continue; }
          if (!powershell && source[i] === '`') { i = nestedTicks(i + 1); continue; }
          text += source[i++];
        }
        i++;
        continue;
      }
      if (c === '$' && source[i + 1] === '(' && source[i + 2] !== '(') { i = nested(i + 2); continue; }
      if (c === '$' && source[i + 1] === '{') {
        const end = source.indexOf('}', i);
        if (end > 0) { text += source.slice(i, end + 1); i = end + 1; continue; }
      }
      if (!powershell && c === '`') { i = nestedTicks(i + 1); continue; }
      text += c;
      i++;
    }
    return [{ text, quoted, subs }, i];
  }

  list(0, null, '0');
  return commands;
}

module.exports = { parse };
