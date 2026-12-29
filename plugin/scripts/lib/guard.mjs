import { homedir } from 'node:os';
import { basename, isAbsolute, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isEnglish } from './documents.mjs';
import { IGNORES_CASE, expandBraces, globToRegExp, tidyGlob } from './glob.mjs';
import { parseCommands } from './shell.mjs';

export const CLI_PATH = fileURLToPath(new URL('../viva.mjs', import.meta.url));
const HOOKS_PATH = fileURLToPath(new URL('../hooks', import.meta.url));

const LEARNER_DOCS = ['docs/adr/**', 'docs/experiments/**', 'docs/reports/**', 'docs/notes/**', 'docs/archive/**'];
const STATE = ['learning/progress.json', 'learning/progress.json.bak', 'learning/gaps.json', 'learning/README.md'];
const PLAN = ['learning/config.json', 'learning/stages.json', 'learning/stages/**'];
const SECRET = /(^|\/)(\.env(\.(?!example$)[^/]+)?|secrets\.json|id_rsa[^/]*|[^/]+\.pem)$|microsoft\/usersecrets/i;

const REASONS = {
  learner: 'The learner writes this, not Claude. Ask a leading question or review the finished text.',
  state: 'Only the Viva command line changes progress, the progress page, gaps and approvals.',
  data: 'The Viva command line works only with the data folder of the plugin. Use the exact command from the skill.',
  plan: 'This changes the approved plan. Allow it only if you asked for it. New modules, checks or settings then need a new /viva:approve.',
  secret: 'Claude does not read or change secrets. The learner does it.',
  language: 'This project is English only. Rewrite the text in plain English.',
  archive: 'This moves the current plan, its documents and progress to the archive.',
  hooks: 'Viva hooks are started by Claude Code only.',
};
const deny = (reason) => ({ decision: 'deny', reason: `Viva: ${REASONS[reason]}` });
const ask = (reason) => ({ decision: 'ask', reason: `Viva: ${REASONS[reason]}` });

const slashes = (path) => path.replaceAll('\\', '/');
const fold = (path) => (IGNORES_CASE ? path.toLowerCase() : path);
const matches = (path, globs) => globs.some((g) => globToRegExp(g).test(path));

/** A plain folder protects everything inside it. */
const protectedGlobs = (config) => config.protectedPaths.map(tidyGlob).flatMap((g) => [g, `${g}/**`]);

/** Path inside a folder with forward slashes, or null when it is outside. */
function inside(folder, path) {
  const result = relative(fold(folder), fold(path));
  if (result.startsWith('..') || isAbsolute(result)) return null;
  return slashes(relative(folder, path));
}

function checkWrite(full, { root, config, approved, dataBase }) {
  if (inside(dataBase, full) !== null) return deny('state');
  const path = inside(root, full);
  if (path === null) return null;
  if (matches(path, STATE)) return deny('state');
  if (matches(path, [...LEARNER_DOCS, ...protectedGlobs(config)])) return deny('learner');
  if (approved && matches(path, PLAN)) return ask('plan');
  return null;
}

/** Removing or moving a folder also changes everything protected inside it. */
function checkRemove(full, context) {
  const verdict = checkWrite(full, context);
  if (verdict) return verdict;
  if (inside(full, context.dataBase) !== null) return deny('state');
  if (inside(full, context.root) !== null) return deny('learner');
  const path = inside(context.root, full);
  if (path === null) return null;
  const target = globToRegExp(path);
  const holds = (globs) => globs.flatMap(expandBraces).some((glob) => {
    const parts = glob.split('/');
    const wild = parts.findIndex((p) => /[*?]/.test(p));
    const fixed = wild < 0 ? parts : parts.slice(0, wild);
    return fixed.some((_, i) => target.test(fixed.slice(0, i + 1).join('/')));
  });
  if (holds([...LEARNER_DOCS, ...STATE, ...protectedGlobs(context.config)])) return deny('learner');
  return context.approved && holds(PLAN) ? ask('plan') : null;
}

