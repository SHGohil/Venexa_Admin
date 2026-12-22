/** The part of `PermissionService` this needs, so it can be tested with a plain object. */
export interface GrantCheck { has(key: string): boolean; }

/** How this person changes a booking: straight away, by asking for approval, or not at all (the API's rule, by permission only). */
function editMode(perm: GrantCheck): 'direct' | 'request' | 'none' {
  if (perm.has('events.edit.direct')) return 'direct';
  return perm.has('events.edit.request') ? 'request' : 'none';
}

const mayCancel = (perm: GrantCheck) => perm.has('events.cancel') && perm.has('payments.view');

/**
 * Under a confirmed booking on its page: what this person may do with it, and nothing they may not (GAP-03 and GAP-01). Its details
 * can be corrected (owner's decision D1, 22 Dec 2026); its dates, halls and slots change only with Move, which takes the run of show,
 * tasks and payment plan along and shows what the new halls cost; it is called off with Cancel booking, which settles the money.
 */
export function confirmedBookingHelp(perm: GrantCheck): string {
  const lines: string[] = [];
  const mode = editMode(perm);
  if (mode === 'direct') lines.push('Correct its details with Edit booking. Its dates, halls and slots change with Move to another date.');
  if (mode === 'request') lines.push('Ask for a change to its details with Request a change, or for other dates, halls or slots with Request a move. Both go for approval.');
  if (mayCancel(perm)) lines.push('To call it off, cancel it from its payments page.');
  return lines.length ? lines.join(' ') : 'You can see this booking but not change it.';
}

/** In the edit dialog of a confirmed booking: which fields are locked there, and where those changes are made instead (GAP-01). */
export function confirmedLockNote(perm: GrantCheck): string {
  const note = 'This booking is confirmed, so its dates, halls, slots and status are locked here.';
  return mayCancel(perm) ? `${note} To call it off, cancel it from its payments page.` : note;
}
