import { handoverText } from './users.component';

// GAP-09: a hand-over now moves event tasks and run-of-show lines too, and the message says what it moved.
describe('handoverText', () => {
  it('names only what was moved, with the right word for one or many', () => {
    expect(handoverText({ bookings: 2, followUps: 1, tasks: 3, runOfShowLines: 0 }, 'Asha')).toBe('2 bookings, 1 follow-up and 3 tasks moved to Asha.');
    expect(handoverText({ bookings: 0, followUps: 0, tasks: 1, runOfShowLines: 2 }, 'Asha')).toBe('1 task and 2 run-of-show lines moved to Asha.');
    expect(handoverText({ bookings: 1, followUps: 0, tasks: 0, runOfShowLines: 0 }, 'Asha')).toBe('1 booking moved to Asha.');
  });

  it('says so when there was nothing open to move', () => {
    expect(handoverText({ bookings: 0, followUps: 0, tasks: 0, runOfShowLines: 0 }, 'Asha')).toBe('There was no open work to move to Asha.');
    expect(handoverText(null, 'them')).toBe('There was no open work to move to them.');
  });
});
