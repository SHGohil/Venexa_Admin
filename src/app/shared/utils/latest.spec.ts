import { Subject } from 'rxjs';
import { Latest } from './latest';

describe('Latest', () => {
  it('shows the newer answer even when the older request answers after it', () => {
    const latest = new Latest();
    const january = new Subject<string>();
    const february = new Subject<string>();
    const shown: string[] = [];

    latest.run(january, { next: v => shown.push(v) });
    latest.run(february, { next: v => shown.push(v) });
    february.next('February');
    january.next('January');            // the slow, older answer

    expect(shown).toEqual(['February']);
    expect(january.observed).toBeFalse();   // the older request was dropped, not just ignored
  });

  it('keeps answering a request until another replaces it', () => {
    const latest = new Latest();
    const day = new Subject<number>();
    const shown: number[] = [];
    latest.run(day, { next: v => shown.push(v) });
    day.next(1);
    day.next(2);
    expect(shown).toEqual([1, 2]);
  });

  it('stop drops the request on its way', () => {
    const latest = new Latest();
    const search = new Subject<string>();
    const shown: string[] = [];
    latest.run(search, { next: v => shown.push(v) });
    latest.stop();
    search.next('late');
    expect(shown).toEqual([]);
  });
});
