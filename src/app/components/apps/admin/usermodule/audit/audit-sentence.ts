/**
 * An access-log entry as a plain sentence: "Asha changed the role of user 12" instead of "user.role.changed" beside "user:12"
 * (review, UI improvement 17). Actions not listed here still read sensibly from their own words.
 */

const PHRASES: Record<string, string> = {
  'user.created': 'added the user',
  'user.details.changed': 'changed the details of',
  'user.role.changed': 'changed the role of',
  'user.permissions.changed': 'changed the permissions of',
  'user.activated': 'let back in',
  'user.deactivated': 'switched off',
  'user.deleted': 'deleted',
  'user.locked': 'was locked out after wrong passwords:',
  'user.handover': 'handed over the work of',
  'user.password.reset': 'reset the password of',
  'user.password.reset.self': 'reset their own password',
  'user.password.reset.requested': 'asked for a password reset for',
  'user.password.reset.server': 'had a password reset sent for',
  'user.password.reset.limited': 'asked for too many password resets for',
  'role.created': 'created the role',
  'role.updated': 'renamed or changed the role',
  'role.deleted': 'deleted the role',
  'role.permissions.changed': 'changed what this role may do:',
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
  'data.imported': 'imported',
  'event.deleted': 'deleted',
  'event.cancelled': 'cancelled',
  'event.owner.changed': 'changed the owner of',
  'quote.accepted': 'recorded the acceptance of',
  'quote.revised': 'revised',
  'quote.repriced': 'repriced',
  'invoice.issued': 'issued',
  'invoice.cancelled': 'cancelled',
  'creditnote.issued': 'issued',
  'payment.reversed': 'reversed a payment on',
  'payment.refund': 'refunded a payment on',
  'payment.plan.changed': 'changed the payment plan of',
  'customer.updated': 'changed the details of',
  'customer.exported': 'downloaded the data of',
  'customer.anonymised': 'removed the details of',
  'agreement.signed': 'recorded the signing of',
  'agreement.sent': 'sent',
  'document.emailed': 'emailed',
};

const TARGET_WORDS: Record<string, string> = {
  user: 'user', role: 'role', event: 'booking', quote: 'quote', invoice: 'invoice', creditnote: 'credit note', customer: 'customer',
  vendor: 'vendor', pricerule: 'price rule', package: 'package', agreement: 'agreement', payment: 'payment', import: '', settings: '',
};

/** "event:12" -> "booking 12"; "import:customers" -> "customers"; "settings:modules" -> "" (the phrase says it). */
export function targetText(target: string | null | undefined): string {
  if (!target) { return ''; }
  const i = target.indexOf(':');
  if (i < 0) { return target; }
  const kind = target.slice(0, i), rest = target.slice(i + 1);
  if (kind === 'settings') { return ''; }
  const word = TARGET_WORDS[kind];
  if (word === undefined) { return target; }
  return word ? `${word} ${rest}` : rest;
}

export function auditSentence(row: { actorName: string | null; action: string; target: string | null }): string {
  const who = row.actorName?.trim() || 'TithiBook';
  const phrase = PHRASES[row.action] ?? row.action.split('.').join(' ');
  const what = targetText(row.target);
  return `${who} ${phrase}${what ? ' ' + what : ''}`.trim() + '.';
}
