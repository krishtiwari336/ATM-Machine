export type TokenKind =
  | 'plain'
  | 'keyword'
  | 'type'
  | 'directive'
  | 'comment'
  | 'string'
  | 'number'
  | 'identifier';

export interface CodeToken {
  kind: TokenKind;
  text: string;
}

const KEYWORDS = new Set([
  'using',
  'namespace',
  'while',
  'if',
  'else',
  'break',
  'return',
  'do',
  'switch',
  'case',
  'default',
]);

const TYPES = new Set(['void', 'int', 'double', 'std']);

const STD_NAMES = new Set(['cout', 'cin', 'endl', 'displayMenu', 'main']);

export function tokenizeCppLine(line: string): CodeToken[] {
  const tokens: CodeToken[] = [];
  const trimmed = line.trimStart();

  if (trimmed.startsWith('#')) {
    return [{ kind: 'directive', text: line }];
  }

  let i = 0;
  while (i < line.length) {
    if (line[i] === '/' && line[i + 1] === '/') {
      tokens.push({ kind: 'comment', text: line.slice(i) });
      break;
    }

    if (line[i] === '"') {
      let j = i + 1;
      while (j < line.length) {
        if (line[j] === '\\' && j + 1 < line.length) {
          j += 2;
          continue;
        }
        if (line[j] === '"') {
          j += 1;
          break;
        }
        j += 1;
      }
      tokens.push({ kind: 'string', text: line.slice(i, j) });
      i = j;
      continue;
    }

    if (/[0-9]/.test(line[i])) {
      let j = i + 1;
      while (j < line.length && /[0-9.]/.test(line[j])) j += 1;
      tokens.push({ kind: 'number', text: line.slice(i, j) });
      i = j;
      continue;
    }

    if (/[A-Za-z_]/.test(line[i])) {
      let j = i + 1;
      while (j < line.length && /[A-Za-z0-9_]/.test(line[j])) j += 1;
      const word = line.slice(i, j);
      if (KEYWORDS.has(word)) {
        tokens.push({ kind: 'keyword', text: word });
      } else if (TYPES.has(word)) {
        tokens.push({ kind: 'type', text: word });
      } else if (STD_NAMES.has(word)) {
        tokens.push({ kind: 'identifier', text: word });
      } else {
        tokens.push({ kind: 'plain', text: word });
      }
      i = j;
      continue;
    }

    let j = i + 1;
    while (
      j < line.length &&
      !(line[j] === '/' && line[j + 1] === '/') &&
      line[j] !== '"' &&
      !/[A-Za-z0-9_]/.test(line[j])
    ) {
      j += 1;
    }
    tokens.push({ kind: 'plain', text: line.slice(i, j) });
    i = j;
  }

  return tokens;
}

export function tokenClassName(kind: TokenKind): string {
  switch (kind) {
    case 'keyword':
      return 'text-[#0F766E] font-medium';
    case 'type':
      return 'text-[#1D4ED8] font-medium';
    case 'directive':
      return 'text-[#6D28D9]';
    case 'comment':
      return 'text-slate-500 italic';
    case 'string':
      return 'text-[#B45309]';
    case 'number':
      return 'text-[#0369A1]';
    case 'identifier':
      return 'text-[#0F172A] font-medium';
    default:
      return 'text-slate-700';
  }
}
