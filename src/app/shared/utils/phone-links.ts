/**
 * Links for a phone number on a phone: tap to call, and a WhatsApp chat. Numbers are stored as typed ("98110 00001", "+91-98110…",
 * "098110…"); a ten-digit number is taken as Indian (+91), as the venue is. Null when there is no number to link (review, UI
 * improvement 7).
 */
export function telHref(phone: string | null | undefined): string | null {
  const raw = String(phone ?? '').trim();
  const digits = raw.replace(/\D/g, '');
  if (digits.length < 6) { return null; }
  return 'tel:' + (raw.startsWith('+') ? '+' : '') + digits;
}

export function waHref(phone: string | null | undefined): string | null {
  let digits = String(phone ?? '').replace(/\D/g, '');
  if (digits.length === 11 && digits.startsWith('0')) { digits = digits.slice(1); }
  if (digits.length === 10) { digits = '91' + digits; }
  if (digits.length < 11 || digits.length > 15) { return null; }
  return `https://wa.me/${digits}`;
}
