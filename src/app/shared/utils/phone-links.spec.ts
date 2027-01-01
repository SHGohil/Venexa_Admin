import { telHref, waHref } from './phone-links';

describe('phone links', () => {
  it('calls the number as typed, keeping a leading plus', () => {
    expect(telHref('98110 00001')).toBe('tel:9811000001');
    expect(telHref('+91-98110-00001')).toBe('tel:+919811000001');
    expect(telHref('123')).toBeNull();
    expect(telHref(null)).toBeNull();
  });

  it('opens WhatsApp with the country code, taking a ten-digit number as Indian', () => {
    expect(waHref('98110 00001')).toBe('https://wa.me/919811000001');
    expect(waHref('09811000001')).toBe('https://wa.me/919811000001');
    expect(waHref('+44 20 7946 0958')).toBe('https://wa.me/442079460958');
    expect(waHref('12345')).toBeNull();
  });
});

describe('a venue with two numbers', () => {
  it('is called on the first', () => {
    expect(telHref('040-2345678 / +91 98111 11111')).toBe('tel:0402345678');
    expect(waHref('9811111111, 9822222222')).toBe('https://wa.me/919811111111');
  });
});
