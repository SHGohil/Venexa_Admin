import { AbstractControl, Validators } from '@angular/forms';

// The API's own rules for a phone number and an e-mail address, so a wrong one is marked at its field instead of coming back in a pop-up
// (CUST-04, 31 Dec 2026). The API still has the last word. An empty box is left to Validators.required.

/** 7 to 15 digits, not counting a leading 91 or 0 of an Indian number; spaces, dashes and brackets do not matter (Service/PhoneNumber.cs). */
export function usablePhone(control: AbstractControl): { phone: true } | null {
  const text = String(control.value ?? '');
  if (!text.trim()) { return null; }
  let digits = text.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) { digits = digits.slice(2); }
  else if (digits.length === 11 && digits.startsWith('0')) { digits = digits.slice(1); }
  return digits.length >= 7 && digits.length <= 15 ? null : { phone: true };
}

/** The venue's own phone: as above without letters, and two numbers may stand there, with a comma, semicolon or slash between (BUS-01, 1 Jan 2027). */
export function usablePhones(control: AbstractControl): { phone: true } | null {
  const text = String(control.value ?? '');
  return !text.trim() || text.split(/[,;/]/).every(one => /^[\d\s+().-]+$/.test(one) && !usablePhone({ value: one } as AbstractControl)) ? null : { phone: true };
}

/** An Indian PIN code: 6 digits, not starting with 0; a space between them does not matter (the API takes it out). */
export function pinCode(control: AbstractControl): { pin: true } | null {
  const text = String(control.value ?? '').replace(/\s/g, '');
  return !text || /^[1-9]\d{5}$/.test(text) ? null : { pin: true };
}

/** An address that can be sent to: Validators.email takes "a@b", which has no dot after the @ (EmailSender.IsValidAddress). */
export function usableEmail(control: AbstractControl): { email: true } | null {
  const text = String(control.value ?? '').trim();
  return !text || (!Validators.email(control) && text.slice(text.lastIndexOf('@')).includes('.')) ? null : { email: true };
}
