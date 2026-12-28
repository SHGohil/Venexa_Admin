import { DestroyRef, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';

/**
 * What a list shows (its tab, search, filters and page), kept in its address, so Back from a record, a reload or a shared link shows
 * the same list (UI-08). Made with the page (`address = new ListAddress()`): read it once at the start, then call `remember` with
 * everything the list shows whenever that changes. Empty values stay out of the address.
 */
export class ListAddress {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly opened = this.route.snapshot.queryParamMap;
  private written?: string;
  private left = false;

  constructor() {
    inject(DestroyRef).onDestroy(() => { this.left = true; });
  }

  /** What the address named when the page opened; '' when it named nothing. */
  text(name: string): string { return this.opened.get(name) ?? ''; }

  /** A day (yyyy-mm-dd) the address named; '' for anything else. */
  day(name: string): string { return /^\d{4}-\d{2}-\d{2}$/.test(this.text(name)) ? this.text(name) : ''; }

  /** The page number the address named, 1 when it named none. */
  get page(): number { return Math.max(1, Math.floor(Number(this.text('page'))) || 1); }

  /**
   * Writes the address over the one before, so Back leaves the list instead of undoing each letter. Nothing is written while it is
   * the same, nor after the page was left: a late answer would bring the person back to the list. Turning the page goes to the top
   * (`toTop`); anything else leaves the page where it is, or it jumps while someone types in the search.
   */
  remember(shown: Record<string, string | number | null>, toTop = false): void {
    const queryParams = Object.fromEntries(Object.entries(shown).map(([name, value]) => [name, !value || (name === 'page' && Number(value) <= 1) ? null : String(value)]));
    const now = JSON.stringify(queryParams);
    this.written ??= JSON.stringify(Object.fromEntries(Object.keys(shown).map(name => [name, this.opened.get(name)])));
    if (this.left || now === this.written) { return; }
    this.written = now;
    this.router.navigate([], { relativeTo: this.route, replaceUrl: true, scroll: toTop ? 'after-transition' : 'manual', queryParams });
  }
}
