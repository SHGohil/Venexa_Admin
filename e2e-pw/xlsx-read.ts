import { inflateRawSync } from 'zlib';

/**
 * Reads the sheets of an .xlsx file into rows, for checking the app's Excel exports (F9: the `xlsx` package, which the
 * tests used to read them with, has gone). Kept apart from the app's writer on purpose, so a test does not just agree with
 * the code under test. Handles what Excel and other writers produce for plain tables: stored or deflated zip entries,
 * shared or inline strings, numbers and booleans.
 *
 * `rows(book, name)` matches SheetJS `sheet_to_json`: the first row is the header, every later row is an object of the cells
 * it has (an empty cell is left out, a row with nothing in it is skipped), numbers stay numbers (a date is its serial number).
 */
export type Book = Map<string, (string | number | boolean | null)[][]>;

export function readXlsx(file: Buffer): Book {
  const files = unzip(file);
  const text = (name: string) => files.get(name)?.toString('utf8') ?? '';

  const shared = [...text('xl/sharedStrings.xml').matchAll(/<si>([\s\S]*?)<\/si>/g)].map(m => joinText(m[1]));
  const rels = new Map([...text('xl/_rels/workbook.xml.rels').matchAll(/<Relationship\b([^>]*)\/?>/g)]
    .map(m => [attr(m[1], 'Id'), attr(m[1], 'Target')] as [string, string]));

  const book: Book = new Map();
  for (const m of text('xl/workbook.xml').matchAll(/<sheet\b([^>]*)\/?>/g)) {
    const target = rels.get(attr(m[1], 'r:id')) ?? '';
    const path = target.startsWith('/') ? target.slice(1) : `xl/${target}`;
    book.set(unescape(attr(m[1], 'name')), cells(text(path), shared));
  }
  return book;
}

export function rows(book: Book, sheet: string): Record<string, string | number | boolean>[] {
  const grid = book.get(sheet);
  if (!grid) { throw new Error(`No sheet called ${sheet}`); }
  const [header = [], ...body] = grid;
  return body
    .map(line => {
      const row: Record<string, string | number | boolean> = {};
      line.forEach((v, c) => { if (v !== null && header[c] !== null && header[c] !== undefined) { row[String(header[c])] = v; } });
      return row;
    })
    .filter(row => Object.keys(row).length > 0);
}

function cells(xml: string, shared: string[]): (string | number | boolean | null)[][] {
  const grid: (string | number | boolean | null)[][] = [];
  for (const row of xml.matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
    const r = Number(attr(row[1], 'r')) - 1;
    const line: (string | number | boolean | null)[] = [];
    for (const c of (row[2] ?? '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const col = columnIndex(attr(c[1], 'r'));
      const type = attr(c[1], 't');
      const inner = c[2] ?? '';
      const v = /<v\b[^>]*>([\s\S]*?)<\/v>/.exec(inner)?.[1];
      let value: string | number | boolean | null = null;
      if (type === 'inlineStr') { value = joinText(inner); }
      else if (type === 's') { value = shared[Number(v)] ?? null; }
      else if (type === 'str') { value = v === undefined ? null : unescape(v); }
      else if (type === 'b') { value = v === '1'; }
      else if (v !== undefined) { value = Number(v); }
      while (line.length < col) { line.push(null); }
      line[col] = value;
    }
    while (grid.length < r) { grid.push([]); }
    grid[r] = line;
  }
  return grid;
}

function joinText(xml: string): string {
  return [...xml.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>|<t\b[^>]*\/>/g)].map(m => unescape(m[1] ?? '')).join('');
}

function attr(attrs: string, name: string): string {
  const m = new RegExp(`(?:^|\\s)${name.replace(':', '\\:')}="([^"]*)"`).exec(attrs);
  return m ? m[1] : '';
}

function unescape(s: string): string {
  return s.replace(/&(lt|gt|quot|apos|amp|#\d+|#x[0-9a-f]+);/gi, (_, e: string) =>
    e === 'lt' ? '<' : e === 'gt' ? '>' : e === 'quot' ? '"' : e === 'apos' ? "'" : e === 'amp' ? '&'
      : String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1))));
}

function columnIndex(ref: string): number {
  let n = 0;
  for (const ch of ref.replace(/\d+$/, '')) { n = n * 26 + (ch.toUpperCase().charCodeAt(0) - 64); }
  return n - 1;
}

/** Entries of a zip by name, from its central directory (sizes there are right even when a writer streams the entries). */
function unzip(buf: Buffer): Map<string, Buffer> {
  let end = buf.length - 22;
  while (end >= 0 && buf.readUInt32LE(end) !== 0x06054b50) { end--; }
  if (end < 0) { throw new Error('Not a zip file'); }
  const count = buf.readUInt16LE(end + 10);
  let at = buf.readUInt32LE(end + 16);
  const files = new Map<string, Buffer>();
  for (let i = 0; i < count; i++) {
    const method = buf.readUInt16LE(at + 10);
    const size = buf.readUInt32LE(at + 20);
    const nameLength = buf.readUInt16LE(at + 28);
    const extra = buf.readUInt16LE(at + 30);
    const comment = buf.readUInt16LE(at + 32);
    const local = buf.readUInt32LE(at + 42);
    const name = buf.toString('utf8', at + 46, at + 46 + nameLength);
    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const data = buf.subarray(start, start + size);
    files.set(name, method === 8 ? inflateRawSync(data) : Buffer.from(data));
    at += 46 + nameLength + extra + comment;
  }
  return files;
}
