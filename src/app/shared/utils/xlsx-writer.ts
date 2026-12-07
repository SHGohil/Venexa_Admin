// A small writer for the app's Excel exports (code review F9).
//
// The exports only ever wrote a workbook of plain tables, one object per row, which is all this does. The `xlsx` (SheetJS)
// package it replaces is abandoned on the npm registry and carries advisories that `npm audit` reports for every install;
// `exceljs` brings its own (archiver, uuid). An .xlsx file is a zip of a few XML files, so it is written here directly:
// stored (uncompressed) zip entries, inline strings, one date style. No dependency, nothing parsed.
//
// Same output as SheetJS `json_to_sheet` + `write` gave: the header row is every key in the order first seen, numbers stay
// number cells, dates are date cells (by the local calendar day and time, as SheetJS wrote them), text is text, and a
// missing value leaves the cell empty.

export type XlsxCell = string | number | boolean | Date | null | undefined;

export interface XlsxSheet {
  /** Shown on the tab: at most 31 characters, none of `[ ] : * ? / \`. */
  name: string;
  rows: Record<string, XlsxCell>[];
}

/** The file Excel opens. */
export function xlsxBlob(sheets: XlsxSheet[]): Blob {
  return new Blob([buildXlsx(sheets) as BlobPart], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

/** The bytes of the .xlsx file. */
export function buildXlsx(sheets: XlsxSheet[]): Uint8Array {
  if (!sheets.length) { throw new Error('A workbook needs at least one sheet.'); }
  const names = new Set<string>();
  for (const s of sheets) {
    if (!s.name || s.name.length > 31 || /[[\]:*?/\\]/.test(s.name) || names.has(s.name.toLowerCase())) {
      throw new Error(`Not a usable sheet name: "${s.name}"`);
    }
    names.add(s.name.toLowerCase());
  }

  const files: [string, string][] = [
    ['[Content_Types].xml', contentTypes(sheets.length)],
    ['_rels/.rels', XML + `<Relationships xmlns="${RELS_NS}"><Relationship Id="rId1" Type="${DOC_REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', workbook(sheets)],
    ['xl/_rels/workbook.xml.rels', workbookRels(sheets.length)],
    ['xl/styles.xml', STYLES],
    ...sheets.map((s, i) => [`xl/worksheets/sheet${i + 1}.xml`, worksheet(s.rows)] as [string, string]),
  ];
  const encoder = new TextEncoder();
  return zip(files.map(([name, text]) => ({ name, data: encoder.encode(text) })));
}

/** The header row: every key of every row, in the order first seen (as `json_to_sheet` did). */
export function headerOf(rows: Record<string, XlsxCell>[]): string[] {
  const keys: string[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    for (const key of Object.keys(row)) {
      if (!seen.has(key)) { seen.add(key); keys.push(key); }
    }
  }
  return keys;
}

/** Excel's serial day number of a date by its local calendar day and time (the 1900 system, as SheetJS wrote it). */
export function excelSerial(d: Date): number {
  const local = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds(), d.getMilliseconds());
  return (local - Date.UTC(1899, 11, 30)) / 864e5;
}

// ---- the XML parts ------------------------------------------------------------------------------------------------------

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const MAIN_NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const RELS_NS = 'http://schemas.openxmlformats.org/package/2006/relationships';
const DOC_REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const CT = 'application/vnd.openxmlformats-officedocument.spreadsheetml';

/** Style 0 is the default; style 1 is built-in number format 14, the short date (what SheetJS gave date cells). */
const STYLES = XML + `<styleSheet xmlns="${MAIN_NS}">`
  + '<fonts count="1"><font><sz val="11"/><name val="Calibri"/><family val="2"/></font></fonts>'
  + '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>'
  + '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>'
  + '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
  + '<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'
  + '<xf numFmtId="14" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs>'
  + '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>'
  + '</styleSheet>';

function contentTypes(sheetCount: number): string {
  let sheets = '';
  for (let i = 1; i <= sheetCount; i++) {
    sheets += `<Override PartName="/xl/worksheets/sheet${i}.xml" ContentType="${CT}.worksheet+xml"/>`;
  }
  return XML + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
    + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
    + '<Default Extension="xml" ContentType="application/xml"/>'
    + `<Override PartName="/xl/workbook.xml" ContentType="${CT}.sheet.main+xml"/>`
    + `<Override PartName="/xl/styles.xml" ContentType="${CT}.styles+xml"/>`
    + sheets + '</Types>';
}

function workbook(sheets: XlsxSheet[]): string {
  const list = sheets.map((s, i) => `<sheet name="${escapeXml(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('');
  return XML + `<workbook xmlns="${MAIN_NS}" xmlns:r="${DOC_REL}"><sheets>${list}</sheets></workbook>`;
}

function workbookRels(sheetCount: number): string {
  let rels = '';
  for (let i = 1; i <= sheetCount; i++) {
    rels += `<Relationship Id="rId${i}" Type="${DOC_REL}/worksheet" Target="worksheets/sheet${i}.xml"/>`;
  }
  rels += `<Relationship Id="rId${sheetCount + 1}" Type="${DOC_REL}/styles" Target="styles.xml"/>`;
  return XML + `<Relationships xmlns="${RELS_NS}">${rels}</Relationships>`;
}

function worksheet(rows: Record<string, XlsxCell>[]): string {
  const header = headerOf(rows);
  const lines: string[] = [];
  lines.push(rowXml(1, header));
  rows.forEach((row, i) => lines.push(rowXml(i + 2, header.map(k => row[k]))));
  const ref = header.length ? `A1:${columnName(header.length - 1)}${rows.length + 1}` : 'A1';
  return XML + `<worksheet xmlns="${MAIN_NS}"><dimension ref="${ref}"/><sheetData>${lines.join('')}</sheetData></worksheet>`;
}

function rowXml(r: number, values: XlsxCell[]): string {
  const cells = values.map((v, c) => cellXml(`${columnName(c)}${r}`, v)).join('');
  return `<row r="${r}">${cells}</row>`;
}

function cellXml(ref: string, v: XlsxCell): string {
  if (v === null || v === undefined) { return ''; }
  if (typeof v === 'number') {
    return Number.isFinite(v) ? `<c r="${ref}"><v>${v}</v></c>` : '';
  }
  if (typeof v === 'boolean') {
    return `<c r="${ref}" t="b"><v>${v ? 1 : 0}</v></c>`;
  }
  if (v instanceof Date) {
    return isNaN(v.getTime()) ? '' : `<c r="${ref}" s="1"><v>${excelSerial(v)}</v></c>`;
  }
  const text = String(v);
  const space = /^\s|\s$|\n/.test(text) ? ' xml:space="preserve"' : '';
  return `<c r="${ref}" t="inlineStr"><is><t${space}>${escapeXml(text)}</t></is></c>`;
}

/** 0 → A, 25 → Z, 26 → AA. */
export function columnName(index: number): string {
  let name = '';
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) {
    name = String.fromCharCode(65 + ((n - 1) % 26)) + name;
  }
  return name;
}

/** Escapes markup and drops the characters XML 1.0 cannot hold at all (control characters other than tab and line breaks). */
function escapeXml(text: string): string {
  let out = '';
  for (const ch of text) {
    const code = ch.codePointAt(0)!;
    if (code < 0x20 && code !== 0x09 && code !== 0x0a && code !== 0x0d) { continue; }
    if (code === 0xfffe || code === 0xffff) { continue; }
    out += ch === '&' ? '&amp;' : ch === '<' ? '&lt;' : ch === '>' ? '&gt;' : ch === '"' ? '&quot;' : ch;
  }
  return out;
}

// ---- the zip container (stored entries) ---------------------------------------------------------------------------------

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) { c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; }
    t[n] = c >>> 0;
  }
  return t;
})();

