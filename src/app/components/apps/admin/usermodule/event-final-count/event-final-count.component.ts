import { ChangeDetectionStrategy, ChangeDetectorRef, Component, EventEmitter, Input, OnInit, Output, inject } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { FinalCountLine, FinalCountState, FinalCountsService } from 'src/app/shared/services/final-counts.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import { confirmDiscard } from 'src/app/shared/guard/unsaved-changes.guard';
import { apiErrorText } from 'src/app/shared/utils/api-error';
import { newRequestId } from 'src/app/shared/utils/request-id';

interface CountRow { line: FinalCountLine; served: number | null; rate: number | null; }

/**
 * The final count after the event: plates (and any other line) served against the accepted quote. The quoted quantity is the
 * guarantee: fewer served is billed at the guarantee and only recorded; more served goes on a separate extra invoice at the quoted
 * price, which staff may change. Recording needs invoices.issue and quotes.view; the API checks every number.
 */
@Component({
  selector: 'app-event-final-count',
  templateUrl: './event-final-count.component.html',
  styleUrls: ['./event-final-count.component.scss'],
  imports: [DatePipe, DecimalPipe, FormsModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EventFinalCountComponent implements OnInit {
  @Input({ required: true }) eventId!: number;
  /** Whether the count may be recorded (and so the extra invoice issued): see `mayRecordFinalCount`. */
  @Input() canRecord = false;
  /** A count was recorded: the booking's invoices and money may have changed. */
  @Output() readonly counted = new EventEmitter<void>();

  private readonly api = inject(FinalCountsService);
  private readonly toast = inject(ToastService);
  private readonly cdr = inject(ChangeDetectorRef);

  state: FinalCountState | null = null;
  failed = false;
  rows: CountRow[] | null = null;
  showAll = false;
  notes = '';
  requestId = '';
  saving = false;
  error: string | null = null;
  /** What the form held when it was opened. */
  private opened = '';

  ngOnInit(): void { this.load(); }

  load(): void {
    this.api.forEvent(this.eventId).subscribe({
      next: s => { this.state = s; this.failed = false; this.cdr.markForCheck(); },
      error: () => { this.failed = true; this.cdr.markForCheck(); },
    });
  }

  get countedLines(): FinalCountLine[] { return this.state?.lines.filter(l => l.served !== null) ?? []; }
  get hasPerGuest(): boolean { return !!this.state?.lines.some(l => l.perGuest); }

  open(): void {
    const s = this.state;
    if (!s) return;
    // Per-guest lines first and always; the rest (hours, extra decor) only when asked for.
    this.rows = s.lines.map(line => ({ line, served: line.served ?? (line.perGuest ? line.guaranteed : null), rate: line.billedRate ?? line.quotedRate }));
    // A recount replaces the whole count, so lines counted last time are shown again: hidden, they were dropped on save and the
    // venue under-billed (review UI-2, 10 Dec 2026).
    this.showAll = !this.hasPerGuest || s.lines.some(l => !l.perGuest && l.served !== null);
    this.notes = s.recorded?.notes ?? '';
    this.requestId = newRequestId();
    this.error = null;
    this.opened = this.typed();
  }

  private typed(): string { return JSON.stringify([this.notes.trim(), this.rows?.map(r => [r.served, r.rate])]); }

  /** Something in the open form differs from what it held when it was opened: the booking page asks before that is lost (UI-07). */
  hasUnsavedChanges(): boolean { return this.rows !== null && this.typed() !== this.opened; }

  /** Closes the form, asking first when a count was typed; answers whether it was closed. */
  async close(): Promise<boolean> {
    if (this.hasUnsavedChanges() && !await confirmDiscard('The final guest count has not been saved.')) { return false; }
    this.rows = null;
    this.error = null;
    this.cdr.markForCheck();
    return true;
  }

  visible(rows: CountRow[]): CountRow[] { return this.showAll ? rows : rows.filter(r => r.line.perGuest); }

  extra(r: CountRow): number { return r.served !== null && r.served > r.line.guaranteed ? r.served - r.line.guaranteed : 0; }
  short(r: CountRow): number { return r.served !== null && r.served < r.line.guaranteed ? r.line.guaranteed - r.served : 0; }

  /** The extra plates before GST and discount, as a guide; the invoice is priced by the API. */
  get extraValue(): number { return (this.rows ?? []).reduce((sum, r) => sum + this.extra(r) * (r.rate ?? 0), 0); }

  save(): void {
    const s = this.state;
    if (!s || !this.rows || this.saving) return;
    const lines = this.rows.filter(r => r.served !== null && r.served !== undefined && (r.line.perGuest || this.showAll || r.line.served !== null))
      .map(r => ({ quoteLineId: r.line.quoteLineId, served: Number(r.served), rate: this.extra(r) > 0 ? r.rate : null }));
    if (!lines.length) { this.error = 'Give the number served for at least one line.'; return; }
    this.saving = true;
    this.error = null;
    this.api.record({ eventsId: this.eventId, lines, notes: this.notes.trim() || null, requestId: this.requestId }).subscribe({
      next: result => {
        this.saving = false;
        this.state = result;
        this.rows = null;
        const inv = result.recorded?.extraInvoiceNumber;
        this.toast.success(inv ? `Final count saved. Extra invoice ${inv} issued.` : 'Final count saved.');
        this.counted.emit();
        this.cdr.markForCheck();
      },
      error: err => { this.saving = false; this.error = apiErrorText(err, 'The count could not be saved.'); this.cdr.markForCheck(); },
    });
  }
}

/**
 * Recording a final count issues an invoice from the booking's quote, so the API asks for invoices.issue and that the quotes can be
 * seen. The button was shown for invoices.issue alone and failed with 404 for a role without quotes.view (review CON-7, 10 Dec 2026).
 */
export function mayRecordFinalCount(has: (permission: string) => boolean): boolean {
  return has('invoices.issue') && has('quotes.view');
}
