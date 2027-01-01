import { formatDate } from '@angular/common';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, DestroyRef, OnInit, TemplateRef, ViewChild, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { Subject, debounceTime, distinctUntilChanged, finalize } from 'rxjs';
import {
  BillingService, BusinessProfile, EventChoice, StaleDraft, GST_RATES, QuoteDetail, QuoteLineWrite, QuotePreview, QuoteRow, QuoteStatus, RateItem, StateRow,
} from 'src/app/shared/services/billing.service';
import { ModalService } from 'src/app/shared/services/modal.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { PricingService, SalesPackage } from 'src/app/shared/services/pricing.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import { LineBox, lineMistakes } from './line-mistakes';
import Swal from 'sweetalert2';

/** Quotes: build an offer from the rate card with GST, send it, and record the customer's answer. */
import { savedPageSize } from 'src/app/shared/components/pager/pager.component';
import { apiErrorText, apiRefusalText } from 'src/app/shared/utils/api-error';
import { Latest } from 'src/app/shared/utils/latest';
import { ListAddress } from 'src/app/shared/utils/list-address';
import { pageError } from 'src/app/shared/utils/page-error';
import { isWrong, notPast } from 'src/app/shared/validators/related-fields';
import { goToFirstMistake } from 'src/app/shared/utils/first-mistake';
import { followUpDayProblem, lastFollowUpDay } from 'src/app/shared/utils/follow-up-day';
import { localDay } from 'src/app/shared/utils/local-day';
@Component({
  selector: 'app-quotes',
  templateUrl: './quotes.component.html',
  styleUrls: ['./quotes.component.scss'],
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class QuotesComponent implements OnInit {
  private billing = inject(BillingService);
  private pricing = inject(PricingService);
  private modal = inject(ModalService);
  private toast = inject(ToastService);
  private cdr = inject(ChangeDetectorRef);
  private router = inject(Router);
  private readonly address = new ListAddress();
  perm = inject(PermissionService);
  /** The editor, for a quote opened from a link (the booking page's Open quote / Create quote). */
  @ViewChild('editor', { static: true }) private editorTpl?: TemplateRef<unknown>;

  pageSize = savedPageSize();
  readonly gstRates = GST_RATES;
  readonly tabs: { value: string; label: string }[] = [
    { value: '', label: 'All' }, { value: 'Draft', label: 'Draft' }, { value: 'Sent', label: 'Sent' },
    { value: 'Accepted', label: 'Accepted' }, { value: 'Rejected', label: 'Rejected' }, { value: 'Expired', label: 'Expired' },
  ];

  status = '';
  search = '';
  rows: QuoteRow[] = [];
  total = 0;
  page = 1;
  loading = true;
  /** The list could not be loaded: say so, rather than "no quotes". */
  loadFailed = '';

  business: BusinessProfile | null = null;
  states: StateRow[] = [];
  rateItems: RateItem[] = [];
  packages: SalesPackage[] = [];

  /** The quote open in the editor. */
  quote: QuoteDetail | null = null;
  lines: QuoteLineWrite[] = [];
  /** The lines there were when a save was refused: everything wrong in them is said. In a line added since, a box speaks once it was left. */
  private readonly refused = new WeakSet<QuoteLineWrite>();
  preview: QuotePreview | null = null;
  /**
   * Where the draft's totals stand (Phase 08.1, review I2). Totals are shown only when 'ok': the newest request for the lines on the
   * screen came back from the server. Any change makes them 'pending' at once (no old totals during the debounce); a line that cannot
   * be priced yet makes them 'incomplete'; a refused or failed request makes them 'failed', with Try again. Saving still sends the
   * lines and the server works the quote out again, so the saved quote and its PDF never depend on this.
   */
  previewState: 'pending' | 'incomplete' | 'ok' | 'failed' = 'pending';
  previewError: string | null = null;
  private previewSeq = 0;
  working = false;
  /** A quote is being fetched to open: a second click or Enter repeat meanwhile would open a second editor on the same quote. */
  private opening = false;

  /** Event choice dialog. */
  eventTerm = '';
  eventChoices: EventChoice[] = [];
  private readonly eventSearch = new Latest();

  private readonly fb = inject(FormBuilder);
  readonly wrong = isWrong;
  readonly form = this.fb.group({
    customerName: ['', Validators.maxLength(200)],
    customerGstin: ['', Validators.pattern(/^$|^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/i)],
    customerAddress: ['', Validators.maxLength(500)],
    validUntil: ['', [Validators.required, c => this.editable ? notPast(c) : null]],   // a quote that has run out is only shown
    placeOfSupplyState: [''],
    notes: ['', Validators.maxLength(2000)],
    terms: ['', Validators.maxLength(4000)],
  });

  private readonly searchTyped$ = new Subject<string>();
  private readonly eventTyped$ = new Subject<string>();
  private readonly previewNeeded$ = new Subject<void>();
  private readonly destroyRef = inject(DestroyRef);

  ngOnInit(): void {
    this.searchTyped$.pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef)).subscribe(() => this.load(1));
    this.eventTyped$.pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef)).subscribe(term => this.findEvents(term));
    // the moment anything changes, the totals on screen no longer describe the lines (until the server answers again)
    this.previewNeeded$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => { if (this.editable) { this.previewState = 'pending'; this.previewSeq++; } });
    this.previewNeeded$.pipe(debounceTime(300), takeUntilDestroyed(this.destroyRef)).subscribe(() => this.refreshPreview());
    this.form.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.previewNeeded$.next());

    this.billing.business().subscribe({ next: b => { this.business = b; this.cdr.markForCheck(); }, error: () => {} });
    this.billing.states().subscribe({ next: s => { this.states = s; this.cdr.markForCheck(); }, error: () => {} });
    this.billing.rateItems(true).subscribe({ next: r => { this.rateItems = r; this.cdr.markForCheck(); }, error: () => {} });
    this.pricing.packages(true).subscribe({ next: p => { this.packages = p; this.cdr.markForCheck(); }, error: () => {} });
    this.status = this.tabs.find(t => t.value === this.address.text('tab'))?.value ?? '';
    this.search = this.address.text('q');
    this.load(this.address.page);
    this.loadStale();
    const open = Number(this.address.text('open'));
    if (Number.isInteger(open) && open > 0) { this.openById(open); }
  }

  /**
   * Opens the quote a link names (?open=id); load() has dropped it from the address, so a reload does not open it again. The
   * booking page links here: a quote could only be reached by searching the list for the enquiry again (review, UI improvement 1).
   */
  openById(id: number): void {
    this.billing.quote(id, true).subscribe({
      next: detail => { if (this.editorTpl) { this.openDetail(detail, this.editorTpl); } },
      error: e => this.toast.error('This quote cannot be opened', apiErrorText(e, 'Please try again.')),
    });
  }

  get pageCount(): number {
    return Math.max(1, Math.ceil(this.total / this.pageSize));
  }

  /** Only a draft can be edited, and only by someone who may manage quotes. */
  get editable(): boolean {
    return this.quote?.status === 'Draft' && this.perm.has('quotes.manage');
  }

  get canManage(): boolean {
    return this.perm.has('quotes.manage');
  }

  /** R-40 / G-24: what the open draft looked like when it was opened or last saved. */
  private editSnap = '';
  private editKey(): string { return JSON.stringify({ form: this.form.getRawValue(), lines: this.lines }); }

  /** A draft whose lines or details were changed and not saved: closing the editor asks first. */
  get editorDirty(): boolean { return this.editable && !this.working && this.editKey() !== this.editSnap; }

  /** Totals to show: the live working-out for a draft, the saved figures otherwise. */
  get totals() {
    if (this.editable) {
      // a draft shows only totals the server worked out for exactly these lines
      return this.previewState === 'ok' && this.preview ? { ...this.preview.totals, intra: this.preview.intraState } : null;
    }
    return this.quote
      ? { subtotal: this.quote.subtotal, cgst: this.quote.cgst, sgst: this.quote.sgst, igst: this.quote.igst, roundOff: this.quote.roundOff, total: this.quote.total, intra: this.quote.intraState }
      : null;
  }

  lineTotal(index: number): number | null {
    const result = this.previewState === 'ok' ? this.preview?.lines[index] : null;
    return result ? result.taxable + result.cgst + result.sgst + result.igst : null;
  }

  tagClass(status: QuoteStatus): string {
    return { Draft: '', Sent: 'ui-tentative', Accepted: 'ui-confirmed', Rejected: 'ui-lost', Superseded: '', Expired: 'ui-lost' }[status] ?? '';
  }

  // ---- list ---------------------------------------------------------------------------------

  setStatus(value: string): void {
    this.status = value;
    this.load(1);
  }

  onSearch(value: string): void {
    this.search = value;
    this.searchTyped$.next(value.trim());
  }

  // ---- G-19: drafts priced before a season or rate card change -------------------------------

  stale: StaleDraft[] = [];
  repricing = new Set<number>();

  loadStale(): void {
    if (!this.canManage) { return; }
    this.billing.staleDrafts().subscribe({ next: s => { this.stale = s; this.cdr.markForCheck(); }, error: () => { this.stale = []; } });
  }

  staleFor(quoteId: number | undefined): StaleDraft | undefined { return this.stale.find(s => s.quoteId === quoteId); }

  openStale(dialog): void { this.modal.open(dialog, { size: 'lg' }); }

  /** Re-prices one draft; in the editor the open draft is refreshed in place. */
  reprice(quoteId: number): void {
    if (this.repricing.has(quoteId)) { return; }
    this.repricing.add(quoteId);
    this.billing.repriceQuote(quoteId).subscribe({
      next: detail => {
        this.repricing.delete(quoteId);
        this.stale = this.stale.filter(s => s.quoteId !== quoteId);
        if (this.quote?.quoteId === quoteId) {
          this.fill(detail);
        }
        this.toast.success('Re-priced', `${detail.number} now uses today's rate card.`);
        this.load(this.page);
        this.cdr.markForCheck();
      },
      error: e => { this.repricing.delete(quoteId); this.toast.error('Could not re-price', apiErrorText(e, 'Please try again.')); this.cdr.markForCheck(); },
    });
  }

  /** One list answer at a time: a slower answer for the tab or search left behind showed under the new one (UI review, 11 Dec 2026). */
  private readonly list = new Latest();

  load(page: number): void {
    this.loading = true;
    this.loadFailed = '';
    this.page = page;
    this.address.remember({ tab: this.status, q: this.search.trim(), page, open: null });
    this.list.run(this.billing.quotes(this.status, this.search, page, this.pageSize), {
      next: result => {
        const last = Math.max(1, Math.ceil(result.total / this.pageSize));
        if (page > last) { this.load(last); return; }   // the address names a page that is no longer there
        this.rows = result.items; this.total = result.total; this.loading = false; this.cdr.markForCheck();
      },
      error: e => { this.loading = false; this.loadFailed = pageError(e); this.cdr.markForCheck(); },
    });
  }

  // ---- starting a quote ---------------------------------------------------------------------

  openNew(dialog): void {
    this.eventTerm = '';
    this.eventChoices = [];
    this.findEvents('');
    this.modal.open(dialog, { size: 'md' });
  }

  onEventTerm(value: string): void {
    this.eventTerm = value;
    this.eventTyped$.next(value.trim());
  }

  private findEvents(term: string): void {
    // the answer for what was typed last (review UI-9)
    this.eventSearch.run(this.billing.eventSearch(term), { next: c => { this.eventChoices = c; this.cdr.markForCheck(); }, error: () => {} });
  }

  startFor(choice: EventChoice, editor): void {
    this.working = true;
    this.billing.createQuote({ eventsId: choice.eventsId, lines: [] }).subscribe({
      next: detail => { this.working = false; this.modal.dismissAll(); this.toast.success('Draft created', detail.number); this.load(1); this.openDetail(detail, editor); },
      error: () => this.failed(),
    });
  }

  // ---- the editor ---------------------------------------------------------------------------

  open(row: QuoteRow, editor): void {
    if (this.opening) {
      return;
    }
    this.opening = true;
    this.billing.quote(row.quoteId).pipe(finalize(() => { this.opening = false; }))
      .subscribe(detail => this.openDetail(detail, editor));
  }

  private openDetail(detail: QuoteDetail, editor): void {
    this.fill(detail);
    this.modal.open(editor, { size: 'xl', isDirty: () => this.editorDirty });
    this.cdr.markForCheck();
  }

  /** Puts a quote in the window, all of it: a detail left as it was would be saved over a colleague's. */
  private fill(detail: QuoteDetail): void {
    this.quote = detail;
    this.lines = detail.lines.map(l => ({
      description: l.description, sacCode: l.sacCode, unit: l.unit, quantity: l.quantity,
      unitPrice: l.unitPrice, discountPercent: l.discountPercent, gstRate: l.gstRate,
    }));
    this.form.reset({
      customerName: detail.customerName ?? '', customerGstin: detail.customerGstin ?? '', customerAddress: detail.customerAddress ?? '',
      validUntil: detail.validUntil.slice(0, 10), placeOfSupplyState: detail.placeOfSupplyState, notes: detail.notes ?? '', terms: detail.terms ?? '',
    }, { emitEvent: false });
    // a list cannot be read-only like the other boxes (QUO-04)
    this.form.controls.placeOfSupplyState[this.editable ? 'enable' : 'disable']({ emitEvent: false });
    this.preview = null;
    this.previewState = 'pending';
    this.previewError = null;
    this.refreshPreview();
    this.editSnap = this.editKey();
  }

  /** The server prices what is added: the rate card on the booking's day with any seasonal change, and per-guest quantities for a package. */
  addFromRateCard(id: string): void {
    if (id) { this.addPriced({ rateItemId: Number(id) }); }
  }

  addPackage(id: string): void {
    if (id) { this.addPriced({ packageId: Number(id) }); }
  }

  private addPriced(pick: { rateItemId?: number; packageId?: number }): void {
    this.pricing.lines(this.quote!.eventsId, pick).subscribe({
      next: result => {
        this.lines = [...this.lines, ...result.lines];
        for (const note of result.notes) { this.toast.success('Seasonal price', note); }
        this.previewNeeded$.next();
        this.cdr.markForCheck();
      },
      error: () => this.failed(),
    });
  }

  addCustomLine(): void {
    this.lines = [...this.lines, { description: '', sacCode: '', unit: 'event', quantity: 1, unitPrice: 0, discountPercent: 0, gstRate: 18 }];
    this.previewNeeded$.next();
  }

  removeLine(index: number): void {
    this.lines = this.lines.filter((_, i) => i !== index);
    this.previewNeeded$.next();
  }

  linesChanged(): void {
    this.previewNeeded$.next();
  }

  /** What to say at a box of a line: nothing while it is being filled in for the first time. */
  mistake(line: QuoteLineWrite, box: LineBox, left: boolean | null): string | undefined {
    return left || this.refused.has(line) ? lineMistakes(line)[box] : undefined;
  }

  private body() {
    const v = this.form.getRawValue();
    return {
      eventsId: this.quote!.eventsId,
      validUntil: v.validUntil,
      placeOfSupplyState: v.placeOfSupplyState || null,
      customerName: v.customerName,
      customerGstin: (v.customerGstin ?? '').toUpperCase() || null,
      customerAddress: v.customerAddress,
      notes: v.notes,
      terms: v.terms,
      lines: this.lines.map(l => ({ ...l, sacCode: (l.sacCode ?? '').trim() || null, unit: (l.unit ?? '').trim() || 'event', quantity: Number(l.quantity), unitPrice: Number(l.unitPrice), discountPercent: Number(l.discountPercent || 0), gstRate: Number(l.gstRate) })),
    };
  }

  /** Works the totals out on the server (the browser never does the tax maths) for a draft being edited. */
  refreshPreview(): void {
    if (!this.quote || !this.editable) {
      return;
    }
    const seq = ++this.previewSeq;
    const complete = this.lines.every(l => l.description?.trim() && l.unitPrice != null && Number(l.quantity) > 0);
    if (!complete) {
      this.previewState = 'incomplete';
      this.cdr.markForCheck();
      return;
    }
    this.previewState = 'pending';
    this.previewError = null;
    this.billing.previewQuote(this.body()).subscribe({
      next: p => {
        if (seq !== this.previewSeq) { return; }   // an older answer: the lines have changed since
        this.preview = p;
        this.previewState = 'ok';
        this.previewError = null;
        this.cdr.markForCheck();
      },
      error: err => {
        if (seq !== this.previewSeq) { return; }
        this.previewState = 'failed';
        this.previewError = apiRefusalText(err);
        this.cdr.markForCheck();
      },
    });
  }

  save(andThen?: () => void): void {
    if (!this.quote || this.form.invalid || this.lines.some(l => Object.keys(lineMistakes(l)).length)) {
      this.form.markAllAsTouched();
      this.lines.forEach(l => this.refused.add(l));
      goToFirstMistake();
      return;
    }
    this.working = true;
    this.billing.updateQuote(this.quote.quoteId, { ...this.body(), draftVersion: this.quote.draftVersion }).subscribe({
      next: detail => {
        this.working = false;
        this.quote = detail;
        this.editSnap = this.editKey();
        this.toast.success('Saved', `${detail.number} v${detail.version} saved.`);
        this.load(this.page);
        andThen?.();
        this.cdr.markForCheck();
      },
      error: e => {
        this.failed();
        if (e?.status === 409 && String(e.error).startsWith('Someone else')) { this.changedMeanwhile(e.error); }
      },
    });
  }

  /** A colleague saved this draft meanwhile: what is typed here stays until the person chooses theirs (QUO-02). Takes the place of the general pop-up. */
  private changedMeanwhile(why: string): void {
    const id = this.quote!.quoteId;
    Swal.fire({
      icon: 'warning', title: 'Changed by someone else',
      text: why + ' You can load the latest one and make your change again, or stay here to copy what you typed first.',
      showCancelButton: true, confirmButtonText: 'Load the latest', cancelButtonText: 'Stay here', focusCancel: true,
    }).then(r => {
      if (r.isConfirmed) { this.billing.quote(id).subscribe(latest => { this.fill(latest); this.cdr.markForCheck(); }); }
    });
  }

  /** Saved first, so that what is asked about is what the server worked out and kept. */
  send(): void {
    this.save(() => {
      const doubts = this.doubts(this.quote!);
      if (!doubts.length) { this.move('send', 'Quote marked as sent.'); return; }
      Swal.fire({
        icon: 'question', titleText: 'Send this quote anyway?', text: doubts.join(' '),
        showCancelButton: true, confirmButtonText: 'Send anyway', cancelButtonText: 'Not yet', focusCancel: true,
      }).then(a => { if (a.isConfirmed) { this.move('send', 'Quote marked as sent.'); } });
    });
  }

  /** What may be a slip, a price left at 0 (QUO-08) or a wrong year (QUO-07), but can also be meant: asked before the customer gets the quote. */
  private doubts(quote: QuoteDetail): string[] {
    const day = (value: string) => formatDate(value, 'dd MMM yyyy', 'en-IN');
    const found: string[] = [];
    if (quote.lines.length && Number(quote.total) === 0) { found.push('The total of this quote is 0.'); }   // without lines the API refuses it
    if (quote.eventDate && quote.validUntil.slice(0, 10) > quote.eventDate.slice(0, 10)) {
      found.push(`It stays valid until ${day(quote.validUntil)}, after the event on ${day(quote.eventDate)}.`);
    }
    return found;
  }

  /** Turns this accepted quote into a numbered tax invoice and opens it. The due date is asked here, as an invoice is never edited (INV-01, 1 Jan 2027). */
  issueInvoice(): void {
    if (!this.quote) { return; }
    Swal.fire({
      icon: 'question',
      titleText: `Issue an invoice for ${this.quote.number}?`,
      text: 'The invoice is numbered and cannot be edited afterwards. It can only be cancelled.',
      input: 'date',
      inputLabel: 'Due date (optional)',
      inputAttributes: { min: localDay(), max: lastFollowUpDay() },
      // A date typed by half reads as empty: the invoice would go out without the due date that was meant.
      inputValidator: value => Swal.getInput()?.validity.badInput ? 'Enter the whole date, or leave it empty.' : followUpDayProblem(value),
      showCancelButton: true,
      confirmButtonText: 'Issue invoice',
    }).then(answer => {
      if (!answer.isConfirmed) { return; }
      this.working = true;
      this.billing.issueInvoice(this.quote!.quoteId, answer.value).subscribe({
        next: invoice => {
          this.working = false;
          this.modal.dismissAll();
          this.toast.success('Invoice issued', invoice.number);
          this.router.navigate(['/invoices', invoice.invoiceId]);
        },
        error: () => { this.working = false; this.cdr.markForCheck(); },
      });
    });
  }

  /** Asked first: one click fixed what the customer owes (accepted), or closed the quote (declined). */
  accept(): void {
    if (!this.quote) { return; }
    const total = Number(this.quote.total).toLocaleString('en-IN', { style: 'currency', currency: 'INR' });
    Swal.fire({
      icon: 'question', titleText: `Mark ${this.quote.number} as accepted?`,
      text: `The customer then owes ${total} for this booking, and the quote can no longer be revised.`,
      showCancelButton: true, confirmButtonText: 'Customer accepted', cancelButtonText: 'Not yet',
    }).then(a => { if (a.isConfirmed) { this.move('accept', 'Quote accepted.'); } });
  }

  reject(): void {
    if (!this.quote) { return; }
    Swal.fire({
      icon: 'warning', titleText: `Mark ${this.quote.number} as declined?`,
      text: 'The quote is closed. It can still be revised into a new version afterwards.',
      showCancelButton: true, confirmButtonText: 'Customer declined', cancelButtonText: 'Not yet', customClass: { confirmButton: 'ui-swal-danger' },
    }).then(a => { if (a.isConfirmed) { this.move('reject', 'Quote marked as rejected.'); } });
  }

  private move(action: 'send' | 'accept' | 'reject', message: string): void {
    if (!this.quote) {
      return;
    }
    this.working = true;
    this.billing.moveQuote(this.quote.quoteId, action).subscribe({
      next: () => {
        this.working = false;
        this.toast.success('Done', message);
        this.modal.dismissAll();
        this.load(this.page);
      },
      error: () => this.failed(),
    });
  }

  revise(editor): void {
    if (!this.quote) {
      return;
    }
    this.working = true;
    this.billing.reviseQuote(this.quote.quoteId).subscribe({
      next: detail => {
        this.working = false;
        this.modal.dismissAll();
        this.toast.success('New version', `${detail.number} v${detail.version} is ready to edit.`);
        this.load(this.page);
        this.openDetail(detail, editor);
      },
      error: () => this.failed(),
    });
  }

  discard(): void {
    if (!this.quote) {
      return;
    }
    Swal.fire({ icon: 'warning', title: 'Delete this draft?', text: 'A draft that was never sent can be removed.', showCancelButton: true, confirmButtonText: 'Delete', customClass: { confirmButton: 'ui-swal-danger' } })
      .then(answer => {
        if (answer.isConfirmed && this.quote) {
          this.billing.deleteQuote(this.quote.quoteId).subscribe({
            next: () => { this.modal.dismissAll(); this.toast.success('Deleted', 'Draft removed.'); this.load(1); },
            error: () => this.failed(),
          });
        }
      });
  }

  /**
   * Every call that ends here reports its error through the app-wide dialog (the API's own words, and for a server fault the
   * reference to quote to support). A second dialog here used to replace that one at once with a vaguer message.
   */
  private failed(): void {
    this.working = false;
    this.cdr.markForCheck();
  }
}
