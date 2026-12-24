import { PrototypeSkinService } from 'src/app/shared/services/prototype-skin.service';
import { CommonModule } from '@angular/common';
import { SharedModule } from 'src/app/shared/shared.module';
import { environment } from 'src/environments/environment';
import { inject, ChangeDetectionStrategy, ChangeDetectorRef, Component, OnDestroy, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { PortalOrder, PortalService, PortalView, PublicNotice } from 'src/app/shared/services/portal.service';
import { telHref, waHref } from 'src/app/shared/utils/phone-links';
import { guestErrorText } from 'src/app/shared/utils/api-error';
import { goToFirstMistake } from 'src/app/shared/utils/first-mistake';
import { putCursor } from 'src/app/shared/utils/put-cursor';

declare const Razorpay: any;

/** The forms the customer answers with, by the button that sends each. */
type AnswerForm = 'accept' | 'respond' | 'sign' | 'pay';
type Missing = Partial<Record<'name' | 'agree' | 'message' | 'amount', string>>;

/**
 * The customer's own page, reached only by its private link (no sign-in). Shows the booking, the quote (with acceptance),
 * what has been paid, the issued function sheet, and a Pay box. Money is only counted once the gateway confirms it to the
 * server; this page just starts a payment and then waits for the server to say it arrived.
 */
@Component({
  selector: 'app-portal',
  templateUrl: './portal.component.html',
  styleUrls: ['./portal.component.scss'],
  imports: [CommonModule, SharedModule],
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class PortalComponent implements OnInit, OnDestroy {
  private route = inject(ActivatedRoute);
  private api = inject(PortalService);
  private cdr = inject(ChangeDetectorRef);

  /** Asked for here so the design system is on when a customer opens this page straight from a link (no app shell). */
  readonly skin = inject(PrototypeSkinService);

  token = '';
  view: PortalView | null = null;
  loading = true;
  unavailable = false;
  /** The first load failed for some other reason than a link that is gone (weak signal, busy server): offered again, not
   *  called expired. Every failure said "the link may have expired" (review P-3, 13 Dec 2026). */
  loadFailed = false;

  acceptName = '';
  acceptAgree = false;
  accepting = false;
  acceptError: string | null = null;

  /** G-14: "Not quite right?" — ask for changes or decline. */
  respondKind: 'changes' | 'decline' | null = null;
  respondName = '';
  respondMessage = '';
  responding = false;
  respondError: string | null = null;

  signName = '';
  signAgree = false;
  signing = false;
  signError: string | null = null;

  amount: number | null = null;
  paying = false;
  payError: string | null = null;
  payMessage: string | null = null;
  private poll: any = null;
  /** A payment the gateway took and the bank has not confirmed yet. Pay stays locked meanwhile, across a reload of the tab too:
   *  after the one-minute wait the button came back and invited a second payment (review P-4, 12 Dec 2026). */
  awaitingBank = false;
  /** How long a remembered attempt is still worth checking after a reload; the gateway answers well within this. */
  static readonly AttemptMemoryMs = 30 * 60 * 1000;

  /**
   * The payment this tab last saw confirmed, so its receipt card is still there after a reload: "Thank you" was a line that went with
   * the next refresh, and the customer looked for the receipt among the rows (review, UI improvement 12). Kept for a day.
   */
  lastPaid: { amount: number; at: number } | null = null;
  static readonly PaidMemoryMs = 24 * 60 * 60 * 1000;
  private get paidKey(): string { return `venexa.portal.paid.${this.token}`; }

  private readPaid(): void {
    try {
      const saved = JSON.parse(sessionStorage.getItem(this.paidKey) ?? 'null') as { amount: number; at: number } | null;
      if (saved && typeof saved.amount === 'number' && Date.now() - saved.at < PortalComponent.PaidMemoryMs) { this.lastPaid = saved; return; }
      sessionStorage.removeItem(this.paidKey);
    } catch { /* storage blocked or not ours */ }
    this.lastPaid = null;
  }

  private rememberPaid(amount: number): void {
    this.lastPaid = { amount, at: Date.now() };
    try { sessionStorage.setItem(this.paidKey, JSON.stringify(this.lastPaid)); } catch { /* the card then lasts until a reload */ }
  }

  /** The payment row the receipt card points at: the latest received payment of that amount. */
  get lastPaidRow(): PortalView['money']['payments'][number] | null {
    const paid = this.lastPaid;
    if (!paid || !this.view) { return null; }
    const rows = (this.view.money.payments ?? []).filter(p => !this.isOutgoing(p.kind) && Math.abs(p.amount + (p.tds ?? 0) - paid.amount) < 0.005);
    return rows.sort((a, b) => b.receivedOn.localeCompare(a.receivedOn) || b.paymentId - a.paymentId)[0] ?? null;
  }

  dismissPaid(): void {
    this.lastPaid = null;
    try { sessionStorage.removeItem(this.paidKey); } catch { /* nothing to forget */ }
    putCursor('#pt-payments');   // the button went with the card
  }

  /**
   * Amounts to tap instead of typing (UI improvement 12): what is overdue, the next instalment, the advance asked for, and the whole
   * balance; each only when it is a different figure. The box still takes any other amount.
   */
  get amountChoices(): { key: string; label: string; value: number }[] {
    const v = this.view;
    if (!v || !v.canPay || v.money.balance <= 0) { return []; }
    const round = (n: number) => Math.round(n * 100) / 100;
    const balance = round(v.money.balance);
    const out: { key: string; label: string; value: number }[] = [];
    const add = (key: string, label: string, value: number) => {
      const n = round(value);
      if (n > 0 && n <= balance && !out.some(c => c.value === n)) { out.push({ key, label, value: n }); }
    };
    if (v.money.overdue > 0) { add('overdue', 'What is overdue', v.money.overdue); }
    const next = v.money.plan.find(s => s.state !== 'Paid' && s.unpaid > 0);
    if (next) { add('next', next.label || 'Next instalment', next.unpaid); }
    if (!v.money.plan.length && v.suggestedAmount < balance) { add('advance', 'Advance', v.suggestedAmount); }
    add('all', 'Everything still to pay', balance);
    return out;
  }

  /** The venue's name and contact from its public notice: all an expired link has to go on (review, UI improvement 18). */
  venue: PublicNotice | null = null;
  readonly tel = telHref;
  readonly wa = waHref;

  /** The venue's privacy notice (DPDP). */
  notice: string | null = null;
  changingMessages = false;
  messagesError: string | null = null;

  /** Stop (or restart) WhatsApp updates: withdrawing consent is as easy as giving it. */
  setMessages(on: boolean): void {
    if (this.changingMessages) return;
    this.changingMessages = true;
    this.messagesError = null;
    this.api.setMessages(this.token, on).subscribe({
      next: () => { this.changingMessages = false; if (this.view) this.view.messagesOn = on; this.cdr.markForCheck(); },
      error: e => {
        this.changingMessages = false;
        this.messagesError = guestErrorText(e, 'That did not work. Please try again.');
        this.cdr.markForCheck();
      },
    });
  }

  ngOnInit(): void {
    this.api.privacy().subscribe({ next: n => { this.notice = n.text; this.venue = n; this.cdr.markForCheck(); }, error: () => {} });
    this.token = this.route.snapshot.paramMap.get('token') ?? '';
    // a link cut short (no secret, or one with extra parts) says the page is not available, not the staff sign-in page (P-11)
    if (!this.token) { this.unavailable = true; this.loading = false; return; }
    this.readPaid();
    this.load();
    const pending = this.rememberedAttempt();
    if (pending != null) { this.awaitingBank = true; this.waitForPayment(pending); }
  }

  private get attemptKey(): string { return `venexa.portal.attempt.${this.token}`; }

  private rememberedAttempt(): number | null {
    try {
      const saved = JSON.parse(sessionStorage.getItem(this.attemptKey) ?? 'null') as { attemptId: number; at: number } | null;
      if (saved && Date.now() - saved.at < PortalComponent.AttemptMemoryMs) { return saved.attemptId; }
      sessionStorage.removeItem(this.attemptKey);
    } catch { /* storage blocked or the value is not ours: nothing to resume */ }
    return null;
  }

  private rememberAttempt(attemptId: number | null): void {
    try {
      if (attemptId == null) { sessionStorage.removeItem(this.attemptKey); }
      else if (this.rememberedAttempt() !== attemptId) { sessionStorage.setItem(this.attemptKey, JSON.stringify({ attemptId, at: Date.now() })); }
    } catch { /* storage blocked: the lock then lasts until the tab is reloaded */ }
  }

  ngOnDestroy(): void { this.stopPolling(); }

  /** `cursor`: where the keyboard goes once the page shows what the customer's answer changed. */
  load(cursor?: string): void {
    this.loadFailed = false;
    this.api.view(this.token).subscribe({
      next: v => {
        this.view = v;
        this.loading = false;
        this.amount = v.suggestedAmount;
        this.cdr.markForCheck();
        if (cursor) { putCursor(cursor); }
      },
      // A refresh after accepting, signing or paying that fails once keeps the page as it was: only a first load that fails
      // means the link cannot be used ("This page is not available" replaced a page the customer had just paid on).
      error: e => {
        if (!this.view) {
          if (e?.status === 404 || e?.status === 410) { this.unavailable = true; } else { this.loadFailed = true; }
        }
        this.loading = false;
        this.cdr.markForCheck();
      },
    });
  }

  /** Try again, after a first load that failed. */
  retryLoad(): void {
    this.loading = true;
    this.load();
  }

  // ---- what the customer sees first -------------------------------------------------------------------------------------

  /** What waits for the customer, from the page's own data: a quote to accept, an agreement to sign, money to pay. */
  get actions(): { key: string; title: string; detail: string; target: string; urgent: boolean }[] {
    const v = this.view;
    if (!v) { return []; }
    const out: { key: string; title: string; detail: string; target: string; urgent: boolean }[] = [];
    if (v.quote && !v.quote.acceptedAt && v.quote.canAccept) {
      out.push({ key: 'quote', title: 'Accept your quote', detail: `Quote ${v.quote.number}, valid until ${this.day(v.quote.validUntil)}`, target: 'pt-quote', urgent: false });
    }
    if (v.agreement && v.agreement.status === 'Sent') {
      out.push({ key: 'agreement', title: 'Sign the booking agreement', detail: v.agreement.title, target: 'pt-agreement', urgent: false });
    }
    if (v.canPay && v.money.balance > 0) {
      out.push({ key: 'pay', title: v.money.overdue > 0 ? 'A payment is overdue' : 'Make a payment',
        detail: v.money.overdue > 0 ? `₹${this.money(v.money.overdue)} was due already` : `₹${this.money(v.money.balance)} still to pay`, target: 'pt-pay', urgent: v.money.overdue > 0 });
    } else if (v.money.overdue > 0) {
      out.push({ key: 'overdue', title: 'A payment is overdue', detail: `₹${this.money(v.money.overdue)} was due already. Please contact us to pay.`, target: 'pt-payments', urgent: true });
    }
    return out;
  }

  /** How much of the booking is paid, 0 to 100, for the bar under the next step; null before anything is billed. */
  get paidShare(): number | null {
    const m = this.view?.money;
    if (!m || !(m.billed > 0)) { return null; }
    return Math.max(0, Math.min(100, Math.floor((m.received / m.billed) * 100)));
  }

  /** The parts of this page, for the links at the top (only those that are there). */
  get sections(): { id: string; label: string }[] {
    const v = this.view;
    if (!v) { return []; }
    return [
      { id: 'pt-event', label: 'Event', on: true },
      { id: 'pt-quote', label: 'Quote', on: !!v.quote },
      { id: 'pt-agreement', label: 'Agreement', on: !!v.agreement },
      { id: 'pt-payments', label: 'Payments', on: v.money.billed > 0 || v.money.payments.length > 0 },
      { id: 'pt-sheet', label: 'Function sheet', on: !!v.functionSheet },
      { id: 'pt-details', label: 'Your details', on: true },
    ].filter(x => x.on);
  }

  /** Move to a part of the page (the app's addresses use the # already, so these are buttons, not anchors). */
  go(id: string): void {
    const el = document.getElementById(id);
    if (!el) { return; }
    el.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    el.focus({ preventScroll: true });
  }

  /** Days from today to the event, when it is still to come. */
  get daysToGo(): number | null {
    const d = this.view?.event.eventDate;
    if (!d) { return null; }
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const n = Math.round((new Date(d.slice(0, 10) + 'T00:00:00').getTime() - today.getTime()) / 864e5);
    return n >= 0 ? n : null;
  }

  /** A tone for the booking's status words (the API sends them in the customer's language). */
  get statusTone(): string {
    const s = (this.view?.event.status ?? '').toLowerCase();
    // "Not going ahead" is how the API says Lost to a customer; it showed as a blue "open" badge (review P-7)
    return /cancel|lost|declin|not going ahead/.test(s) ? 'lost' : /confirm/.test(s) ? 'confirmed' : /hold|held|tentative|reserv/.test(s) ? 'tentative' : 'open';
  }

  /** A payment row in the customer's words (review P-8): "DepositRefund" read as staff shorthand. */
  paymentLabel(kind: string): string {
    return kind === 'Deposit' ? 'Security deposit' : kind === 'DepositRefund' ? 'Deposit returned' : kind === 'Refund' ? 'Refund' : 'Payment';
  }

  /** Money that went back to the customer, shown with a minus. */
  isOutgoing(kind: string): boolean { return kind === 'Refund' || kind === 'DepositRefund'; }

  planTone(state: string): string {
    return state === 'Paid' ? 'confirmed' : state === 'Overdue' ? 'lost' : 'open';
  }

  private money(v: number): string { return v.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  private day(d: string): string { return new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }); }

  /** The forms whose button was pressed while something was missing: from then on each says what, until it is right. */
  private readonly tried = new Set<AnswerForm>();

  /**
   * Why a field is wrong, once its button was pressed. The buttons were grey until everything was filled in and never said what was
   * missing, to people who see this page once and without any help (UI-20, 24 Dec 2026).
   */
  wrong(form: AnswerForm): Missing { return this.tried.has(form) ? this.missing(form) : {}; }

  /** What a form still needs, as the API checks it. */
  private missing(form: AnswerForm): Missing {
    const out: Missing = {};
    const name = { accept: this.acceptName, respond: this.respondName, sign: this.signName, pay: null }[form];
    if (name !== null && name.trim().length < 2) { out.name = 'Type your full name.'; }
    if (form === 'accept' && !this.acceptAgree) { out.agree = 'Tick the box to accept the quote.'; }
    if (form === 'sign' && !this.signAgree) { out.agree = 'Tick the box to sign the agreement.'; }
    if (form === 'respond' && this.respondKind === 'changes' && !this.respondMessage.trim()) { out.message = 'Tell us what you would like changed.'; }
    if (form === 'pay') {
      const balance = this.view?.money.balance ?? 0;
      if (this.amount == null) { out.amount = 'Enter the amount to pay.'; }
      else if (this.amount < 1) { out.amount = 'Enter an amount of at least ₹1.'; }
      else if (this.amount > balance) { out.amount = `That is more than the ₹${this.money(balance)} still to pay.`; }
      else if (Math.round(this.amount * 100) / 100 !== this.amount) { out.amount = 'Use at most 2 digits after the point, like 100.50.'; }
    }
    return out;
  }

  /** The button was pressed: true when the form can be sent; otherwise it says what is missing and goes to the first of it. */
  private complete(form: AnswerForm, place: string): boolean {
    if (Object.keys(this.missing(form)).length === 0) { this.tried.delete(form); return true; }
    this.tried.add(form);
    goToFirstMistake(document.getElementById(place) ?? undefined);
    return false;
  }

  /** The venue's logo, served by the API (anonymous, like this page); null when there is none. */
  get logoUrl(): string | null {
    return this.view?.logoVersion ? `${environment.backendAPIURL}/public/logo?v=${encodeURIComponent(this.view.logoVersion)}` : null;
  }

  get dateText(): string {
    const e = this.view?.event;
    if (!e?.eventDate) { return ''; }
    const fmt = (d: string) => new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
    if (!e.eventEndDate || e.eventEndDate.slice(0, 10) === e.eventDate.slice(0, 10)) { return fmt(e.eventDate); }
    return `${fmt(e.eventDate)} to ${fmt(e.eventEndDate)}`;
  }

  /**
   * The venue's cancellation policy in plain words, shown beside Pay now (review GL-15): the pay step said nothing about what a
   * cancellation keeps. A step keeps its percentage when the booking is cancelled at least that many days ahead; later than every
   * step keeps everything (CancellationPolicy.PercentFor).
   */
  get cancellationLines(): string[] {
    const bands = [...(this.view?.cancellation ?? [])].sort((a, b) => b.daysBefore - a.daysBefore);
    const kept = (p: number) => p <= 0 ? 'nothing is kept' : p >= 100 ? 'the full value is kept' : `${p}% of the booking value is kept`;
    const lines = bands.map((b, i) => {
      if (b.daysBefore > 0) return `Cancelled ${b.daysBefore} or more days before: ${kept(b.chargePercent)}`;
      return i > 0 ? `Cancelled later than that, up to the event day: ${kept(b.chargePercent)}` : `Cancelled up to the event day: ${kept(b.chargePercent)}`;
    });
    const last = bands[bands.length - 1];
    if (last && last.daysBefore > 0) lines.push(`Cancelled less than ${last.daysBefore} days before: the full value is kept`);
    return lines;
  }

  /** No payment is on its way. What is wrong with the amount is said when Pay now is pressed. */
  get canStartPayment(): boolean {
    return !!this.view && !this.paying && !this.awaitingBank;
  }

  accept(): void {
    if (!this.view?.quote || this.accepting) { return; }
    this.acceptError = null;
    if (!this.complete('accept', 'ptAcceptForm')) { return; }
    this.accepting = true;
    this.api.accept(this.token, this.view.quote.quoteId, this.acceptName.trim()).subscribe({
      next: () => { this.accepting = false; this.load('#ptQuoteAnswer'); },
      error: e => { this.accepting = false; this.acceptError = guestErrorText(e, 'We could not record your acceptance. Please try again.'); this.cdr.markForCheck(); },
    });
  }

  openRespond(kind: 'changes' | 'decline'): void {
    this.respondKind = kind;
    this.respondError = null;
    this.tried.delete('respond');
    if (!this.respondName && this.acceptName) { this.respondName = this.acceptName; }
    putCursor('#ptRespondMessage');
  }

  /** Back: to the button that opened the form. */
  closeRespond(): void {
    if (this.responding) { return; }
    putCursor(this.respondKind === 'decline' ? '#ptDecline' : '#ptAskChanges');
    this.respondKind = null;
  }

  respond(): void {
    const q = this.view?.quote;
    if (!q || !this.respondKind || this.responding) { return; }
    this.respondError = null;
    if (!this.complete('respond', 'ptRespondForm')) { return; }
    this.responding = true;
    this.api.respond(this.token, q.quoteId, this.respondKind, this.respondName.trim(), this.respondMessage.trim()).subscribe({
      next: () => { this.responding = false; this.respondKind = null; this.respondMessage = ''; this.load('#ptQuoteAnswer'); },
      error: e => { this.responding = false; this.respondError = guestErrorText(e, 'We could not send your answer. Please try again.'); this.cdr.markForCheck(); },
    });
  }

  /** G-40: Add to calendar. */
  get calendarUrl(): string { return this.api.calendarUrl(this.token); }

  pdf(kind: 'quote' | 'invoice' | 'receipt' | 'agreement' | 'creditnote', id: number): string {
    return this.api.pdfUrl(this.token, kind, id);
  }

  sign(): void {
    const agreement = this.view?.agreement;
    if (!agreement || agreement.status !== 'Sent' || this.signing) { return; }
    this.signError = null;
    if (!this.complete('sign', 'ptSignForm')) { return; }
    this.signing = true;
    this.api.sign(this.token, agreement.agreementId, this.signName.trim()).subscribe({
      next: () => { this.signing = false; this.load('#ptSignAnswer'); },
      error: e => { this.signing = false; this.signError = guestErrorText(e, 'We could not record your signature. Please try again.'); this.cdr.markForCheck(); },
    });
  }

  pay(): void {
    if (!this.canStartPayment) { return; }
    this.payError = null;
    this.payMessage = null;
    if (!this.complete('pay', 'pt-pay')) { return; }
    this.paying = true;
    this.api.pay(this.token, this.amount!).subscribe({
      next: order => this.checkout(order),
      error: e => { this.paying = false; this.payError = guestErrorText(e, 'We could not start the payment. Please try again.'); this.cdr.markForCheck(); },
    });
  }

  private checkout(order: PortalOrder): void {
    if (order.gateway === 'simulated') {
      // Development only: no money moves. Behaves like the gateway telling the server the payment arrived.
      this.api.simulate(this.token, order.attemptId).subscribe({
        next: () => this.waitForPayment(order.attemptId),
        error: e => { this.paying = false; this.payError = guestErrorText(e, 'The test payment failed.'); this.cdr.markForCheck(); },
      });
      return;
    }
    this.loadRazorpay().then(() => {
      const box = new Razorpay({
        key: order.keyId,
        order_id: order.orderId,
        amount: order.amountPaise,
        currency: order.currency,
        name: order.business,
        prefill: { name: order.customerName ?? '', contact: order.customerPhone ?? '' },
        handler: () => this.waitForPayment(order.attemptId),
        modal: { ondismiss: () => { this.paying = false; this.cdr.markForCheck(); } },
      });
      box.open();
    }).catch(() => {
      this.paying = false;
      this.payError = 'The payment window could not be opened. Please check your connection and try again.';
      this.cdr.markForCheck();
    });
  }

  private loadRazorpay(): Promise<void> {
    if (typeof Razorpay !== 'undefined') { return Promise.resolve(); }
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'https://checkout.razorpay.com/v1/checkout.js';
      s.onload = () => resolve();
      s.onerror = () => reject();
      document.body.appendChild(s);
    });
  }

  /** The gateway tells our server, not this page, that money arrived; so ask the server until it has heard (about a minute). */
  private waitForPayment(attemptId: number): void {
    this.payMessage = 'Confirming your payment…';
    this.awaitingBank = true;
    this.rememberAttempt(attemptId);
    this.cdr.markForCheck();
    let tries = 0;
    this.stopPolling();
    const check = () => {
      tries++;
      this.api.attempt(this.token, attemptId).subscribe({
        next: a => {
          if (a.status === 'Paid') {
            this.stopPolling();
            const paidHere = this.paying;   // not an earlier payment, asked about again after a reload
            this.paying = false;
            this.awaitingBank = false;
            this.rememberAttempt(null);
            this.payMessage = null;
            this.rememberPaid(a.amount ?? this.amount ?? 0);
            this.load(paidHere ? '#ptPaid' : undefined);
          } else if (a.status === 'Failed') {
            this.stopPolling();
            this.paying = false;
            this.awaitingBank = false;
            this.rememberAttempt(null);
            this.payMessage = null;
            this.payError = 'The payment did not go through. You have not been charged; please try again.';
            this.cdr.markForCheck();
          } else if (tries >= 20) {
            this.stopPolling();
            this.paying = false;
            this.payMessage = 'We have not heard back from the bank yet. If money was taken it will show here shortly; no need to pay again. Payment stays paused on this page until the bank answers: reload the page in a few minutes to check.';
            this.cdr.markForCheck();
          }
        },
        error: () => {
          if (tries >= 20) {
            this.stopPolling();
            this.paying = false;
            this.payMessage = 'We have not heard back from the bank yet. If money was taken it will show here shortly; no need to pay again. Payment stays paused on this page until the bank answers: reload the page in a few minutes to check.';
            this.cdr.markForCheck();
          }
        },
      });
    };
    this.poll = setInterval(check, 3000);
    check();
  }

  private stopPolling(): void {
    if (this.poll) { clearInterval(this.poll); this.poll = null; }
  }
}
