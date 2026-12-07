import { portalActionText } from './portal.service';

describe('portalActionText', () => {
  it('says what each recorded action means, including the quote answers (G-14)', () => {
    expect(portalActionText('viewed')).toBe('Opened the page');
    expect(portalActionText('quote.changes_requested')).toBe('Asked for changes to the quote');
    expect(portalActionText('quote.declined')).toBe('Declined the quote');
  });

  it('shows an action it does not know as recorded', () => {
    expect(portalActionText('something.new')).toBe('something.new');
  });
});
