import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { forkJoin } from 'rxjs';
import { BillingService, BusinessProfile, QuoteDetail } from 'src/app/shared/services/billing.service';

/** A quote laid out as a document, for printing or saving as a PDF from the browser's print dialog. */
@Component({
  selector: 'app-quote-print',
  templateUrl: './quote-print.component.html',
  styleUrls: ['./quote-print.component.scss'],
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class QuotePrintComponent implements OnInit {
  quote: QuoteDetail | null = null;
  business: BusinessProfile | null = null;
  loading = true;
  failed = false;

  constructor(private route: ActivatedRoute, private billing: BillingService, private cdr: ChangeDetectorRef) {}

  ngOnInit(): void {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    forkJoin({ quote: this.billing.quote(id, true), business: this.billing.business(true) }).subscribe({
      next: ({ quote, business }) => { this.quote = quote; this.business = business; this.loading = false; this.cdr.markForCheck(); },
      error: () => { this.failed = true; this.loading = false; this.cdr.markForCheck(); },
    });
  }

  /** City and pincode on one line, skipping whichever is blank (template expressions cannot call Boolean). */
  get placeLine(): string {
    return [this.business?.city, this.business?.pincode].filter(part => !!part).join(' ');
  }

  print(): void {
    window.print();
  }

  amount(index: number): number {
    const line = this.quote!.lines[index];
    return line.taxable + line.cgst + line.sgst + line.igst;
  }
}
