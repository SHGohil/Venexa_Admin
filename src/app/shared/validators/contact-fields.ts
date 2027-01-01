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

/** An address that can be sent to: Validators.email takes "a@b", which has no dot after the @ (EmailSender.IsValidAddress). */
export function usableEmail(control: AbstractControl): { email: true } | null {
  const text = String(control.value ?? '').trim();
  return !text || (!Validators.email(control) && text.slice(text.lastIndexOf('@')).includes('.')) ? null : { email: true };
}