const PREFIXES = new Set(['sudo', 'env', 'time', 'timeout', 'nohup', 'command', 'exec', 'nice', 'builtin', 'then', 'do', 'else', 'elif', 'if', 'while', 'until', '!']);
const REMOVERS = new Set(['rm', 'rmdir', 'del', 'erase', 'rd', 'ri', 'remove-item', 'unlink', 'shred', 'ren', 'rni', 'rename-item']);
const WRITERS = new Set(['tee', 'touch', 'truncate', 'install', 'set-content', 'sc', 'add-content', 'ac', 'clear-content', 'clc', 'out-file', 'new-item', 'ni', 'tee-object']);
const MOVERS = new Set(['mv', 'move', 'mi', 'move-item']);
const COPIERS = new Set(['cp', 'copy', 'cpi', 'copy-item', 'ln', 'rsync', 'scp']);
const changesFiles = (name) => [REMOVERS, WRITERS, MOVERS, COPIERS].some((s) => s.has(name));
const FOLDER_CHANGERS = new Set(['cd', 'pushd', 'set-location', 'sl', 'chdir']);
const POWERSHELLS = new Set(['powershell', 'pwsh', 'iex', 'invoke-expression']);
const SHELLS = new Set([...POWERSHELLS, 'bash', 'sh', 'zsh', 'dash', 'cmd', 'eval']);
const INTERPRETERS = /^(python[\d.]*|py|node|deno|bun|ruby|perl|php)$/;
const INLINE_CODE = /^(-c|-e|-p|-pe|-r|--eval|--print|eval)$/;
const GIT_CHANGES = new Set(['checkout', 'restore', 'stash', 'clean', 'rm', 'mv', 'reset']);
const PRINTERS = new Set(['echo', 'printf', 'write-output', 'write-host']);
const DOTNET_WRITE = /::(WriteAll|AppendAll|OpenWrite|Create|Delete|Move|Copy|Replace)/i;
const DESTINATIONS = new Set(['-t', '--target-directory', '-destination', '-dest']);
// Folders outside the project whose exact place does not matter.
const ELSEWHERE = /^\$(\{?(HOME|TMPDIR|TMP|TEMP)\}?(?=\/|$)|env:(TEMP|TMP|USERPROFILE)|null$)/i;

