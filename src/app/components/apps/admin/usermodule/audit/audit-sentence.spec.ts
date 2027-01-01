import { auditSentence, targetText } from './audit-sentence';

const says = (action: string, target: string | null, actorName: string | null = 'Asha', actorUserId: number | null = actorName ? 3 : null): string =>
  auditSentence({ actorUserId, actorName, action, target });

// Review, UI improvement 17 (14 Dec 2026): the access log in plain sentences.
describe('auditSentence', () => {
  it('says who did what to which thing', () => {
    expect(says('user.role.changed', 'user:12')).toBe('Asha changed the role of user 12.');
    expect(says('event.deleted', 'event:40')).toBe('Asha deleted booking 40.');
    expect(says('data.imported', 'import:customers')).toBe('Asha imported customers.');
    expect(says('settings.modules', 'settings:modules')).toBe('Asha changed which parts of TithiBook are on.');
  });

  it('reads an unknown action from its words', () => {
    expect(says('something.new.happened', 'payment:7', null)).toBe('TithiBook something new happened payment 7.');
    expect(targetText('weird-target')).toBe('weird-target');
  });

  // UI audit, UI-40: the log said "payment payment booking 11", "added the user user 5", and "issued invoice 5" for a credit note
  it('says a payment, a new user and a credit note as a person would', () => {
    expect(says('payment.payment', 'event:11')).toBe('Asha recorded a payment on booking 11.');
    expect(says('user.created', 'user:5')).toBe('Asha added user 5.');
    expect(says('role.permissions.changed', 'role:3')).toBe('Asha changed what role 3 may do.');
    expect(says('creditnote.issued', 'invoice:5')).toBe('Asha issued a credit note for invoice 5.');
    expect(says('message.template.changed', 'template:payment_reminder')).toBe('Asha changed the message "payment reminder".');
    expect(says('pricerule.created', 'pricerule:Diwali $& week')).toBe('Asha added the seasonal price Diwali $& week.');
  });

  it('does not name people twice for what they did to their own account', () => {
    expect(says('user.password.changed', 'user:3')).toBe('Asha changed their own password.');
    expect(says('user.locked', 'user:3')).toBe('Asha was locked out after too many wrong passwords.');
  });

  it('says what the customer did, what TithiBook did by itself, and gives the number of a person who is gone', () => {
    expect(says('quote.accepted', 'quote:8', null)).toBe('The customer accepted quote 8.');
    expect(says('quote.accepted', 'quote:8')).toBe('Asha recorded that quote 8 was accepted.');
    expect(says('agreement.signed', 'event:11', null)).toBe('The customer signed the agreement of booking 11.');
    expect(says('portal.confirmed', 'event:11', null)).toBe('TithiBook confirmed booking 11 because the advance was paid online.');
    expect(says('quote.accepted', 'quote:8', null, 9)).toBe('User 9 recorded that quote 8 was accepted.');
  });

  // Every action the API writes, under the thing it names (AddAudit in Venexa_API, 28 Dec 2026). A new one there belongs here too.
  const ACTIONS: Record<string, string[]> = {
    'user:5': ['user.created', 'user.details.changed', 'user.role.changed', 'user.permissions.changed', 'user.activated', 'user.deactivated', 'user.deleted',
      'user.locked', 'user.unlocked', 'user.handover', 'user.password.changed', 'user.password.reset', 'user.password.reset.self', 'user.password.reset.requested',
      'user.password.reset.limited', 'user.password.reset.server', 'user.2fa.enabled', 'user.2fa.disabled', 'user.2fa.recovery-renewed',
      'user.2fa.recovery-used', 'user.2fa.reset', 'security.refused.burst'],
    'role:3': ['role.created', 'role.updated', 'role.deleted', 'role.permissions.changed'],
    'users': ['users.passwords.hashed'],
    'system': ['permissions.seeded'],
    'database': ['database.created'],
    'settings:x': ['settings.business.changed', 'settings.modules', 'settings.privacy', 'settings.portal.changed', 'settings.public.changed',
      'settings.logo.changed', 'settings.logo.removed', 'settings.cancellation.changed', 'settings.documents.changed', 'settings.accounting.changed',
      'settings.einvoice.changed', 'settings.advancegst.changed', 'settings.automations.changed', 'settings.assist.changed',
      'settings.calendarfeed.created', 'settings.calendarfeed.off', 'message.settings.changed'],
    'venue:3': ['rooms.changed'],
    'pricerule:4': ['pricerule.created', 'pricerule.changed', 'pricerule.deleted'],
    'package:4': ['package.created', 'package.changed', 'package.deleted'],
    'import:customers': ['data.imported'],
    'customer:7': ['customer.updated', 'customer.exported', 'customer.anonymised'],
    'event:11': ['event.deleted', 'event.cancelled', 'event.owner.changed', 'event.date_changed', 'event.move_requested', 'event.phone.updated',
      'changerequest.superseded', 'booking.autoconfirmed', 'booking.autoconfirm.blocked', 'booking.autoconfirm.failed', 'booking.anonymised',
      'assist.suggested', 'assist.decided', 'agreement.created', 'agreement.edited', 'agreement.sent', 'agreement.signed', 'agreement.voided',
      'functionsheet.issued', 'document.emailed', 'finalcount.recorded', 'payment.payment', 'payment.deposit', 'payment.refund', 'payment.refund.above-due', 'payment.depositrefund',
      'payment.reversed', 'payment.plan.changed', 'payment.tds.certificate', 'payment.gateway-refund.requested', 'payment.gateway-refund.pending',
      'payment.gateway-refund.processed', 'payment.gateway-refund.failed', 'gateway.refund.after-reversal', 'portal.link.created', 'portal.link.sent',
      'portal.link.revoked', 'portal.payment.received', 'portal.confirmed', 'portal.confirm.blocked', 'portal.confirm.failed',
      'operations.runofshow.saved', 'operations.runofshow.done', 'operations.runofshow.undone', 'operations.staff.saved', 'operations.layout.saved',
      'operations.task.created', 'operations.task.edited', 'operations.task.done', 'operations.task.reopened', 'operations.task.deleted',
      'operations.template.applied', 'vendor.bill.recorded', 'vendor.bill.cancelled', 'vendor.paid', 'vendor.payment.reversed', 'vendor.advance.paid',
      'vendor.advance.applied', 'vendor.advance.unapplied'],
    'operations:template': ['operations.template.saved'],
    'quote:8': ['quote.sent', 'quote.accepted', 'quote.rejected', 'quote.changes_requested', 'quote.declined', 'quote.revised', 'quote.repriced', 'quote.superseded'],
    'invoice:5': ['invoice.issued', 'invoice.cancelled', 'invoice.einvoice.json', 'invoice.irn.recorded', 'creditnote.issued'],
    'creditnote:2': ['creditnote.einvoice.json', 'creditnote.irn.recorded'],
    'refund:rfnd_Q1': ['gateway.refund.unmatched'],
    'attempt:9': ['portal.payment.mismatch'],
    'accounting': ['accounting.exported', 'accounting.gst.exported', 'accounting.tds.exported', 'accounting.einvoice.exported'],
    'message:12': ['message.test', 'message.retried'],
    'template:payment_reminder': ['message.template.changed'],
    'vendor:6': ['vendor.created', 'vendor.changed'],
  };

  it('has a sentence of its own for every action the API writes', () => {
    const wrong = Object.entries(ACTIONS).flatMap(([target, actions]) => actions.map(action => [action, says(action, target)]))
      .filter(([action, text]) => text.startsWith('Asha ' + action.split('.').join(' '))   // read from the action's own words
        || /\{\}|:| {2}|\b(\w+) \1\b/.test(text));                                       // a slot left open, a bare target, a word twice
    expect(wrong).toEqual([]);
  });

  it('names the booking, quote, invoice, role or vendor it is about', () => {
    const missing = Object.entries(ACTIONS).filter(([target]) => /^(event|quote|role|invoice|creditnote|customer|vendor|package|pricerule|venue):/.test(target))
      .flatMap(([target, actions]) => actions.map(action => says(action, target)).filter(text => !text.includes(targetText(target))));
    expect(missing).toEqual([]);
  });
});
