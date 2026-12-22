import { confirmedBookingHelp, confirmedLockNote } from './confirmed-booking-help';

// GAP-03 (22 Dec 2026): the help under a confirmed booking named Move, cancelling and Approvals to everyone.
// GAP-01 (22 Dec 2026, owner's decision D1): a confirmed booking's details can be corrected; dates, halls and slots go through Move.
describe('confirmedBookingHelp', () => {
  const holding = (...keys: string[]) => ({ has: (key: string) => keys.includes(key) });

  it('offers editing, moving and cancelling to someone who may do all three', () => {
    expect(confirmedBookingHelp(holding('events.edit.direct', 'events.edit.request', 'events.cancel', 'payments.view'))).toBe(
      'Correct its details with Edit booking. Its dates, halls and slots change with Move to another date. To call it off, cancel it from its payments page.');
  });

  it('offers a seller whose edits wait for approval the two requests, and never Approvals', () => {
    const help = confirmedBookingHelp(holding('events.edit.request', 'events.view'));
    expect(help).toBe('Ask for a change to its details with Request a change, or for other dates, halls or slots with Request a move. Both go for approval.');
    expect(help).not.toContain('Approvals');
  });

  it('does not offer cancelling without the payments page to do it from', () => {
    expect(confirmedBookingHelp(holding('events.edit.direct', 'events.cancel'))).not.toContain('cancel');
  });

  it('says plainly when someone may only look', () => {
    expect(confirmedBookingHelp(holding('events.view'))).toBe('You can see this booking but not change it.');
  });
});

describe('confirmedLockNote', () => {
  const holding = (...keys: string[]) => ({ has: (key: string) => keys.includes(key) });

  it('names the locked fields, and the way to call the booking off only to someone who may', () => {
    expect(confirmedLockNote(holding('events.edit.request'))).toBe('This booking is confirmed, so its dates, halls, slots and status are locked here.');
    expect(confirmedLockNote(holding('events.edit.direct', 'events.cancel', 'payments.view'))).toContain('cancel it from its payments page');
  });
});
