import { StatusBadgeComponent } from './status-badge.component';

// Review, UI improvement 11 (14 Dec 2026): a confirmed event held last month still read "Confirmed".
describe('StatusBadgeComponent', () => {
  function badge(status: number, lastDay?: string): StatusBadgeComponent {
    const b = new StatusBadgeComponent();
    b.eventStatusId = status;
    b.lastDay = lastDay;
    return b;
  }

  it('reads Completed for a confirmed booking whose last day has gone', () => {
    expect(badge(2, '2001-03-04T00:00:00').label).toBe('Completed');
    expect(badge(2, '2001-03-04').variant).toBe('neutral');
  });

  it('keeps Confirmed for one still to come, or with no day given, and leaves other states alone', () => {
    expect(badge(2, '2999-01-01').label).toBe('Confirmed');
    const now = new Date();
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    expect(badge(2, today).label).toBe('Confirmed');   // on the day itself it is still on
    expect(badge(2).label).toBe('Confirmed');
    expect(badge(1, '2001-03-04').label).toBe('Tentative');
  });
});
