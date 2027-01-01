import { lineMistakes } from './line-mistakes';

// The same answers as Gst.Check in the API: what passes here must not come back as a pop-up, and what is allowed there is not stopped here.
describe('lineMistakes', () => {
  const line = (over: object) => ({ description: 'Hall', sacCode: null, unit: 'event', quantity: 1, unitPrice: 100, discountPercent: 0, gstRate: 18, ...over }) as any;

  for (const fine of [{}, { quantity: 0.125 }, { quantity: 1_000_000 }, { unitPrice: 0 }, { unitPrice: 20000.55 }, { unitPrice: 100_000_000 }, { discountPercent: 100 },
    { discountPercent: 12.5 }, { discountPercent: null }, { sacCode: '' }, { sacCode: '9972' }, { sacCode: ' 997212 ' }, { sacCode: '99721234' }]) {
    it(`finds nothing in ${JSON.stringify(fine)}`, () => expect(lineMistakes(line(fine))).toEqual({}));
  }

  for (const [wrong, says] of [
    [{ description: '  ' }, { description: 'Describe the line.' }],
    [{ quantity: null }, { quantity: 'Above 0.' }], [{ quantity: -1 }, { quantity: 'Above 0.' }],
    [{ quantity: 1_000_001 }, { quantity: 'At most 10,00,000.' }], [{ quantity: 1.2345 }, { quantity: 'At most 3 decimals.' }],
    [{ unitPrice: null }, { unitPrice: '0 or more.' }], [{ unitPrice: -5 }, { unitPrice: '0 or more.' }],
    [{ unitPrice: 100_000_001 }, { unitPrice: 'At most 10,00,00,000.' }], [{ unitPrice: 1.005 }, { unitPrice: 'At most 2 decimals.' }],
    [{ discountPercent: 101 }, { discountPercent: '0 to 100.' }], [{ discountPercent: 1.234 }, { discountPercent: 'At most 2 decimals.' }],
    [{ sacCode: 'abc!!' }, { sacCode: '4, 6 or 8 digits.' }], [{ sacCode: '99721' }, { sacCode: '4, 6 or 8 digits.' }], [{ sacCode: '997 212' }, { sacCode: '4, 6 or 8 digits.' }],
  ] as [object, object][]) {
    it(`says what is wrong in ${JSON.stringify(wrong)}`, () => expect(lineMistakes(line(wrong))).toEqual(says));
  }
});
