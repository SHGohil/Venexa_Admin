import { DOCUMENT, Location } from '@angular/common';
import { DestroyRef, Injectable, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, NavigationError, NavigationStart, Router } from '@angular/router';
import { EMPTY, from, map, switchMap } from 'rxjs';
import Swal from 'sweetalert2';
import { readAuthToken } from './auth-token';
import { isSignInPage } from './session.service';

/** What Chrome and Edge, Firefox, Safari and older bundles say when a page's file did not arrive. */
const NOT_DOWNLOADED = /dynamically imported module|importing a module script failed|loading chunk/i;

/**
 * Each area of the site is downloaded the first time it is opened. When that failed (no connection, or the files replaced by a new
 * version) the click did nothing: the page before it stayed on screen without a word (UI-17, 24 Dec 2026). Now a pop-up says so and
 * offers the way on: "Try again" while the site cannot be reached, "Reload" when it can, because only a fresh copy of the site knows
 * the names of the new files. Reload opens the page that was asked for. Text not saved yet is asked about by the browser, as for any reload.
 */
@Injectable({ providedIn: 'root' })
export class PageDownloadService {
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);

  private shown = false;
  /** The address "Try again" was pressed for. */
  private retrying: string | null = null;

  /** Started once, before the first page opens (`app.module.ts`). */
  watch(): void {
    this.router.events.pipe(
      switchMap(e => {
        // The person has gone somewhere else, for example with Back: what the pop-up says is over.
        if (e instanceof NavigationStart && this.shown) { Swal.close(); }
        if (e instanceof NavigationEnd) { this.retrying = null; }
        return e instanceof NavigationError ? from(this.reachable()).pipe(map(reachable => ({ e, reachable }))) : EMPTY;
      }),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(({ e, reachable }) => this.say(e, reachable));
  }

  private say(e: NavigationError, reachable: boolean): void {
    // The connection is back, but the browser may remember that the file failed (Chrome does): load the site afresh, as was asked.
    if (reachable && this.retrying === e.url) { this.reloadAt(e.url); return; }

    // Nothing behind the pop-up to go back to: the very first page did not open, or the person has just signed out.
    const signedOut = isSignInPage(e.url) && !readAuthToken();
    const canStay = !!this.router.routerState.snapshot.root.firstChild && !signedOut;
    this.shown = true;
    void Swal.fire({
      icon: 'error',
      titleText: 'This page could not be opened',
      text: !reachable ? 'The site could not be reached. Check your connection, then try again.'
        : NOT_DOWNLOADED.test(String((e.error as Error | undefined)?.message ?? e.error)) ? 'The site may have been updated since you opened it. Reload to open this page.'
          : 'Something went wrong while opening it. Reload to try again.',
      confirmButtonText: reachable ? 'Reload' : 'Try again',
      showCancelButton: canStay,
      cancelButtonText: 'Close',
      allowOutsideClick: canStay,
      allowEscapeKey: canStay,
    }).then(answer => {
      this.shown = false;
      if (!answer.isConfirmed) { this.retrying = null; return; }
      if (reachable) { this.reloadAt(e.url); return; }
      this.retrying = e.url;
      this.router.navigateByUrl(e.url).catch(() => undefined);   // said by the event
    });
  }

  /** The site loaded afresh, at the page that was asked for; Back goes to the page that was on screen. */
  private reloadAt(url: string): void {
    this.retrying = null;
    if (this.location.path() !== url) { this.location.go(url); }
    this.reload();
  }

  protected reload(): void { this.document.location.reload(); }

  /** Whether the site itself answers, to tell a lost connection from files that are no longer there. */
  protected async reachable(): Promise<boolean> {
    try {
      const home = this.document.location.href.split('#')[0];
      return (await fetch(home, { method: 'HEAD', cache: 'no-store', signal: AbortSignal.timeout(5000) })).status < 500;
    } catch {
      return false;
    }
  }
}
