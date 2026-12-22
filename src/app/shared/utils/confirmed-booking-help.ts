/** The part of `PermissionService` this needs, so it can be tested with a plain object. */
export interface GrantCheck { has(key: string): boolean; }

/**
 * What can be done with a confirmed booking, which is not edited directly, naming only what this person may do (GAP-03). The booking
 * page and the edit dialog told everyone to move it, cancel it or ask through Approvals; a seller whose edits wait for approval could
 * do none of those (Approvals is where requests are decided, not made).
 */
export function confirmedBookingHelp(perm: GrantCheck): string {
  const ways: string[] = [];
  if (perm.has('events.edit.direct')) ways.push('move it to another date');
  else if (perm.has('events.edit.request')) ways.push('ask for a move, which goes for approval');
  if (perm.has('events.cancel') && perm.has('payments.view')) ways.push('cancel it from its payments page');
  const lead = 'A confirmed booking is not edited directly.';
  return ways.length ? `${lead} You can ${ways.join(' or ')}.` : lead;
}
