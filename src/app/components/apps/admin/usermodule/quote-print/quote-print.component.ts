import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { forkJoin } from 'rxjs';
import { BillingService, BusinessProfile, QuoteDetail } from 'src/app/shared/services/billing.service';
import { pageError } from 'src/app/shared/utils/page-error';

/** A quote laid out as a document, for printing or saving as a PDF from the browser's print dialog. */
@Component({
  selector: 'app-quote-print',
  templateUrl: './quote-print.component.html',
  styleUrls: ['./quote-print.component.scss'],
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class QuotePrintComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private billing = inject(BillingService);
  private cdr = inject(ChangeDetectorRef);

  quote: QuoteDetail | null = null;
  business: BusinessProfile | null = null;
  loading = true;
  failed = '';

  ngOnInit(): void { this.load(); }

  /** Try again when the quote could not be opened. */
  retry(): void {
    this.loading = true;
    this.failed = '';
    this.load();
  }

  private load(): void {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    forkJoin({ quote: this.billing.quote(id, true), business: this.billing.business(true) }).subscribe({
      next: ({ quote, business }) => { this.quote = quote; this.business = business; this.loading = false; this.cdr.markForCheck(); },
      error: e => { this.failed = pageError(e, 'It may have been deleted, or you may not be allowed to see it.'); this.loading = false; this.cdr.markForCheck(); },
    });
  }

  /** "City pincode, State" on one line, skipping whatever is blank, so a missing city leaves no stray comma. */
  get placeLine(): string {
    const place = [this.business?.city, this.business?.pincode].filter(part => !!part).join(' ');
    return [place, this.business?.stateName].filter(part => !!part).join(', ');
  }

  print(): void {
    window.print();
  }

  amount(index: number): number {
    const line = this.quote!.lines[index];
    return line.taxable + line.cgst + line.sgst + line.igst;
  }
}