const nameOf = (word) => slashes(word).split('/').pop().replace(/\.(exe|cmd)$/i, '').toLowerCase();
const plainArguments = (args) => args.filter((a) => !a.startsWith('-'));
const pieces = (text) => slashes(text).split(/[\s"'`;|&<>()=,{}[\]$]+/).filter(Boolean);
const isSecret = (word) => slashes(word).split(/[=,@:]/).some((part) => SECRET.test(part));

/** Collects NAME=value, $name = value and the values of loops. */
function readVariables(commands) {
  const variables = new Map();
  for (const { words } of commands) {
    for (const word of words) {
      const [, name, value] = word.match(/^(\w+)=([^]*)$/) ?? [];
      if (!name) break;
      variables.set(name, [value]);
    }
    if (words[1] === '=' && words[0].startsWith('$')) variables.set(words[0].slice(1), words.slice(2));
    if (words[0] === 'for' && words[2] === 'in') variables.set(words[1], words.slice(3));
    if (words[1] === 'in' && words[0].startsWith('$')) variables.set(words[0].slice(1), words.slice(2));
  }
  return variables;
}

function expandWord(word, variables) {
  const [whole, name] = word.match(/\$\{?(\w+)\}?/) ?? [];
  const values = name && variables.get(name);
  return values ? values.map((v) => word.replaceAll(whole, () => v)) : [word];
}

/** Finds the program behind assignments and words such as sudo. */
function splitName(words) {
  if (words[1] === '=' && words[0].startsWith('$')) return splitName(words.slice(2));
  let start = 0;
  while (start < words.length) {
    const word = words[start];
    if (!/^\w+=/.test(word) && !PREFIXES.has(nameOf(word)) && !(start && /^(-|\d+[smh]?$)/.test(word))) break;
    start += 1;
  }
  return { name: nameOf(words[start] ?? ''), args: words.slice(start + 1) };
}

/** Splits the arguments of git into the folder, the subcommand and the rest. */
function readGit(args) {
  const rest = [...args];
  let folder = null;
  while (rest[0]?.startsWith('-')) {
    const option = rest.shift();
    if (option === '-C') folder = rest[0] ?? null;
    if (option === '-C' || option === '-c') rest.shift();
  }
  return { folder, action: rest[0], rest: rest.slice(1) };
}

/** The files that one command writes and removes, as they stand in its text. */
function filesOf(name, args) {
  const plain = plainArguments(args);
  if (REMOVERS.has(name)) return { removed: plain };
  if (WRITERS.has(name)) return { written: plain };
  if (MOVERS.has(name) || COPIERS.has(name)) {
    const at = args.findIndex((a) => DESTINATIONS.has(a.toLowerCase()));
    const target = at < 0 ? plain.at(-1) : args[at + 1];
    const sources = plain.filter((a) => a !== target);
    const written = target ? [target, ...sources.map((s) => `${target}/${basename(slashes(s))}`)] : [];
    return { written, removed: MOVERS.has(name) ? sources : [] };
  }
  if (name === 'sed' && args.some((a) => /^(-[a-zA-Z]*i|--in-place)/.test(a))) return { written: plain };
  if (name === 'perl' && args.some((a) => /^-\w*i/.test(a))) return { written: plain };
  if (name === 'dd') return { written: args.filter((a) => a.startsWith('of=')).map((a) => a.slice(3)) };
  if (name === 'git') {
    const { action, rest } = readGit(args);
    return GIT_CHANGES.has(action) ? { removed: plainArguments(rest) } : {};
  }
  return {};
}

/** True when the files come from a pipe or a search, so the command does not name them. */
function hidesFiles(name, args) {
  if (['xargs', 'find', 'fd'].includes(name)) return args.some((a) => a === '-delete' || changesFiles(nameOf(a)));
  if (DOTNET_WRITE.test(name) || args.some((a) => DOTNET_WRITE.test(a))) return true;
  return (REMOVERS.has(name) || WRITERS.has(name) || MOVERS.has(name)) && !plainArguments(args).length;
}

/** Judges a call of the Viva command line. Undefined means that it is another script. */
function checkOwnCall(args, paths, dataBase) {
  const at = args.findIndex((a) => nameOf(a) === 'viva.mjs');
  if (at < 0) return undefined;
  const options = args.slice(at + 1);
  const isReal = (value) => value && paths(value).every((p) => fold(p) === fold(resolve(dataBase)));
  if (options.some((a, i) => a.startsWith('--data') && !(a === '--data' && isReal(options[i + 1])))) return deny('data');
  if (!paths(args[at]).some((p) => fold(p) === fold(resolve(CLI_PATH)))) return undefined;
  return options[0] === 'archive' ? ask('archive') : null;
}

function checkCommand(command, cwd, context, powershell) {
  if (/\buser-secrets\s+(list|set|remove|clear)\b/i.test(command)) return deny('secret');
  const commands = parseCommands(command, powershell);
  const variables = readVariables(commands);
  variables.set('PWD', [cwd]).set('CLAUDE_PROJECT_DIR', [context.root]);
  const folders = [cwd];
  let question = null;

  const native = (word) => {
    const path = slashes(word).replace(/^~(?=\/|$)/, () => homedir());
    return process.platform === 'win32' ? path.replace(/^\/([a-z])(?=\/|$)/i, '$1:/') : path;
  };
  const paths = (word) => folders.map((folder) => resolve(folder, native(word)));
  /** Returns a refusal at once and keeps a question for the end. */
  const settle = (verdict) => {
    if (verdict?.decision === 'deny') return verdict;
    question ??= verdict ?? null;
    return null;
  };
  const checkFiles = (words, judge) => {
    for (const path of words.flatMap(expandBraces).flatMap(paths)) {
      const refusal = settle(judge(path, context));
      if (refusal) return refusal;
    }
    return null;
  };
  /** Judges every word of a text that may be a path. The project folder itself says too little. */
  const checkText = (text, judge) => {
    const words = pieces(text);
    if (words.some((w) => SECRET.test(w))) return deny('secret');
    return checkFiles(words, (path) => (inside(path, context.root) === null ? judge(path, context) : null));
  };

  for (const { words: raw, targets, body } of commands) {
    const words = raw.flatMap((w) => expandWord(w, variables));
    const { name, args } = splitName(words);
    const git = name === 'git' ? readGit(args) : {};
    let refusal = null;
    if (FOLDER_CHANGERS.has(name)) folders.push(...plainArguments(args).slice(0, 1).flatMap(paths));
    if (git.folder) folders.push(...paths(git.folder));

    const isScript = INTERPRETERS.test(name);
    if (isScript) {
      if (args.some((a) => paths(a).some((p) => inside(HOOKS_PATH, p)))) return deny('hooks');
      const own = checkOwnCall(args, paths, context.dataBase);
      if (own !== undefined) {
        refusal = settle(own) ?? checkFiles(targets, checkWrite);
        if (refusal) return refusal;
        continue;
      }
    }

    if (SHELLS.has(name)) {
      const inner = body || args.filter((a) => !/^[-/]\w+$/.test(a)).join(' ');
      refusal = settle(checkCommand(inner, folders.at(-1), context, POWERSHELLS.has(name)));
      if (refusal) return refusal;
    }

    const isText = PRINTERS.has(name) || ['commit', 'check-ignore'].includes(git.action);
    if ((isText ? targets : [...words, ...targets]).some(isSecret)) return deny('secret');

    const code = isScript ? `${args.some((a) => INLINE_CODE.test(a)) ? args.join('\n') : ''}\n${body}` : '';
    if (code.trim()) {
      const plain = fold(slashes(code)).replace(/\/{2,}/g, '/');
      if (plain.includes(`${fold(slashes(HOOKS_PATH))}/`)) return deny('hooks');
      if (plain.includes(fold(slashes(context.dataBase)))) return deny('state');
      refusal = checkText(code, checkWrite);
      if (refusal) return refusal;
    }

    const files = filesOf(name, args);
    const visible = (list) => list.filter((w) => !ELSEWHERE.test(w));
    const written = visible([...(files.written ?? []), ...targets]);
    const removed = visible(files.removed ?? []);

    // When the text does not name the file, every path in the whole command counts.
    if (hidesFiles(name, args) || [...written, ...removed].some((w) => w.includes('$'))) refusal = checkText(command, checkRemove);
    refusal ??= checkFiles(written, checkWrite) ?? checkFiles(removed, checkRemove);
    if (refusal) return refusal;
  }
  return question;
}

/** Decides about one tool call. Null means that Viva has no opinion. */
export function decide(input, context) {
  const tool = input.tool_input ?? {};
  const cwd = input.cwd || context.root;
  if (input.tool_name === 'Bash' || input.tool_name === 'PowerShell') {
    return tool.command ? checkCommand(tool.command, cwd, context, input.tool_name === 'PowerShell') : null;
  }
  if (input.tool_name === 'Grep') return [tool.path, tool.glob].some((p) => p && SECRET.test(slashes(p))) ? deny('secret') : null;
  const target = tool.file_path || tool.notebook_path;
  if (!target) return null;
  if (SECRET.test(slashes(target))) return deny('secret');
  if (input.tool_name === 'Read') return null;

  const full = resolve(cwd, target);
  const path = inside(context.root, full);
  // The folder "learning" holds the learner's own answers, in any language.
  if (context.config.englishOnly && path !== null && !path.startsWith('learning/')) {
    const added = [path, tool.content, tool.new_string, tool.new_source, ...(tool.edits ?? []).map((e) => e.new_string)];
    if (!isEnglish(added.filter(Boolean).join('\n'))) return deny('language');
  }
  return checkWrite(full, context);
}
