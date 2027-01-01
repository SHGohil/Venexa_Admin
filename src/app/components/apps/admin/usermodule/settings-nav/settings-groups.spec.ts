import { SETTINGS_GROUPS, settingMatches } from './settings-groups';

// SET-01: the search found nothing for two words or for everyday words.
describe('settingMatches', () => {
  const find = (typed: string) => SETTINGS_GROUPS.flatMap(g => g.links.filter(l => settingMatches(l, g.name, typed)).map(l => l.title));

  const expected: [string, string][] = [
    ['GST number', 'Business profile'], ['number gst', 'Business profile'], ['cancel booking', 'Cancellation policy'], ['tax', 'Rate card'],
    ['holiday', 'Special dates'], ['holidays', 'Special dates'], ['role permission', 'Roles'], ['email customer', 'Documents and email'],
    ['invoice number', 'Business profile'], ['tally account', 'Accounting and calendar'], ['discount', 'Packages and seasons'],
    ['change the logo', 'Business profile'], ['LOGO', 'Business profile'], ['  reminders ', 'Automations'], ['reset password', 'Users'], ['settings', 'Assistant settings'],
  ];
  for (const [typed, title] of expected) {
    it(`finds ${title} for "${typed}"`, () => expect(find(typed)).toContain(title));
  }

  it('needs every word, and finds nothing for a word no screen has', () => {
    expect(find('gst zebra')).toEqual([]);
    expect(find('logo')).toEqual(['Business profile']);
    expect(find('ai')).not.toContain('Rooms');
  });

  it('has everyday words for every screen', () => {
    for (const l of SETTINGS_GROUPS.flatMap(g => g.links)) { expect(l.words.trim()).withContext(l.title).not.toBe(''); }
  });
});
