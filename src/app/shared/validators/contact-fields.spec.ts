import { FormControl } from '@angular/forms';
import { usableEmail, usablePhone } from './contact-fields';

describe('contact fields', () => {
  const phone = (value: string | null) => usablePhone(new FormControl(value)) === null;
  const email = (value: string | null) => usableEmail(new FormControl(value)) === null;

  it('takes a phone number however it is written', () => {
    for (const value of ['9811111111', '+91 98111-11111', '098111 11111', '(040) 2345678', '1234567', '123456789012345']) {
      expect(phone(value)).withContext(value).toBeTrue();
    }
  });

  it('refuses one with too few or too many digits, or none', () => {
    for (const value of ['55502', 'abc', '123456', '1234567890123456']) { expect(phone(value)).withContext(value).toBeFalse(); }
  });

  it('takes an e-mail address that can be sent to, and no other', () => {
    for (const value of ['asha@example.com', 'a.b+c@mail.example.co.in']) { expect(email(value)).withContext(value).toBeTrue(); }
    for (const value of ['a@b', 'first.last@office', 'nope', 'a b@example.com', '@example.com']) { expect(email(value)).withContext(value).toBeFalse(); }
  });

  it('leaves an empty box to the rule that says it is required', () => {
    for (const value of ['', '  ', null]) { expect([phone(value), usableEmail(new FormControl(value))]).withContext(`"${value}"`).toEqual([true, null]); }
  });
});
