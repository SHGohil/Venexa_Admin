// Only the newest answer of one kind of request reaches the screen (code review F5, review UI-7 to UI-9, 10 Dec 2026).
//
// A screen that reloads when a date, a month, a tab or a search changes can have two requests on the way at once. If the
// older one is slower, its answer lands last and the screen shows it under the newer choice: last month's free days under
// this month's name, yesterday's cards under today's date. Starting a request through `run` drops the one still on its way
// (for an HttpClient request that also cancels it), so whatever arrives belongs to the latest choice.

import { Observable, Observer, Subscription } from 'rxjs';

export class Latest {
  private current?: Subscription;

  /** Starts `source`, first dropping the answer of the request this one replaces. */
  run<T>(source: Observable<T>, observer: Partial<Observer<T>>): void {
    this.current?.unsubscribe();
    this.current = source.subscribe(observer);
  }

  /** Drops the request on its way, if any: for a screen being closed, or a choice that needs no request. */
  stop(): void {
    this.current?.unsubscribe();
    this.current = undefined;
  }
}
