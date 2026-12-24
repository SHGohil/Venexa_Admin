import { statusWord } from './booking-status';

// UI-40 (24 Dec 2026): the status list in the database says "Confirm"; the app says "Confirmed".
describe('statusWord', () => {
  it('says Confirmed, and leaves the other statuses as they are', () => {
    expect(['Confirm', 'Confirm ', 'Confirmed', 'Tentative', 'Open', 'Lost'].map(statusWord)).toEqual(['Confirmed', 'Confirmed', 'Confirmed', 'Tentative', 'Open', 'Lost']);
    expect(statusWord(null)).toBe('');
  });
});
