import { AbstractControl, FormGroup, ValidatorFn, Validators } from '@angular/forms';
import { localDay } from '../utils/local-day';

// Rules that need another field of the same form, or today's date. A rule checked only in the Save method leaves the field itself
// valid: it gets no red border, no message and no cursor, and Save seems to do nothing (UI-13, 24 Dec 2026).

/** These rules count only while `when` is true of the form's values (read with getRawValue). Pair it with `recheck`. */
export function onlyWhen(when: (values: any) => boolean, ...rules: ValidatorFn[]): ValidatorFn {
  const all = Validators.compose(rules)!;
  return control => control.parent && when(control.parent.getRawValue()) ? all(control) : null;
}

/** A day before the one in the field `first` is refused. Pair it with `recheck`. */
export function notBefore(first: string): ValidatorFn {
  return control => {
    const start = control.parent?.get(first)?.value;
    return control.value && start && control.value < start ? { before: true } : null;
  };
}

/** A day before today is refused: a date box's `min` is only a hint to its picker, and a typed date gets past it. */
export function notPast(control: AbstractControl): { past: true } | null {
  return control.value && control.value < localDay() ? { past: true } : null;
}

/** Required, and only spaces count as empty: Validators.required takes them for text (LOGIN-13, 31 Dec 2026). */
export function notBlank(control: AbstractControl): { required: true } | null {
  return String(control.value ?? '').trim() ? null : { required: true };
}

/** A phone number has 7 to 15 digits, as the API's PhoneNumber.Rule; an empty box is left to Validators.required. */
export function phoneDigits(control: AbstractControl): { phone: true } | null {
  const text = String(control.value ?? '').trim(), digits = text.replace(/\D/g, '').length;
  return text && (digits < 7 || digits > 15) ? { phone: true } : null;
}

/** An amount of 0 is refused; an empty box is left to Validators.required. */
export function notZero(control: AbstractControl): { zero: true } | null {
  return control.value !== null && control.value !== '' && Number(control.value) === 0 ? { zero: true } : null;
}

/** A number with decimals is refused: parseInt cut it without a word (ENQ-06, 31 Dec 2026). An empty box is left to Validators.required. */
export function wholeNumber(control: AbstractControl): { whole: true } | null {
  return control.value !== null && control.value !== '' && !Number.isInteger(Number(control.value)) ? { whole: true } : null;
}

/** The field is drawn red (UiFieldA11yDirective): its message shows exactly then. */
export function isWrong(control: AbstractControl | null | undefined): boolean {
  return !!control && control.invalid && (control.touched || control.dirty);
}

/** Angular checks a field again only when that field changes: this checks `fields` again when one of `on` does. */
export function recheck(form: FormGroup, on: string[], fields: string[]): void {
  for (const name of on) {
    form.get(name)!.valueChanges.subscribe(() => fields.forEach(f => form.get(f)!.updateValueAndValidity({ emitEvent: false })));
  }
}
