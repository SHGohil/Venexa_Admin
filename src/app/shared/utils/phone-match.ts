/**
 * Whether a stored phone number has the digits someone typed in a search box. Numbers are stored as typed, mostly the ten digits alone,
 * and one pasted from WhatsApp comes with +91: the country code or a leading 0 need not match (the API's rule, Service/PhoneNumber.cs).
 * Less than three digits is not a number yet.
 */
export function phoneHas(stored: string | null | undefined, typed: string): boolean {
  const digits = typed.replace(/\D/g, '');
  if (digits.length < 3) { return false; }
  let local = digits;
  if (digits.startsWith('91') && (typed.trim().startsWith('+') || digits.length === 12)) { local = digits.slice(2); }
  else if (digits.startsWith('0') && digits.length === 11) { local = digits.slice(1); }
  const number = String(stored ?? '').replace(/\D/g, '');
  return number.includes(digits) || (local.length >= 3 && number.includes(local));
}
