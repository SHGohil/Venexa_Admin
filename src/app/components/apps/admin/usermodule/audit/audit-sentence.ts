/**
 * An access-log entry as a plain sentence: "Asha changed the role of user 12." instead of "user.role.changed" beside "user:12"
 * (review, UI improvement 17). Every action the API writes has its sentence here (UI audit, UI-40); the spec lists them all.
 * `{}` is where the thing goes ("user 12"). A sentence without it says enough, or is about the person themselves.
 * An action not listed still reads sensibly from its own words.
 */
const PHRASES: Record<string, string> = {
  // people and their sign-in
  'user.created': 'added {}',
  'user.details.changed': 'changed their own details',
  'user.role.changed': 'changed the role of {}',
  'user.permissions.changed': 'changed the permissions of {}',
  'user.activated': 'let {} back in',
  'user.deactivated': 'switched off {}',
  'user.deleted': 'deleted {}',
  'user.locked': 'was locked out after too many wrong passwords',
  'user.unlocked': 'unlocked {}',
  'user.handover': 'handed over the work of {}',
  'user.password.changed': 'changed their own password',
  'user.password.reset': 'reset the password of {}',
  'user.password.reset.self': 'reset their own password',
  'user.password.reset.requested': 'asked for a password reset',
  'user.password.reset.limited': 'asked for too many password resets',
  'user.password.reset.server': 'reset the password of {} on the server',
  'user.2fa.enabled': 'switched on two-step sign-in for themselves',
  'user.2fa.disabled': 'switched off two-step sign-in for themselves',
  'user.2fa.recovery-renewed': 'made new recovery codes for themselves',
  'user.2fa.recovery-used': 'signed in with a recovery code',
  'user.2fa.reset': 'switched off two-step sign-in for {}',
  'users.passwords.hashed': 'secured the stored passwords',
  'security.refused.burst': 'was refused many times in a few minutes',
  'role.created': 'created {}',
  'role.updated': 'renamed or changed {}',
  'role.deleted': 'deleted {}',
  'role.permissions.changed': 'changed what {} may do',
  'permissions.seeded': 'set up the standard permissions',
  'database.created': 'set up the database',

  // settings, prices and rooms
  'settings.business.changed': 'changed the business profile',
  'settings.modules': 'changed which parts of TithiBook are on',
  'settings.privacy': 'changed the privacy notice',
  'settings.portal.changed': 'changed the customer page settings',
  'settings.public.changed': 'changed the website enquiry page',
  'settings.logo.changed': 'changed the logo',
  'settings.logo.removed': 'removed the logo',
  'settings.cancellation.changed': 'changed the cancellation policy',
  'settings.documents.changed': 'changed the document and email settings',
  'settings.accounting.changed': 'changed the accounting settings',
  'settings.einvoice.changed': 'changed e-invoicing',
  'settings.advancegst.changed': 'changed GST on advances',
  'settings.automations.changed': 'changed the automations',
  'settings.assist.changed': 'changed the assistant settings',
  'settings.calendarfeed.created': 'made a calendar feed',
  'settings.calendarfeed.off': 'switched off the calendar feed',
  'rooms.changed': 'changed the rooms of {}',
  'pricerule.created': 'added the {}',
  'pricerule.changed': 'changed {}',
  'pricerule.deleted': 'deleted {}',
  'package.created': 'added {}',
  'package.changed': 'changed {}',
  'package.deleted': 'deleted {}',
  'data.imported': 'imported {}',

  // bookings
  'event.deleted': 'deleted {}',
  'event.cancelled': 'cancelled {}',
  'event.owner.changed': 'changed the owner of {}',
  'event.date_changed': 'moved {} to another date',
  'event.move_requested': 'asked to move {} to another date',
  'event.phone.updated': 'changed the phone number on {}',
  'changerequest.superseded': 'closed the change request of {}',
  'booking.autoconfirmed': 'confirmed {} because the advance is paid',
  'booking.autoconfirm.blocked': 'could not confirm {} although the advance is paid',
  'booking.autoconfirm.failed': 'could not confirm {} although the advance is paid',
  'booking.anonymised': 'removed the personal details of {}',
  'customer.updated': 'changed the details of {}',
  'customer.exported': 'downloaded the data of {}',
  'customer.anonymised': 'removed the personal details of {}',
  'assist.suggested': 'asked the assistant about {}',
  'assist.decided': 'answered a suggestion of the assistant for {}',

  // quotes, agreements and papers
  'quote.sent': 'marked {} as sent',
  'quote.accepted': 'recorded that {} was accepted',
  'quote.rejected': 'recorded that {} was refused',
  'quote.changes_requested': 'recorded that changes were asked for on {}',
  'quote.declined': 'recorded that {} was declined',
  'quote.revised': 'revised {}',
  'quote.repriced': 'changed the prices of {}',
  'quote.superseded': 'withdrew {}',
  'agreement.created': 'wrote the agreement of {}',
  'agreement.edited': 'changed the agreement of {}',
  'agreement.sent': 'sent the agreement of {}',
  'agreement.signed': 'recorded the signed agreement of {}',
  'agreement.voided': 'withdrew the agreement of {}',
  'functionsheet.issued': 'issued the function sheet of {}',
  'document.emailed': 'emailed a document of {}',

  // money
  'invoice.issued': 'issued {}',
  'invoice.cancelled': 'cancelled {}',
  'invoice.einvoice.json': 'downloaded the e-invoice file of {}',
  'invoice.irn.recorded': 'recorded the e-invoice number (IRN) of {}',
  'creditnote.issued': 'issued a credit note for {}',   // the API names the invoice, not the note
  'creditnote.einvoice.json': 'downloaded the e-invoice file of {}',
  'creditnote.irn.recorded': 'recorded the e-invoice number (IRN) of {}',
  'finalcount.recorded': 'recorded the final guest count of {}',
  'payment.payment': 'recorded a payment on {}',
  'payment.deposit': 'recorded a security deposit on {}',
  'payment.refund': 'recorded a refund on {}',
  'payment.refund.above-due': 'gave back more than the refund due on {}',
  'payment.depositrefund': 'recorded the return of the security deposit on {}',
  'payment.reversed': 'reversed a payment on {}',
  'payment.plan.changed': 'changed the payment plan of {}',
  'payment.tds.certificate': 'changed the TDS certificate of a payment on {}',
  'payment.gateway-refund.requested': 'asked for an online refund on {}',
  'payment.gateway-refund.pending': 'started an online refund on {}',
  'payment.gateway-refund.processed': 'completed an online refund on {}',
  'payment.gateway-refund.failed': 'could not make an online refund on {}',
  'gateway.refund.after-reversal': 'found that a reversed refund on {} was paid out online',
  'gateway.refund.unmatched': 'found an online refund that is not recorded here',
  'accounting.exported': 'downloaded the accounts export',
  'accounting.gst.exported': 'downloaded a GST report',
  'accounting.tds.exported': 'downloaded the TDS report',
  'accounting.einvoice.exported': 'downloaded the e-invoice files',

  // the customer's page
  'portal.link.created': 'made a private link for {}',
  'portal.link.sent': 'sent the private link of {}',
  'portal.link.revoked': 'switched off a private link of {}',
  'portal.payment.received': 'received an online payment for {}',
  'portal.payment.mismatch': 'refused an online payment because its amount was wrong',
  'portal.confirmed': 'confirmed {} because the advance was paid online',
  'portal.confirm.blocked': 'could not confirm {} although the advance was paid online',
  'portal.confirm.failed': 'could not confirm {} although the advance was paid online',

  // the event day
  'operations.runofshow.saved': 'changed the run of show of {}',
  'operations.runofshow.done': 'ticked off a run of show line of {}',
  'operations.runofshow.undone': 'reopened a run of show line of {}',
  'operations.staff.saved': 'changed the roster of {}',
  'operations.layout.saved': 'changed the layout of {}',
  'operations.task.created': 'added a task to {}',
  'operations.task.edited': 'changed a task of {}',
  'operations.task.done': 'finished a task of {}',
  'operations.task.reopened': 'reopened a task of {}',
  'operations.task.deleted': 'deleted a task of {}',
  'operations.template.applied': 'added the standard checklist to {}',
  'operations.template.saved': 'changed the standard checklist',

  // messages
  'message.settings.changed': 'changed the message settings',
  'message.template.changed': 'changed the message "{}"',
  'message.test': 'sent a test of the message "{}"',
  'message.retried': 'sent message {} again',

  // vendors
  'vendor.created': 'added the {}',
  'vendor.changed': 'changed the details of {}',
  'vendor.bill.recorded': 'recorded a vendor bill on {}',
  'vendor.bill.cancelled': 'cancelled a vendor bill on {}',
  'vendor.paid': 'recorded a payment to a vendor on {}',
  'vendor.payment.reversed': 'reversed a payment to a vendor on {}',
  'vendor.advance.paid': 'recorded an advance to a vendor on {}',
  'vendor.advance.applied': 'used a vendor advance for a bill on {}',
  'vendor.advance.unapplied': 'took a vendor advance off a bill on {}',
};

