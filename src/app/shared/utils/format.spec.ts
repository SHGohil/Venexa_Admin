import { formatValue, plural } from './format';

// G-12: figures as owners in India read them.
describe('formatValue', () => {
  it('groups rupees the Indian way', () => {
    expect(formatValue(118000, 'inr')).toBe('₹1,18,000');
    expect(formatValue(-2500.4, 'inr')).toBe('−₹2,500');
  });

  it('reads large sums in lakh and crore', () => {
    expect(formatValue(99999, 'inr-compact')).toBe('₹99,999');
    expect(formatValue(250000, 'inr-compact')).toBe('₹2.5 L');
    expect(formatValue(12500000, 'inr-compact')).toBe('₹1.25 Cr');
    expect(formatValue(-300000, 'inr-compact')).toBe('−₹3.0 L');
  });

  it('rounds counts and percentages, and treats a missing number as 0', () => {
    expect(formatValue(1234567, 'int')).toBe('12,34,567');
    expect(formatValue(42.6, 'pct')).toBe('43%');
    expect(formatValue(NaN, 'int')).toBe('0');
  });
});

describe('plural', () => {
  it('says one or many', () => {
    expect(plural(1, 'enquiry', 'enquiries')).toBe('1 enquiry');
    expect(plural(3, 'enquiry', 'enquiries')).toBe('3 enquiries');
    expect(plural(1200, 'booking')).toBe('1,200 bookings');
  });
});
