import { phoneHas } from './phone-match';

describe('phoneHas', () => {
  it('finds a number by a part of it, from three digits', () => {
    expect(phoneHas('9811000021', '1100')).toBeTrue();
    expect(phoneHas('9811000021', '98110 00021')).toBeTrue();
    expect(phoneHas('9811000021', '21')).toBeFalse();
    expect(phoneHas('9811000021', '555')).toBeFalse();
    expect(phoneHas(null, '981')).toBeFalse();
  });

  // REP-06: all twelve digits were looked for in the ten that are stored.
  it('finds a number typed with the country code or a leading 0', () => {
    for (const typed of ['+91 9811000021', '+91-98110-00021', '919811000021', '09811000021', '+91 98110']) {
      expect(phoneHas('9811000021', typed)).withContext(typed).toBeTrue();
    }
    expect(phoneHas('9811000021', '+91 9811000022')).toBeFalse();
  });

  it('finds a number that was stored with a country code, spaces or dashes', () => {
    for (const stored of ['+91 98110 00021', '98110-00021', '09811000021']) {
      for (const typed of ['9811000021', '+919811000021', '09811000021']) { expect(phoneHas(stored, typed)).withContext(`${typed} in ${stored}`).toBeTrue(); }
    }
  });
});
