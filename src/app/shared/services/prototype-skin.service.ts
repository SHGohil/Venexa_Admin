import { DOCUMENT, Injectable, inject, signal } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';

/**
 * Switch for the Venexa design system (Deep Teal × Sand × Champagne).
 *
 * Since Phase 04 the design system is the default for every page inside the app shell: this puts `vx-luxe` on <html>,
 * which switches on `assets/ui/luxe/*.css` (every rule is scoped under `.vx-luxe`) and the luxe sidebar and header.
 *
 * Not switched on (yet), on purpose:
 * - the pages outside the shell: sign-in (`/auth`, Phase 10), and the customer-facing portal and enquiry pages
 *   (`/portal`, `/enquire`), which show the venue's own brand and await a decision;
 *
 * Escape hatch for one review cycle: `?skin=classic` on any page shows the classic theme (remembered in this browser),
 * `?skin=luxe` goes back. Phase 11 removes the classic theme and this switch.
 */
@Injectable({ providedIn: 'root' })
export class PrototypeSkinService {
  private readonly router = inject(Router);
  private readonly document = inject(DOCUMENT);

  /** Routes outside the app shell that keep their own look. */
  private static readonly Outside = ['/auth', '/portal', '/enquire'];
  private static readonly OptOutKey = 'vx-skin';

  readonly active = signal(false);

  constructor() {
    this.update(this.router.url);
    this.router.events.pipe(filter((e): e is NavigationEnd => e instanceof NavigationEnd))
      .subscribe(e => this.update(e.urlAfterRedirects));
  }

  private update(url: string): void {
    const [path, query = ''] = (url || '').split('?');
    this.readSwitch(query);
    const outside = PrototypeSkinService.Outside.some(r => path === r || path.startsWith(r + '/'));
    const on = !outside && !this.classic();
    this.active.set(on);
    this.document.documentElement.classList.toggle('vx-luxe', on);
  }

  /** `?skin=classic` / `?skin=luxe` (hash routing puts the query inside the router URL). */
  private readSwitch(query: string): void {
    const skin = new URLSearchParams(query).get('skin');
    try {
      if (skin === 'classic') { localStorage.setItem(PrototypeSkinService.OptOutKey, 'classic'); }
      if (skin === 'luxe') { localStorage.removeItem(PrototypeSkinService.OptOutKey); }
    } catch { /* storage blocked: the switch simply does not stick */ }
  }

  private classic(): boolean {
    try { return localStorage.getItem(PrototypeSkinService.OptOutKey) === 'classic'; } catch { return false; }
  }
}