/** What the customer does on their own page is written with nobody's name. */
const BY_THE_CUSTOMER: Record<string, string> = {
  'quote.accepted': 'accepted {}',
  'quote.declined': 'declined {}',
  'quote.changes_requested': 'asked for changes to {}',
  'agreement.signed': 'signed the agreement of {}',
};

const TARGET_WORDS: Record<string, string> = {
  user: 'user', role: 'role', event: 'booking', quote: 'quote', invoice: 'invoice', creditnote: 'credit note', customer: 'customer',
  vendor: 'vendor', pricerule: 'seasonal price', package: 'package', agreement: 'agreement', payment: 'payment', venue: 'venue',
  import: '', settings: '', message: '', template: '',
};

/** "event:12" -> "booking 12"; "import:customers" -> "customers"; "template:payment_reminder" -> "payment reminder"; "settings:modules" -> "". */
export function targetText(target: string | null | undefined): string {
  if (!target) { return ''; }
  const i = target.indexOf(':');
  if (i < 0) { return target; }
  const kind = target.slice(0, i), rest = target.slice(i + 1);
  if (kind === 'settings') { return ''; }
  const word = TARGET_WORDS[kind];
  if (word === undefined) { return target; }
  if (kind === 'message' || kind === 'template') { return rest.replace(/_/g, ' '); }
  return word ? `${word} ${rest}` : rest;
}

export function auditSentence(row: { actorUserId?: number | null; actorName: string | null; action: string; target: string | null }): string {
  const what = targetText(row.target);
  const name = row.actorName?.trim();
  const byCustomer = !name && !row.actorUserId ? BY_THE_CUSTOMER[row.action] : undefined;
  const who = byCustomer ? 'The customer' : name || (row.actorUserId ? `User ${row.actorUserId}` : 'TithiBook');
  const phrase = byCustomer ?? PHRASES[row.action] ?? `${row.action.split('.').join(' ')} {}`;
  return `${who} ${phrase.replace('{}', () => what)}`.trim() + '.';
}
