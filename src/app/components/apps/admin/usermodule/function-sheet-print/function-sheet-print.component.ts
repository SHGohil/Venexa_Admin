import { ChangeDetectionStrategy, ChangeDetectorRef, Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { forkJoin, map, of, switchMap } from 'rxjs';
import { BillingService, Letterhead } from 'src/app/shared/services/billing.service';
import { FunctionSheetsService, IssuedSheet, SheetBooking, SheetContent, SheetDetail } from 'src/app/shared/services/function-sheets.service';
import { mealTotals } from 'src/app/shared/utils/meal-totals';
import { pageError } from 'src/app/shared/utils/page-error';

interface MenuSection {
  name: string;
  items: { item: string | null; notes: string | null }[];
}

/**
 * The function sheet laid out for one printed page. It shows the issued version (the latest, or the one asked for
 * with ?version=), and with nothing issued yet shows the working copy stamped as a draft.
 */
@Component({
  selector: 'app-function-sheet-print',
  templateUrl: './function-sheet-print.component.html',
  styleUrls: ['./function-sheet-print.component.scss'],
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class FunctionSheetPrintComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private sheets = inject(FunctionSheetsService);
  private billing = inject(BillingService);
  private cdr = inject(ChangeDetectorRef);

  business: Letterhead | null = null;
  detail: SheetDetail | null = null;
  content: SheetContent | null = null;
  booking: SheetBooking | null = null;
  issued: IssuedSheet | null = null;
  loading = true;
  failed = '';
  eventId = 0;
  private readonly destroyRef = inject(DestroyRef);

  ngOnInit(): void {
    // The same page shows another version when only ?version= changes (the router keeps this component), so follow the address.
    this.route.paramMap.pipe(
      switchMap(params => this.route.queryParamMap.pipe(map(query => ({ id: Number(params.get('id')), wanted: Number(query.get('version')) || 0 })))),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(({ id, wanted }) => this.load(id, wanted));
  }

  /** Try again when the sheet, or the version asked for, could not be opened. */
  retry(): void { this.load(this.eventId, this.wanted); }

  /** The version in the address, or 0 for the latest. */
  private wanted = 0;

  private load(id: number, wanted: number): void {
    this.eventId = id;
    this.wanted = wanted;
    this.loading = true;
    this.failed = '';
    forkJoin({
      detail: this.sheets.get(this.eventId),
      // The letterhead, not the business profile: that needs quotes.view, which the Operations and Floor staff who print sheets lack.
      business: this.billing.letterhead(),
      old: wanted ? this.sheets.version(this.eventId, wanted) : of(null),
    }).subscribe({
      next: ({ detail, business, old }) => {
        this.detail = detail;
        this.business = business;
        this.issued = old ?? detail.issued;
        this.content = this.issued ? this.issued.content : detail.draft;
        // An issued sheet shows the booking as it was issued, so the paper never disagrees with its own version number.
        this.booking = this.issued ? this.issued.booking : detail.booking;
        this.loading = false;
        this.cdr.markForCheck();
      },
      error: e => { this.failed = pageError(e, 'It may have been deleted, or you may not be allowed to see it.'); this.loading = false; this.cdr.markForCheck(); },
    });
  }

  get placeLine(): string {
    return [this.business?.city, this.business?.pincode].filter(part => !!part).join(' ');
  }

  /** True when an older issued version is shown (?version=n below the latest). */
  get olderVersion(): boolean { return !!this.detail && !!this.issued && this.issued.version < this.detail.issuedVersion; }

  /** True when this is the latest issued version but the booking or working copy has moved on since. */
  get outOfDate(): boolean {
    return !!this.detail && !!this.issued && this.issued.version === this.detail.issuedVersion && this.detail.changes.length > 0;
  }

  get menuSections(): MenuSection[] {
    const sections: MenuSection[] = [];
    for (const line of this.content?.menu ?? []) {
      const name = line.section || 'Menu';
      let group = sections.find(s => s.name === name);
      if (!group) { group = { name, items: [] }; sections.push(group); }
      group.items.push({ item: line.item, notes: line.notes });
    }
    return sections;
  }

  /** The total of the one meal, or of each meal that has more than one row (FS-05). */
  get totals(): { meal: string; label: string; guests: number }[] {
    const meals = mealTotals(this.content?.counts ?? []);
    if (meals.length === 1) { return [{ ...meals[0], label: 'Total' }]; }
    return meals.filter(m => m.rows > 1).map(m => ({ ...m, label: m.meal ? `${m.meal}, total` : 'Total' }));
  }

  print(): void {
    window.print();
  }
}
