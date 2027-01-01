import { ChangeDetectionStrategy, ChangeDetectorRef, Component, Input, OnInit, TemplateRef, inject } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { forkJoin, of } from 'rxjs';
import { ModalRef, ModalService } from 'src/app/shared/services/modal.service';
import { PaymentMode, PaymentsService } from 'src/app/shared/services/payments.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import { EventCosts, TdsSectionOption, VendorAdvanceRow, VendorBillRow, VendorPaymentRow, VendorRow, VendorsService } from 'src/app/shared/services/vendors.service';
import { apiErrorText } from 'src/app/shared/utils/api-error';
import { localDay } from 'src/app/shared/utils/local-day';
import { newRequestId } from 'src/app/shared/utils/request-id';
import { goToFirstMistake } from 'src/app/shared/utils/first-mistake';

interface BillForm { vendorId: number | null; category: string; billNumber: string; billDate: string; taxable: number | null; gst: number | null; roundOff: number | null; description: string; requestId: string; }
interface PayForm { bill: VendorBillRow; paidOn: string; amount: number | null; section: number | null; tdsAmount: number | null; paymentModeId: number | null; reference: string; requestId: string; }
/** What is being undone, so the window can say which one it is: `on` is the bill's own date, or the day the money was paid. */
interface UndoForm { kind: 'bill' | 'payment'; id: number; vendorName: string; amount: number; on: string; billNumber: string | null; reason: string; }
/** `amount` is the whole advance, before the TDS is kept back from it: the vendor receives the rest (VEN-02, 1 Jan 2027). */
interface AdvanceForm { vendorId: number | null; paidOn: string; amount: number | null; section: number | null; tdsAmount: number | null; paymentModeId: number | null; reference: string; requestId: string; }
/** The fields of a form that are wrong, each with what to do about it. */
type Wrong = Partial<Record<'vendor' | 'billNumber' | 'billDate' | 'taxable' | 'gst' | 'roundOff' | 'paidOn' | 'amount' | 'mode' | 'section' | 'tds' | 'reason', string>>;
interface ApplyForm { paymentId: number; vendorId: number; billId: number | null; }

/**
 * A booking's vendors: their bills (the event's cost before GST), what was paid against each with the TDS kept back, advances paid
 * before a bill came (counted against the bill once it is recorded), and the margin left from the booking's income. Recording needs
 * vendors.manage; the API checks every amount.
 *
 * Paying a bill, cancelling one and reversing a payment open in a dialog (UI-01, 23 Dec 2026): the payment form used to open inside
 * the table, which is wider than its card, so part of it was cut off, and the reason box opened below the screen. Adding a bill and
 * paying an advance do too (UI-12): they gave one message for all fields, under the form, and marked none of them.
 */
