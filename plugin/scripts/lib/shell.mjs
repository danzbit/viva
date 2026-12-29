/**
 * Splits shell text into simple commands: { words, targets, body }.
 * `targets` are files written by a redirect, `body` is the text of a here-document.
 * Commands inside $( ), backticks, ( ) and { } become commands of their own.
 */
export function parseCommands(text, powershell = false) {
  const commands = [];
  const escape = powershell ? '`' : '\\';
  let i = 0;

  function readUntil(end) {
    const at = text.indexOf(end, i);
    const part = text.slice(i, at < 0 ? text.length : at);
    i = at < 0 ? text.length : at + end.length;
    return part;
  }

  function readDouble() {
    let word = '';
    while (i < text.length) {
      const c = text[i];
      if (c === '"' || (powershell && /[\u201c-\u201e]/.test(c))) { i += 1; break; }
      if (c === escape && (powershell || /["\\$`\n]/.test(text[i + 1] ?? ''))) { word += text[i + 1] ?? ''; i += 2; continue; }
      if (text.startsWith('$(', i)) { i += 2; readList(')'); word += '$()'; continue; }
      if (c === '`') { i += 1; readList('`'); word += '$()'; continue; }
      word += c;
      i += 1;
    }
    return word;
  }

  function readList(end) {
    let command;
    let word;
    let redirect;
    let documents = [];
    const reset = () => { command = { words: [], targets: [], body: '' }; word = null; redirect = false; };
    const endWord = () => {
      if (word !== null) (redirect ? command.targets : command.words).push(word);
      if (word !== null) redirect = false;
      word = null;
    };
    const endCommand = () => {
      endWord();
      if (command.words.length || command.targets.length) commands.push(command);
      reset();
    };
    const add = (part) => { word = (word ?? '') + part; };
    reset();

    while (i < text.length) {
      const c = text[i];
      if (end && c === end && !(end === '}' && word?.includes('{'))) { i += 1; break; }

      if (powershell && /^@['"]\r?\n/.test(text.slice(i, i + 4))) {
        const quote = text[i + 1];
        i += 2;
        add(readUntil(`\n${quote}@`));
      } else if (c === "'" || (powershell && /[\u2018-\u201b]/.test(c))) {
        i += 1;
        if (c === "'") add(readUntil("'"));
        else { const at = text.slice(i).search(/['\u2018-\u201b]/); add(text.slice(i, at < 0 ? text.length : i + at)); i = at < 0 ? text.length : i + at + 1; }
      } else if (c === '"' || (powershell && /[\u201c-\u201e]/.test(c))) {
        i += 1;
        add(readDouble());
      } else if (c === escape && (powershell || /[\s"'`$;&|<>()\\#]/.test(text[i + 1] ?? ''))) {
        if (!/[\r\n]/.test(text[i + 1] ?? '')) add(text[i + 1] ?? '');
        i += text.startsWith('\r\n', i + 1) ? 3 : 2;
      } else if (text.startsWith('$(', i)) {
        i += 2;
        readList(')');
        add('$()');
      } else if (c === '`') {
        i += 1;
        readList('`');
        add('$()');
      } else if (text.startsWith('${', i)) {
        i += 2;
        add(`\${${readUntil('}')}}`);
      } else if (text.startsWith('{}', i)) {
        i += 2;
        add('{}');
      } else if (c === '#' && word === null) {
        while (i < text.length && text[i] !== '\n') i += 1;
      } else if (c === '\n') {
        i += 1;
        for (const { name, owner, quoted } of documents) {
          const lines = [];
          while (i < text.length) {
            const line = readUntil('\n');
            if (line.replace(/\r$/, '').replace(/^\t+/, '') === name) break;
            lines.push(line);
          }
          const body = lines.join('\n');
          owner.body += `${body}\n`;
          // Without quotes around the name, $( ) still runs inside the text.
          if (!quoted) commands.push(...parseCommands(`"${body.replaceAll('"', '\\"')}"`).slice(0, -1));
        }
        documents = [];
        endCommand();
      } else if (/\s/.test(c) || (powershell && c === ',')) {
        i += 1;
        endWord();
      } else if (c === '&' && text[i + 1] === '>') {
        i += 1;
      } else if (/[;&|]/.test(c)) {
        i += 1;
        endCommand();
      } else if (c === '>') {
        if (/^(\d+|\*)$/.test(word ?? '')) word = null;
        endWord();
        i += 1;
        while (text[i] === '>' || text[i] === '|') i += 1;
        const copy = text.slice(i).match(/^&[\d-]+/);
        if (copy) i += copy[0].length;
        else { if (text[i] === '&') i += 1; redirect = true; }
      } else if (c === '<' && !powershell) {
        endWord();
        const doc = text.slice(i).match(/^<<-?\s*(['"\\]?)([\w.-]+)['"]?/);
        if (doc && text[i + 2] !== '<') {
          i += doc[0].length;
          documents.push({ name: doc[2], owner: command, quoted: Boolean(doc[1]) });
        } else {
          i += text.startsWith('<<<', i) ? 3 : 1;
        }
      } else if (c === '(') {
        i += 1;
        const paired = word;
        endWord();
        if (paired === null && command.words.length && powershell) add('$()');
        readList(')');
      } else if (c === '{' && (word === null || (powershell && word.endsWith('$()')))) {
        i += 1;
        endCommand();
        readList('}');
      } else if (c === ')') {
        i += 1;
        endCommand();
      } else {
        add(c);
        i += 1;
      }
    }
    endCommand();
  }

  while (i < text.length) readList(null);
  return commands;
}
