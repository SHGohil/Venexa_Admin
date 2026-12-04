// Number formatting for figures shown outside the `number` pipe (KPIs, chart axes and tooltips, sentences).
// The app's LOCALE_ID is en-IN, so the pipe and these helpers agree: Indian grouping (1,18,000) and ₹.

export type CountFormat = 'int' | 'inr' | 'inr-compact' | 'pct';

const INT = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });

/** ₹ in Indian grouping; the compact form reads in lakh (L) and crore (Cr), as owners in India say it. */
export function formatValue(value: number, format: CountFormat): string {
  const v = Number.isFinite(value) ? value : 0;
  switch (format) {
    case 'inr': return (v < 0 ? '−₹' : '₹') + INT.format(Math.round(Math.abs(v)));
    case 'inr-compact': {
      const abs = Math.abs(v);
      const sign = v < 0 ? '−' : '';
      if (abs >= 1e7) { return `${sign}₹${(abs / 1e7).toFixed(abs >= 1e9 ? 0 : 2)} Cr`; }
      if (abs >= 1e5) { return `${sign}₹${(abs / 1e5).toFixed(abs >= 1e7 ? 0 : 1)} L`; }
      return sign + '₹' + INT.format(Math.round(abs));
    }
    case 'pct': return `${Math.round(v)}%`;
    default: return INT.format(Math.round(v));
  }
}

/** "1 enquiry", "3 enquiries": English plurals for counts in sentences. */
export function plural(n: number, one: string, many = one + 's'): string {
  return `${INT.format(n)} ${n === 1 ? one : many}`;
}