export function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) { c = CRC_TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8); }
  return (c ^ 0xffffffff) >>> 0;
}

function zip(entries: { name: string; data: Uint8Array }[]): Uint8Array {
  const now = new Date();
  const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  const encoder = new TextEncoder();
  const parts: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;

  for (const e of entries) {
    const name = encoder.encode(e.name);
    const crc = crc32(e.data);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);    // local file header
    local.setUint16(4, 20, true);             // version needed: 2.0
    local.setUint16(6, 0x0800, true);         // names are UTF-8
    local.setUint16(8, 0, true);              // stored
    local.setUint16(10, time, true);
    local.setUint16(12, date, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, e.data.length, true);
    local.setUint32(22, e.data.length, true);
    local.setUint16(26, name.length, true);
    local.setUint16(28, 0, true);
    parts.push(new Uint8Array(local.buffer), name, e.data);

    const dir = new DataView(new ArrayBuffer(46));
    dir.setUint32(0, 0x02014b50, true);      // central directory entry
    dir.setUint16(4, 20, true);
    dir.setUint16(6, 20, true);
    dir.setUint16(8, 0x0800, true);
    dir.setUint16(10, 0, true);
    dir.setUint16(12, time, true);
    dir.setUint16(14, date, true);
    dir.setUint32(16, crc, true);
    dir.setUint32(20, e.data.length, true);
    dir.setUint32(24, e.data.length, true);
    dir.setUint16(28, name.length, true);
    dir.setUint32(42, offset, true);         // where its local header starts
    central.push(new Uint8Array(dir.buffer), name);

    offset += 30 + name.length + e.data.length;
  }

  const centralSize = central.reduce((n, p) => n + p.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);        // end of central directory
  end.setUint16(8, entries.length, true);
  end.setUint16(10, entries.length, true);
  end.setUint32(12, centralSize, true);
  end.setUint32(16, offset, true);

  const all = [...parts, ...central, new Uint8Array(end.buffer)];
  const out = new Uint8Array(all.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of all) { out.set(p, at); at += p.length; }
  return out;
}
