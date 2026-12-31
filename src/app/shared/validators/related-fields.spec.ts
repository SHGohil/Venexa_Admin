import { FormControl, FormGroup, Validators } from '@angular/forms';
import { localDay } from '../utils/local-day';
import { notBefore, notBlank, notPast, notZero, onlyWhen, recheck } from './related-fields';

describe('rules that need another field', () => {
  it('counts a rule only while the other field asks for it, and again when that one changes', () => {
    const form = new FormGroup({ to: new FormControl('all'), category: new FormControl('', onlyWhen(v => v.to === 'category', Validators.required)) });
    recheck(form, ['to'], ['category']);
    expect(form.valid).toBe(true);

    form.controls.to.setValue('category');
    expect(form.controls.category.errors).toEqual({ required: true });
    expect(form.valid).toBe(false);

    form.controls.to.setValue('all');
    expect(form.valid).toBe(true);
  });

  it('refuses a last day before the first, whichever of the two is changed', () => {
    const form = new FormGroup({ from: new FormControl(''), to: new FormControl('', notBefore('from')) });
    recheck(form, ['from'], ['to']);
    form.setValue({ from: '2027-01-10', to: '2027-01-10' });
    expect(form.valid).toBe(true);

    form.controls.from.setValue('2027-01-11');
    expect(form.controls.to.errors).toEqual({ before: true });
    form.controls.to.setValue('2027-01-12');
    expect(form.valid).toBe(true);
  });

  it('refuses a day in the past, not today or an empty box', () => {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    expect(notPast(new FormControl(localDay(yesterday)))).toEqual({ past: true });
    expect(notPast(new FormControl(localDay()))).toBeNull();
    expect(notPast(new FormControl(''))).toBeNull();
  });

  it('takes only spaces for an empty box', () => {
    for (const blank of [null, '', '   ', '\t']) expect(notBlank(new FormControl(blank))).toEqual({ required: true });
    for (const text of ['asha', ' asha ', 0]) expect(notBlank(new FormControl(text))).toBeNull();
  });

  it('refuses an amount of 0, not an empty box', () => {
    for (const zero of [0, '0', '0.00']) expect(notZero(new FormControl(zero))).toEqual({ zero: true });
    for (const other of [null, '', 5, '-10']) expect(notZero(new FormControl(other))).toBeNull();
  });
});
