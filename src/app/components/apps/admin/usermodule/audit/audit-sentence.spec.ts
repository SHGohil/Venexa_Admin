import { auditSentence, targetText } from './audit-sentence';

// Review, UI improvement 17 (14 Dec 2026): the access log in plain sentences.
describe('auditSentence', () => {
  it('says who did what to which thing', () => {
    expect(auditSentence({ actorName: 'Asha', action: 'user.role.changed', target: 'user:12' })).toBe('Asha changed the role of user 12.');
    expect(auditSentence({ actorName: 'Ravi', action: 'event.deleted', target: 'event:40' })).toBe('Ravi deleted booking 40.');
    expect(auditSentence({ actorName: 'Ravi', action: 'data.imported', target: 'import:customers' })).toBe('Ravi imported customers.');
    expect(auditSentence({ actorName: 'Ravi', action: 'settings.modules', target: 'settings:modules' })).toBe('Ravi changed which parts of TithiBook are on.');
  });

  it('names the system for an entry with no person, and reads an unknown action from its words', () => {
    expect(auditSentence({ actorName: null, action: 'gateway.refund.unmatched', target: 'payment:7' })).toBe('TithiBook gateway refund unmatched payment 7.');
    expect(targetText('weird-target')).toBe('weird-target');
  });
});
