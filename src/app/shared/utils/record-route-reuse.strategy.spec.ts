import { Component, inject } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, RouteReuseStrategy, Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { AppRoutingModule } from 'src/app/app-routing.module';
import { RecordRouteReuseStrategy } from './record-route-reuse.strategy';

let opened = 0;

/** Reads its number once, as the invoice, receipt, payments and portal pages do. */
@Component({ template: 'Record {{ id }}, typed: {{ typed }}' })
class RecordPageComponent {
  readonly id = inject(ActivatedRoute).snapshot.paramMap.get('id');
  readonly nth = ++opened;
  typed = '';
}

describe('RecordRouteReuseStrategy', () => {
  let harness: RouterTestingHarness;
  let mayLeave: boolean;

  beforeEach(async () => {
    opened = 0;
    mayLeave = true;
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'record/:id', component: RecordPageComponent, canDeactivate: [() => mayLeave] }]),
        { provide: RouteReuseStrategy, useClass: RecordRouteReuseStrategy },
      ],
    });
    harness = await RouterTestingHarness.create();
  });

  it('opens a fresh page for another record, with nothing of the first one left', async () => {
    const first = await harness.navigateByUrl('/record/1', RecordPageComponent);
    first.typed = 'half a form';
    const second = await harness.navigateByUrl('/record/2', RecordPageComponent);
    expect(second.id).toBe('2');
    expect(second.typed).toBe('');
    expect(harness.routeNativeElement!.textContent).toContain('Record 2');
  });

  it('keeps the page when only what follows the ? changes', async () => {
    const page = await harness.navigateByUrl('/record/1', RecordPageComponent);
    page.typed = 'half a form';
    expect(await harness.navigateByUrl('/record/1?version=2', RecordPageComponent)).toBe(page);
    expect(page.typed).toBe('half a form');
    expect(opened).toBe(1);
  });

  it('asks the page first: when the person stays, the page and its address stay', async () => {
    const page = await harness.navigateByUrl('/record/1', RecordPageComponent);
    mayLeave = false;
    await harness.navigateByUrl('/record/2');
    expect(TestBed.inject(Router).url).toBe('/record/1');
    expect(harness.routeDebugElement!.componentInstance).toBe(page);
  });

  it('is what the app uses', () => {
    TestBed.resetTestingModule().configureTestingModule({ imports: [AppRoutingModule] });
    expect(TestBed.inject(RouteReuseStrategy)).toBeInstanceOf(RecordRouteReuseStrategy);
  });
});
