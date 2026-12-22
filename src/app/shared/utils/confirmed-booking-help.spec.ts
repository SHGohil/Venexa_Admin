import { confirmedBookingHelp } from './confirmed-booking-help';

// GAP-03 (22 Dec 2026): the help under a confirmed booking named Move, cancelling and Approvals to everyone.
describe('confirmedBookingHelp', () => {
  const holding = (...keys: string[]) => ({ has: (key: string) => keys.includes(key) });

  it('offers a direct move and cancelling to someone who may do both', () => {
    expect(confirmedBookingHelp(holding('events.edit.direct', 'events.edit.request', 'events.cancel', 'payments.view')))
      .toBe('A confirmed booking is not edited directly. You can move it to another date or cancel it from its payments page.');
  });

  it('offers a seller whose edits wait for approval only the request, and never Approvals', () => {
    const help = confirmedBookingHelp(holding('events.edit.request', 'events.view'));
    expect(help).toBe('A confirmed booking is not edited directly. You can ask for a move, which goes for approval.');
    expect(help).not.toContain('Approvals');
  });

  it('does not offer cancelling without the payments page to do it from', () => {
    expect(confirmedBookingHelp(holding('events.edit.direct', 'events.cancel'))).not.toContain('cancel');
  });

  it('offers nothing to someone who may only look', () => {
    expect(confirmedBookingHelp(holding('events.view'))).toBe('A confirmed booking is not edited directly.');
  });
});
