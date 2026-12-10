// Number formatting for figures shown outside the `number` pipe (KPIs, chart axes and tooltips, sentences).
// The app's LOCALE_ID is en-IN, so the pipe and these helpers agree: Indian grouping (1,18,000) and ₹.

export type CountFormat = 'int' | 'inr' | 'inr-compact' | 'pct';

const INT = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
const PAISE = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** ₹ in Indian grouping; the compact form reads in lakh (L) and crore (Cr), as owners in India say it. */
export function formatValue(value: number, format: CountFormat): string {
  const v = Number.isFinite(value) ? value : 0;
  switch (format) {
    case 'inr': return (v < 0 ? '−₹' : '₹') + INT.format(Math.round(Math.abs(v)));
    case 'inr-compact': {
      const abs = Math.round(Math.abs(v));
      const sign = v < 0 ? '−' : '';
      // The unit is chosen on the figure as it will be printed: 99,99,999 rounds to 100.0 lakh, which is ₹1.00 Cr,
      // not "₹100.0 L" (review UI-11, 10 Dec 2026).
      const lakh = Math.round(abs / 1e4) / 10;
      if (lakh >= 100) {
        const crore = Math.round(abs / 1e5) / 100;
        return `${sign}₹${crore >= 100 ? Math.round(crore).toString() : crore.toFixed(2)} Cr`;
      }
      if (abs >= 1e5) { return `${sign}₹${lakh.toFixed(1)} L`; }
      return sign + '₹' + INT.format(abs);
    }
    case 'pct': return `${Math.round(v)}%`;
    default: return INT.format(Math.round(v));
  }
}

/**
 * An exact sum of money in a sentence or a toast: Indian grouping, and paise as two digits when there are any —
 * "₹45,000.50", "₹1,18,000" — never "₹45,000.5" or "₹118000.00" (review UI-11, 10 Dec 2026).
 */
export function rupees(value: number): string {
  const paise = Math.round((Number.isFinite(value) ? value : 0) * 100);
  const abs = Math.abs(paise) / 100;
  return (paise < 0 ? '−₹' : '₹') + (paise % 100 === 0 ? INT.format(abs) : PAISE.format(abs));
}

/** A sum of rupee amounts kept to whole paise, so 0.1 + 0.2 adds up to 0.3 and not 0.30000000000000004 (review UI-11). */
export function sumRupees(values: number[]): number {
  return values.reduce((sum, v) => sum + Math.round((Number(v) || 0) * 100), 0) / 100;
}

/** "1 enquiry", "3 enquiries": English plurals for counts in sentences. */
export function plural(n: number, one: string, many = one + 's'): string {
  return `${INT.format(n)} ${n === 1 ? one : many}`;
}