@Component({
  selector: 'app-event-vendor-costs',
  templateUrl: './event-vendor-costs.component.html',
  styleUrls: ['./event-vendor-costs.component.scss'],
  imports: [DatePipe, DecimalPipe, FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EventVendorCostsComponent implements OnInit {
  @Input({ required: true }) eventId!: number;
  /** vendors.manage: record bills, pay them, cancel and reverse. */
  @Input() canManage = false;

  private readonly vendorsApi = inject(VendorsService);
  private readonly payments = inject(PaymentsService);
  private readonly toast = inject(ToastService);
  private readonly modal = inject(ModalService);
  private readonly cdr = inject(ChangeDetectorRef);

  costs: EventCosts | null = null;
  failed = false;
  vendors: VendorRow[] = [];
  categories: string[] = [];
  sections: TdsSectionOption[] = [];
  modes: PaymentMode[] = [];

  bill: BillForm | null = null;
  pay: PayForm | null = null;
  undo: UndoForm | null = null;
  advance: AdvanceForm | null = null;
  applying: ApplyForm | null = null;
  saving = false;
  error: string | null = null;
  /** Save was pressed on the open form: from then on each field that is wrong says so, until it is put right. */
  private tried = false;
  private dialog: ModalRef | null = null;

  ngOnInit(): void {
    this.load();
    if (this.canManage) {
      forkJoin([this.vendorsApi.options(), this.vendorsApi.list(), this.payments.modes()]).subscribe({
        next: ([options, vendors, modes]) => {
          this.categories = options.categories;
          this.sections = options.tdsSections;
          this.vendors = vendors;
          this.modes = modes.filter(m => m.isActive);
          this.cdr.markForCheck();
        },
        error: () => { this.canManage = false; this.cdr.markForCheck(); },
      });
    }
  }

  load(): void {
    this.vendorsApi.forEvent(this.eventId).subscribe({
      next: costs => { this.costs = costs; this.failed = false; this.cdr.markForCheck(); },
      error: () => { this.failed = true; this.cdr.markForCheck(); },
    });
  }

  get live(): VendorBillRow[] { return this.costs?.bills.filter(b => b.status === 'Recorded') ?? []; }
  get cancelled(): VendorBillRow[] { return this.costs?.bills.filter(b => b.status === 'Cancelled') ?? []; }
  hasPayments(b: VendorBillRow): boolean { return b.payments.some(p => p.status === 'Recorded'); }
  get liveAdvances(): VendorAdvanceRow[] { return this.costs?.advances.filter(a => a.payment.status === 'Recorded') ?? []; }
  get reversedAdvances(): VendorAdvanceRow[] { return this.costs?.advances.filter(a => a.payment.status === 'Reversed') ?? []; }

  /** The bills an advance may go against: the same vendor's live bills on this booking with something still owed. */
  billsFor(vendorId: number): VendorBillRow[] { return this.live.filter(b => b.vendorId === vendorId && b.due > 0); }

  // ---- add a bill -------------------------------------------------------------------------------------------------

  openBill(dialog: TemplateRef<unknown>): void {
    this.closeForms();
    this.bill = { vendorId: null, category: '', billNumber: '', billDate: localDay(), taxable: null, gst: null, roundOff: null, description: '', requestId: newRequestId() };
    this.show(dialog);
  }

  vendorChosen(): void {
    const vendor = this.vendors.find(v => v.vendorId === this.bill?.vendorId);
    if (this.bill && vendor) {
      this.bill.category = vendor.category;
      if (!vendor.gstin) { this.bill.gst = 0; }
    }
  }

  get chosenVendor(): VendorRow | undefined { return this.vendors.find(v => v.vendorId === this.bill?.vendorId); }

  get billTotal(): number {
    const b = this.bill;
    return b ? round2((b.taxable ?? 0) + (b.gst ?? 0) + (b.roundOff ?? 0)) : 0;
  }

  saveBill(): void {
    const b = this.bill;
    if (!b || this.saving) { return; }
    this.error = null;
    if (this.anyWrong() || !b.vendorId || !b.taxable) { return; }
    this.saving = true;
    this.vendorsApi.addBill({
      eventsId: this.eventId, vendorId: b.vendorId, category: b.category || null, billNumber: b.billNumber.trim(), billDate: b.billDate,
      description: b.description.trim() || null, taxable: b.taxable, gst: b.gst ?? 0, roundOff: b.roundOff ?? 0, requestId: b.requestId,
    }).subscribe({
      next: () => this.done('Bill recorded'),
      error: e => this.failedSave(e, 'The bill could not be recorded.'),
    });
  }

  // ---- pay a bill -------------------------------------------------------------------------------------------------

  openPay(b: VendorBillRow, dialog: TemplateRef<unknown>): void {
    this.closeForms();
    this.pay = { bill: b, paidOn: localDay(), amount: b.due, section: null, tdsAmount: 0, paymentModeId: this.modes[0]?.paymentModeId ?? null, reference: '', requestId: newRequestId() };
    this.show(dialog);
  }

  /** No PAN, or an inoperative one: section 206AA. Undefined: no vendor chosen yet. */
  private static noPan(pan: string | null, inoperative?: boolean): boolean { return !pan || !!inoperative; }

  /** Why 20% is filled in, for the help under the TDS. */
  noPanWords(pan: string | null, inoperative?: boolean): string {
    return EventVendorCostsComponent.noPan(pan, inoperative)
      ? `The vendor ${pan ? 'has an inoperative PAN' : 'has no PAN'}: section 206AA asks for 20%, or the section's own rate if that is higher.` : '';
  }

  /** The rate to fill in: the section's usual one; with no usable PAN 20%, or the usual one if that is higher (VEN-04, 1 Jan 2027). */
  private rateFor(section: number | null, noPan: boolean): number | null {
    if (section === null) { return null; }
    const usual = this.sections[section]?.rate ?? null;
    return noPan ? Math.max(20, usual ?? 0) : usual;
  }

  private billRate(p: PayForm): number | null { return this.rateFor(p.section, EventVendorCostsComponent.noPan(p.bill.vendorPan, p.bill.panInoperative)); }

  /**
   * A section chosen: the TDS it asks for on the bill's value before GST, less what earlier payments already kept back, and the
   * payment is what is left of the bill. Both stay editable: the rate is the usual one, not always the right one.
   */
  sectionChosen(b: VendorBillRow): void {
    const p = this.pay;
    if (!p) { return; }
    const rate = this.billRate(p);
    p.tdsAmount = rate === null ? (p.section === null ? 0 : null) : Math.min(Math.max(Math.round(b.taxable * rate / 100) - b.tds, 0), b.due);
    p.amount = round2(b.due - (p.tdsAmount ?? 0));
  }

  savePay(): void {
    const p = this.pay;
    if (!p || this.saving) { return; }
    const tds = p.tdsAmount ?? 0;
    const section = p.section !== null ? this.sections[p.section] : null;
    this.error = null;
    if (this.anyWrong()) { return; }
    this.saving = true;
    this.vendorsApi.pay(p.bill.vendorBillId, {
      paidOn: p.paidOn || null, amount: p.amount ?? 0, tdsAmount: tds, tdsSection: section?.code ?? null, tdsRate: this.billRate(p),
      paymentModeId: p.paymentModeId, reference: p.reference.trim() || null, requestId: p.requestId,
    }).subscribe({
      next: () => this.done('Payment recorded'),
      error: e => this.failedSave(e, 'The payment could not be recorded.'),
    });
  }

  // ---- an advance before the bill ---------------------------------------------------------------------------------

  openAdvance(dialog: TemplateRef<unknown>): void {
    this.closeForms();
    this.advance = { vendorId: null, paidOn: localDay(), amount: null, section: null, tdsAmount: 0, paymentModeId: this.modes[0]?.paymentModeId ?? null, reference: '', requestId: newRequestId() };
    this.show(dialog);
  }

  get advanceVendor(): VendorRow | undefined { return this.vendors.find(v => v.vendorId === this.advance?.vendorId); }

  private advanceRate(a: AdvanceForm): number | null {
    const vendor = this.advanceVendor;
    return this.rateFor(a.section, !!vendor && EventVendorCostsComponent.noPan(vendor.pan, vendor.panInoperative));
  }

  /**
   * The TDS of an advance: there is no bill yet, so it is on the whole advance. Worked out again whenever the total, the section or the
   * vendor changes; it used to follow only the section, so one chosen before the amount was saved with no TDS and nobody was told
   * (VEN-02). It stays editable. A section with no usual rate keeps what was typed while only the total changes.
   */
  advanceTds(onlyTotal = false): void {
    const a = this.advance;
    if (!a) { return; }
    const rate = this.advanceRate(a);
    if (rate !== null) { a.tdsAmount = Math.round((a.amount ?? 0) * rate / 100); }
    else if (a.section === null) { a.tdsAmount = 0; }
    else if (!onlyTotal) { a.tdsAmount = null; }
  }

  /** What is paid out: the advance less the TDS. */
  get advanceReceives(): number { return round2((this.advance?.amount ?? 0) - (this.advance?.tdsAmount ?? 0)); }

  saveAdvance(): void {
    const a = this.advance;
    if (!a || this.saving) { return; }
    const tds = a.tdsAmount ?? 0;
    this.error = null;
    if (this.anyWrong() || !a.vendorId) { return; }
    const section = a.section !== null ? this.sections[a.section] : null;
    this.saving = true;
    this.vendorsApi.payAdvance({
      eventsId: this.eventId, vendorId: a.vendorId, paidOn: a.paidOn || null, amount: this.advanceReceives, tdsAmount: tds, tdsSection: section?.code ?? null,
      tdsRate: this.advanceRate(a), paymentModeId: a.paymentModeId, reference: a.reference.trim() || null, requestId: a.requestId,
    }).subscribe({
      next: () => this.done('Advance recorded'),
      error: e => this.failedSave(e, 'The advance could not be recorded.'),
    });
  }

  openApply(a: VendorAdvanceRow): void {
    this.closeForms();
    const bills = this.billsFor(a.vendorId);
    this.applying = { paymentId: a.payment.vendorPaymentId, vendorId: a.vendorId, billId: bills.length === 1 ? bills[0].vendorBillId : null };
  }

  saveApply(): void {
    const f = this.applying;
    if (!f || this.saving) { return; }
    if (!f.billId) {
      this.error = 'Choose the bill.';
      return;
    }
    this.saving = true;
    this.error = null;
    this.vendorsApi.applyAdvance(f.paymentId, f.billId).subscribe({
      next: () => this.done('Advance counted against the bill'),
      error: e => this.failedSave(e, 'The advance could not be counted against that bill.'),
    });
  }

  /** An advance counted against the wrong bill goes back to being an advance; nothing is undone in the books. */
  unapply(paymentId: number): void {
    if (this.saving) { return; }
    this.closeForms();
    this.saving = true;
    this.vendorsApi.unapplyAdvance(paymentId).subscribe({
      next: () => this.done('Moved back to advances'),
      error: e => { this.failedSave(e, 'That could not be done.'); this.toast.error(this.error ?? 'That could not be done.'); },
    });
  }

  // ---- cancel a bill or reverse a payment -------------------------------------------------------------------------

  openCancelBill(b: VendorBillRow, dialog: TemplateRef<unknown>): void {
    this.closeForms();
    this.undo = { kind: 'bill', id: b.vendorBillId, vendorName: b.vendorName, amount: b.total, on: b.billDate, billNumber: b.billNumber, reason: '' };
    this.show(dialog);
  }

  openReverse(p: VendorPaymentRow, vendorName: string, dialog: TemplateRef<unknown>): void {
    this.closeForms();
    this.undo = { kind: 'payment', id: p.vendorPaymentId, vendorName, amount: p.amount + p.tdsAmount, on: p.paidOn, billNumber: null, reason: '' };
    this.show(dialog);
  }

  saveUndo(): void {
    const u = this.undo;
    if (!u || this.saving) { return; }
    this.error = null;
    if (this.anyWrong()) { return; }
    this.saving = true;
    const call = u.kind === 'bill' ? this.vendorsApi.cancelBill(u.id, u.reason.trim()) : this.vendorsApi.reversePayment(u.id, u.reason.trim());
    call.subscribe({
      next: () => this.done(u.kind === 'bill' ? 'Bill cancelled' : 'Payment reversed'),
      error: e => this.failedSave(e, 'That could not be done.'),
    });
  }

  closeForms(): void {
    const open = this.dialog;
    this.dialog = null;
    this.bill = null;
    this.pay = null;
    this.undo = null;
    this.advance = null;
    this.applying = null;
    this.error = null;
    this.tried = false;
    open?.close();
  }

  /** Opens one of the forms; once something is typed, closing it asks first. */
  private show(dialog: TemplateRef<unknown>): void {
    const ref = this.modal.open(dialog, { size: 'md', watchInputs: true });
    this.dialog = ref;
    ref.closed.subscribe(() => {
      if (this.dialog === ref) { this.closeForms(); this.cdr.markForCheck(); }
    });
  }

  // ---- what is wrong in the open form -----------------------------------------------------------------------------

  /** Every field to put right, once Save was pressed. The API checks all of it again. */
  get wrong(): Wrong {
    if (!this.tried) { return {}; }
    if (this.bill) { return this.wrongInBill(this.bill); }
    if (this.pay) { return this.wrongInMoney(this.pay); }
    if (this.advance) { return { vendor: this.advance.vendorId ? undefined : 'Choose the vendor.', ...this.wrongInMoney(this.advance) }; }
    return this.undo && !this.undo.reason.trim() ? { reason: 'Give the reason.' } : {};
  }

  private wrongInBill(b: BillForm): Wrong {
    const wrong: Wrong = {};
    const today = localDay();
    if (!b.vendorId) { wrong.vendor = 'Choose the vendor.'; }
    if (!b.billNumber.trim()) { wrong.billNumber = 'Give the bill number, or write "none" if it has none.'; }
    // a cleared date box sent "", which the API could not read (review N-FE-30 to N-FE-37)
    if (!b.billDate) { wrong.billDate = 'Give the date on the bill.'; }
    else if (b.billDate > today) { wrong.billDate = 'The bill date cannot be in the future.'; }
    else if (b.billDate < threeYearsAgo()) { wrong.billDate = 'This is more than three years ago.'; }
    if (!b.taxable || b.taxable < 0) { wrong.taxable = 'Give the value before GST.'; }
    else if (!inPaise(b.taxable)) { wrong.taxable = 'Use at most two decimals.'; }
    if ((b.gst ?? 0) < 0) { wrong.gst = 'The GST cannot be less than 0.'; }
    else if (!inPaise(b.gst)) { wrong.gst = 'Use at most two decimals.'; }
    else if (!wrong.taxable && (b.gst ?? 0) > round2((b.taxable ?? 0) * 0.4)) { wrong.gst = 'More than 40% of the value before GST: check both amounts.'; }
    if (Math.abs(b.roundOff ?? 0) >= 1 || !inPaise(b.roundOff)) { wrong.roundOff = 'Less than one rupee, up or down.'; }
    return wrong;
  }

  /** The same for a bill's payment and an advance. */
  private wrongInMoney(f: PayForm | AdvanceForm): Wrong {
    const tds = f.tdsAmount ?? 0;
    const advance = f === this.advance;
    return {
      // the API's own rules, said at the box instead of at the foot of the window (VEN-11, 1 Jan 2027)
      paidOn: !f.paidOn ? 'Choose the day it was paid.' : f.paidOn > localDay() ? 'The date paid cannot be in the future.'
        : f.paidOn < threeYearsAgo() ? 'This is more than three years ago.' : undefined,
      amount: advance && (f.amount ?? 0) <= 0 ? 'Enter the total of the advance.'
        : (f.amount ?? 0) < 0 || (f.amount ?? 0) + tds <= 0 ? 'Enter the amount paid.' : !inPaise(f.amount) ? 'Use at most two decimals.' : undefined,
      mode: f.paymentModeId ? undefined : 'Choose how it was paid.',
      section: tds > 0 && (f.section === null || !this.sections[f.section]) ? 'Choose the section the TDS is deducted under.' : undefined,
      // a section without TDS was saved as no TDS at all (VEN-02)
      tds: f.section === null ? undefined : tds <= 0 ? 'Enter the TDS kept back, or choose "No TDS".' : !inPaise(tds) ? 'Use at most two decimals.'
        : advance && tds > (f.amount ?? 0) ? 'More than the advance itself.' : undefined,
    };
  }

  /** Save was pressed: whether something is wrong; if so the cursor goes to the first field to put right. */
  private anyWrong(): boolean {
    this.tried = true;
    if (!Object.values(this.wrong).some(Boolean)) { return false; }
    goToFirstMistake();
    return true;
  }

  private done(title: string): void {
    this.saving = false;
    this.closeForms();
    this.toast.success(title);
    this.load();
    // The vendor list's "owed" changed too; refresh it for the next bill.
    (this.canManage ? this.vendorsApi.list() : of(this.vendors)).subscribe(v => { this.vendors = v; this.cdr.markForCheck(); });
  }

  private failedSave(e: unknown, fallback: string): void {
    this.saving = false;
    this.error = apiErrorText(e, fallback);
    this.cdr.markForCheck();
    // the reason is at the end of the form, which on a phone held sideways is longer than the screen
    setTimeout(() => document.querySelector('.evc-dialog .ui-note.ui-danger')?.scrollIntoView({ block: 'nearest' }));
  }
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function threeYearsAgo(): string {
  const today = localDay();
  return `${Number(today.slice(0, 4)) - 3}${today.slice(4)}`;
}

/** Whole paise: nothing after the second decimal. */
function inPaise(value: number | null): boolean {
  return value === null || Math.abs(value - round2(value)) < 1e-9;
}
