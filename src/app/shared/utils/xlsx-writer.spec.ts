import { buildXlsx, columnName, crc32, excelSerial, headerOf } from './xlsx-writer';

/** The entries of a zip whose entries are stored (not compressed), as the writer makes them: name → text. */
function unzipStored(bytes: Uint8Array): Map<string, string> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const decoder = new TextDecoder();
  const files = new Map<string, string>();
  let at = 0;
  while (view.getUint32(at, true) === 0x04034b50) {
    expect(view.getUint16(at + 8, true)).withContext('stored').toBe(0);
    const size = view.getUint32(at + 18, true);
    const nameLength = view.getUint16(at + 26, true);
    const name = decoder.decode(bytes.subarray(at + 30, at + 30 + nameLength));
    const data = bytes.subarray(at + 30 + nameLength, at + 30 + nameLength + size);
    expect(crc32(data)).withContext(`crc of ${name}`).toBe(view.getUint32(at + 14, true));
    files.set(name, decoder.decode(data));
    at += 30 + nameLength + size;
  }
  expect(view.getUint32(at, true)).withContext('central directory follows the entries').toBe(0x02014b50);
  return files;
}

// F9: the app's own .xlsx writer, which replaced the `xlsx` package for the two exports.
describe('xlsx writer', () => {
  it('computes the standard CRC-32', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
  });

  it('names columns as Excel does', () => {
    expect([0, 1, 25, 26, 27, 51, 52, 701, 702].map(columnName)).toEqual(['A', 'B', 'Z', 'AA', 'AB', 'AZ', 'BA', 'ZZ', 'AAA']);
  });

  it('takes the header from every row, in the order first seen', () => {
    expect(headerOf([{ Date: 1, Name: 'a' }, { Name: 'b', BumpIn: 2 }, {}])).toEqual(['Date', 'Name', 'BumpIn']);
  });

  it('gives a date its serial day number by the local calendar', () => {
    expect(excelSerial(new Date(2026, 11, 7))).toBe(46363);
    expect(excelSerial(new Date(2026, 11, 7, 18, 0))).toBe(46363.75);
    expect(excelSerial(new Date(1900, 2, 1))).toBe(61);
  });

  it('writes a workbook with the sheets in order, and numbers, dates, text and blanks as their own kinds of cell', () => {
    const files = unzipStored(buildXlsx([
      { name: 'Events', rows: [
        { Date: new Date(2026, 11, 7), Guest: 'A & B <Co>', Amount: 1180000.5, Paid: true, Note: null },
        { Date: new Date('not a date'), Guest: ' spaced ', Amount: 0, Note: 'second' },
      ] },
      { name: 'Money by month', rows: [{ Month: 'Dec 2026', 'Received (₹)': 250000 }] },
    ]));

    expect([...files.keys()]).toEqual([
      '[Content_Types].xml', '_rels/.rels', 'xl/workbook.xml', 'xl/_rels/workbook.xml.rels', 'xl/styles.xml',
      'xl/worksheets/sheet1.xml', 'xl/worksheets/sheet2.xml',
    ]);
    expect(files.get('xl/workbook.xml')).toContain('<sheet name="Events" sheetId="1" r:id="rId1"/><sheet name="Money by month" sheetId="2" r:id="rId2"/>');
    expect(files.get('[Content_Types].xml')).toContain('/xl/worksheets/sheet2.xml');

    const sheet1 = files.get('xl/worksheets/sheet1.xml')!;
    expect(sheet1).toContain('<dimension ref="A1:E3"/>');
    expect(sheet1).toContain('<c r="A1" t="inlineStr"><is><t>Date</t></is></c>');
    expect(sheet1).toContain('<c r="E1" t="inlineStr"><is><t>Note</t></is></c>');
    expect(sheet1).toContain('<c r="A2" s="1"><v>46363</v></c>');                          // a date cell
    expect(sheet1).toContain('<c r="B2" t="inlineStr"><is><t>A &amp; B &lt;Co&gt;</t></is></c>');
    expect(sheet1).toContain('<c r="C2"><v>1180000.5</v></c>');                             // a number stays a number
    expect(sheet1).toContain('<c r="D2" t="b"><v>1</v></c>');
    expect(sheet1).toContain('<row r="3"><c r="B3" t="inlineStr"><is><t xml:space="preserve"> spaced </t></is></c><c r="C3"><v>0</v></c><c r="E3"');
    expect(sheet1).not.toContain('r="E2"');                                                 // null: no cell
    expect(sheet1).not.toContain('r="A3"');                                                 // an invalid date: no cell

    expect(files.get('xl/worksheets/sheet2.xml')).toContain('<t>Received (₹)</t>');
  });

  it('refuses sheet names Excel would refuse', () => {
    expect(() => buildXlsx([])).toThrow();
    expect(() => buildXlsx([{ name: 'a/b', rows: [] }])).toThrow();
    expect(() => buildXlsx([{ name: 'x'.repeat(32), rows: [] }])).toThrow();
    expect(() => buildXlsx([{ name: 'Team', rows: [] }, { name: 'team', rows: [] }])).toThrow();
  });
});
