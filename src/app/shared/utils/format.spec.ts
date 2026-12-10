import { formatValue, plural, rupees, sumRupees } from './format';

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

  // Review UI-11 (10 Dec 2026)
  it('moves up a unit when rounding reaches it', () => {
    expect(formatValue(9999999, 'inr-compact')).toBe('₹1.00 Cr');   // was "₹100.0 L"
    expect(formatValue(99999.6, 'inr-compact')).toBe('₹1.0 L');      // was "₹1,00,000"
    expect(formatValue(9999999999, 'inr-compact')).toBe('₹1000 Cr');
    expect(formatValue(999950000, 'inr-compact')).toBe('₹100 Cr');
  });

  it('rounds counts and percentages, and treats a missing number as 0', () => {
    expect(formatValue(1234567, 'int')).toBe('12,34,567');
    expect(formatValue(42.6, 'pct')).toBe('43%');
    expect(formatValue(NaN, 'int')).toBe('0');
  });
});

describe('rupees', () => {
  it('shows paise as two digits, only when there are any, in Indian grouping', () => {
    expect(rupees(45000.5)).toBe('₹45,000.50');
    expect(rupees(118000)).toBe('₹1,18,000');
    expect(rupees(118000.004)).toBe('₹1,18,000');
    expect(rupees(-1234.5)).toBe('−₹1,234.50');
  });
});

describe('sumRupees', () => {
  it('adds instalments without floating-point dust', () => {
    expect(sumRupees([0.1, 0.2])).toBe(0.3);
    expect(sumRupees([33333.33, 33333.33, 33333.34])).toBe(100000);
  });
});

describe('plural', () => {
  it('says one or many', () => {
    expect(plural(1, 'enquiry', 'enquiries')).toBe('1 enquiry');
    expect(plural(3, 'enquiry', 'enquiries')).toBe('3 enquiries');
    expect(plural(1200, 'booking')).toBe('1,200 bookings');
  });
});
