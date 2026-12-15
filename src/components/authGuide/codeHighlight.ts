// Tô màu code kiểu VS Code (Light+ / Dark+) cho CodeBlock của trang hướng dẫn.
// Bộ tách token nhỏ, đủ cho SQL / Java / TS-JS mẫu trong trang — không cần thư viện (prism, shiki…).

export type CodeLang = 'sql' | 'java' | 'ts' | 'text'

export type TokenKind =
  | 'plain'
  | 'comment'
  | 'string'
  | 'number'
  | 'keyword'
  | 'control'
  | 'function'
  | 'type'
  | 'variable'
  | 'constant'
  | 'annotation'

export interface Token {
  text: string
  kind: TokenKind
}

/** Màu theo theme mặc định của VS Code */
export const CODE_COLORS: Record<'light' | 'dark', Record<TokenKind, string> & { bg: string }> = {
  light: {
    bg: '#FFFFFF',
    plain: '#1F1F1F',
    comment: '#008000',
    string: '#A31515',
    number: '#098658',
    keyword: '#0000FF',
    control: '#AF00DB',
    function: '#795E26',
    type: '#267F99',
    variable: '#001080',
    constant: '#0070C1',
    annotation: '#795E26',
  },
  dark: {
    bg: '#1E1E1E',
    plain: '#D4D4D4',
    comment: '#6A9955',
    string: '#CE9178',
    number: '#B5CEA8',
    keyword: '#569CD6',
    control: '#C586C0',
    function: '#DCDCAA',
    type: '#4EC9B0',
    variable: '#9CDCFE',
    constant: '#4FC1FF',
    annotation: '#DCDCAA',
  },
}

const words = (s: string) => new Set(s.split(/\s+/).filter(Boolean))

const SQL_KEYWORDS = words(`
  select insert update delete into values set from where and or not null is as on use grant to output inserted deleted
  order by desc asc top like exists in join left right inner outer full case when then else end begin commit rollback
  create table alter drop index primary key declare exec execute go distinct group having union all with nolock
  char varchar nvarchar int bigint bit datetime datetime2 date hour day minute second month year`)
const SQL_FUNCTIONS = words(`
  dateadd datediff sysutcdatetime sysdatetime getdate getutcdate cast convert count sum max min avg coalesce isnull
  hashbytes len upper lower ltrim rtrim trim newid row_number`)

const JAVA_KEYWORDS = words(`
  public private protected static final abstract class interface enum record extends implements new var void
  int long boolean double float char byte short this super null true false instanceof synchronized`)
const JAVA_CONTROL = words('return if else for while do switch case default break continue throw throws try catch finally import package yield')

const TS_KEYWORDS = words(`
  const let var function class extends new typeof instanceof void delete in of as async null undefined true false
  this interface type enum keyof readonly declare`)
const TS_CONTROL = words('return if else for while do switch case default break continue throw try catch finally import export from await yield')

interface LangSpec {
  regex: RegExp
  /** Thứ tự group trong regex */
  groups: ('comment' | 'string' | 'number' | 'annotation' | 'word' | 'other')[]
  classify: (word: string, source: string, end: number) => TokenKind
}

function nextNonSpace(source: string, from: number): string {
  for (let i = from; i < source.length; i++) {
    const ch = source[i]
    if (ch !== ' ' && ch !== '\t') return ch
  }
  return ''
}

function classifyCLike(keywords: Set<string>, control: Set<string>) {
  return (word: string, source: string, end: number): TokenKind => {
    if (control.has(word)) return 'control'
    if (keywords.has(word)) return 'keyword'
    if (nextNonSpace(source, end) === '(') return 'function'
    if (/^[A-Z][A-Z0-9_]+$/.test(word)) return 'constant'
    if (/^[A-Z]/.test(word)) return 'type'
    return 'variable'
  }
}

const SPECS: Record<Exclude<CodeLang, 'text'>, LangSpec> = {
  sql: {
    regex: /(--[^\n]*|\/\*[\s\S]*?\*\/)|('(?:[^']|'')*')|(\b\d+(?:\.\d+)?\b)|(@[A-Za-z_]\w*)|([A-Za-z_][\w]*)|(\s+|[^\s])/gy,
    groups: ['comment', 'string', 'number', 'annotation', 'word', 'other'],
    classify: (word) => {
      const w = word.toLowerCase()
      if (SQL_FUNCTIONS.has(w)) return 'function'
      if (SQL_KEYWORDS.has(w)) return 'keyword'
      return 'plain'
    },
  },
  java: {
    regex: /(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|("""[\s\S]*?"""|"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*')|(\b\d[\d_]*(?:\.\d+)?[lLfFdD]?\b)|(@[A-Za-z_]\w*)|([A-Za-z_$][\w$]*)|(\s+|[^\s])/gy,
    groups: ['comment', 'string', 'number', 'annotation', 'word', 'other'],
    classify: classifyCLike(JAVA_KEYWORDS, JAVA_CONTROL),
  },
  ts: {
    regex: /(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|(`(?:[^`\\]|\\[\s\S])*`|"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*')|(\b\d[\d_]*(?:\.\d+)?\b)|(@[A-Za-z_]\w*)|([A-Za-z_$][\w$]*)|(\s+|[^\s])/gy,
    groups: ['comment', 'string', 'number', 'annotation', 'word', 'other'],
    classify: classifyCLike(TS_KEYWORDS, TS_CONTROL),
  },
}

/** Đoán ngôn ngữ từ tiêu đề khối ("SQL · …", "Java · …", "FE · main.ts"…), không được thì từ nội dung. */
export function detectLang(title: string, code: string): CodeLang {
  if (/\bsql\b|\bdb\b/i.test(title)) return 'sql'
  if (/\bjava\b|\bbe\b/i.test(title)) return 'java'
  if (/\bfe\b|\.[jt]sx?\b|\b[jt]s\b|typescript|javascript/i.test(title)) return 'ts'
  const head = code.trimStart().slice(0, 200)
  if (/^(--|select|update|insert|delete|use|grant|with)\b/i.test(head)) return 'sql'
  if (/\b(public|private)\s+\w|@\w+Mapping|String\s+\w+\s*=/.test(head)) return 'java'
  if (/\b(const|let|import|export|function)\b|=>/.test(head)) return 'ts'
  return 'text'
}

export function tokenize(code: string, lang: CodeLang): Token[] {
  if (lang === 'text') return [{ text: code, kind: 'plain' }]
  const spec = SPECS[lang]
  const re = new RegExp(spec.regex.source, 'gy')
  const out: Token[] = []
  const push = (text: string, kind: TokenKind) => {
    const last = out[out.length - 1]
    if (last && last.kind === kind) last.text += text
    else out.push({ text, kind })
  }

  let m: RegExpExecArray | null
  while (re.lastIndex < code.length && (m = re.exec(code)) !== null) {
    const index = spec.groups.findIndex((_, i) => m![i + 1] !== undefined)
    const text = m[0]
    const group = spec.groups[index]
    let kind: TokenKind
    switch (group) {
      case 'comment': kind = 'comment'; break
      case 'string': kind = 'string'; break
      case 'number': kind = 'number'; break
      case 'annotation': kind = lang === 'sql' ? 'variable' : 'annotation'; break
      case 'word': kind = spec.classify(text, code, re.lastIndex); break
      default: kind = 'plain'
    }
    push(text, kind)
  }

  // an toàn: nếu regex dừng sớm vì lý do nào đó, phần còn lại để nguyên
  const consumed = out.reduce((n, t) => n + t.text.length, 0)
  if (consumed < code.length) push(code.slice(consumed), 'plain')
  return out
}
