import { Location } from '@angular/common';
import { Component, NgZone } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import Swal, { SweetAlertOptions, SweetAlertResult } from 'sweetalert2';
import { PageDownloadService } from './page-download.service';

@Component({ template: 'a page', standalone: true })
class PageComponent {}

/** UI-17 (24 Dec 2026): a page whose file could not be downloaded left the click without any answer. */
describe('PageDownloadService', () => {
  const MISSING = new TypeError('Failed to fetch dynamically imported module: http://localhost/chunk-ABC.js');
  let router: Router;
  let service: PageDownloadService;
  let fault: Error | null;
  let online: boolean;
  let reload: jasmine.Spy;
  let fire: jasmine.Spy;
  let answer: (r: Partial<SweetAlertResult>) => void;

  beforeEach(() => {
    fault = MISSING; online = true;
    TestBed.configureTestingModule({
      providers: [provideRouter([
        { path: 'here', component: PageComponent },
        { path: 'other', component: PageComponent },
        { path: 'broken', loadComponent: () => fault ? Promise.reject(fault) : Promise.resolve(PageComponent) },
        { path: 'auth/login', loadComponent: () => Promise.reject(MISSING) },
      ])],
    });
    router = TestBed.inject(Router);
    service = TestBed.inject(PageDownloadService);
    spyOn(service as unknown as { reachable(): Promise<boolean> }, 'reachable').and.callFake(() => Promise.resolve(online));
    reload = spyOn(service as unknown as { reload(): void }, 'reload');
    fire = spyOn(Swal, 'fire').and.callFake((() => new Promise(done => { answer = r => done(r as SweetAlertResult); })) as never);
    service.watch();
  });

  const go = (url: string) => TestBed.inject(NgZone).run(() => router.navigateByUrl(url).catch(() => false));
  const settle = async () => { for (let i = 0; i < 5; i++) { await new Promise(r => setTimeout(r)); } };
  const said = () => fire.calls.mostRecent().args[0] as SweetAlertOptions;

  it('offers Reload when the site answers, and opens the page that was asked for', async () => {
    await go('/here');
    await go('/broken?x=1'); await settle();
    expect(said().titleText).toBe('This page could not be opened');
    expect(said().text).toContain('may have been updated');
    expect(said().confirmButtonText).toBe('Reload');
    expect(router.url).toBe('/here');
    expect(reload).not.toHaveBeenCalled();
    answer({ isConfirmed: true }); await settle();
    expect(TestBed.inject(Location).path()).toBe('/broken?x=1');
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('offers Try again while the site cannot be reached, and opens the page once it can', async () => {
    online = false;
    await go('/here');
    await go('/broken'); await settle();
    expect(said().text).toContain('Check your connection');
    expect(said().confirmButtonText).toBe('Try again');
    answer({ isConfirmed: true }); await settle();
    expect(fire).withContext('still no connection: said again').toHaveBeenCalledTimes(2);
    online = true; fault = null;
    answer({ isConfirmed: true }); await settle();
    expect(router.url).toBe('/broken');
    expect(reload).not.toHaveBeenCalled();
    expect(fire).toHaveBeenCalledTimes(2);
  });

  it('reloads at once when the connection is back but the browser still remembers the failure', async () => {
    online = false;
    await go('/here');
    await go('/broken'); await settle();
    online = true;
    answer({ isConfirmed: true }); await settle();
    expect(reload).toHaveBeenCalledTimes(1);
    expect(fire).withContext('no second pop-up').toHaveBeenCalledTimes(1);
    expect(TestBed.inject(Location).path()).toBe('/broken');
  });

  it('Close leaves the page on screen as it is, and a later failure is a new question', async () => {
    online = false;
    await go('/here');
    await go('/broken'); await settle();
    expect(said().showCancelButton).toBeTrue();
    answer({ isDismissed: true }); await settle();
    expect(router.url).toBe('/here');
    online = true;
    await go('/broken'); await settle();
    expect(reload).not.toHaveBeenCalled();
    expect(said().confirmButtonText).toBe('Reload');
  });

  it('cannot be closed when the very first page failed, because there is nothing behind it', async () => {
    await go('/broken'); await settle();
    expect(said().showCancelButton).toBeFalse();
    expect(said().allowOutsideClick).toBeFalse();
    expect(said().allowEscapeKey).toBeFalse();
  });

  it('cannot be closed after signing out, but can when the session ended by itself and typed text is still on screen', async () => {
    const user = localStorage.getItem('user');
    try {
      localStorage.removeItem('user');
      await go('/here');
      await go('/auth/login'); await settle();
      expect(said().showCancelButton).toBeFalse();
      answer({ isDismissed: true }); await settle();
      localStorage.setItem('user', JSON.stringify({ token: 't' }));
      await go('/auth/login'); await settle();
      expect(said().showCancelButton).toBeTrue();
    } finally {
      if (user === null) { localStorage.removeItem('user'); } else { localStorage.setItem('user', user); }
    }
  });

  it('does not blame a new version for another fault', async () => {
    fault = new Error('x is not a function');
    await go('/here');
    await go('/broken'); await settle();
    expect(said().text).toContain('Something went wrong while opening it');
  });

  it('is closed when the person goes somewhere else', async () => {
    const close = spyOn(Swal, 'close');
    await go('/here');
    expect(close).not.toHaveBeenCalled();
    await go('/broken'); await settle();
    await go('/other');
    expect(close).toHaveBeenCalledTimes(1);
  });
});
