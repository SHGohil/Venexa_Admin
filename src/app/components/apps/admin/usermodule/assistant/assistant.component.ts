import { ChangeDetectionStrategy, ChangeDetectorRef, Component, DestroyRef, ElementRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { Subject, debounceTime, distinctUntilChanged } from 'rxjs';
import { AssistFindRow, AssistHistoryRow, AssistService, AssistStatus, AttentionRow, NextStep, QuoteSuggestion, ReplySuggestion, SummarySuggestion } from 'src/app/shared/services/assist.service';
import { BillingService } from 'src/app/shared/services/billing.service';
import { FollowUpsService, FollowUpType } from 'src/app/shared/services/follow-ups.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import { apiErrorText } from 'src/app/shared/utils/api-error';
import { Latest } from 'src/app/shared/utils/latest';
import { localDay } from 'src/app/shared/utils/local-day';
import { afterEventNote, followUpDayProblem, lastFollowUpDay } from 'src/app/shared/utils/follow-up-day';

function dayIn(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return localDay(d);
}
/** The checks here can name several things at once, so a longer message is allowed. */
const errorText = (e: unknown, fallback: string): string => apiErrorText(e, fallback, 1000);

interface StepRow extends NextStep { dueDate: string; made: boolean; busy: boolean; dateError?: string; }
type Tab = 'summary' | 'reply' | 'quote' | 'history';

/**
 * The sales assistant. It only suggests: every answer is shown to be edited, used or dismissed, and what is decided is recorded.
 * Nothing changes in a booking until the person makes the follow-up or the draft quote with the normal buttons here.
 */
import { ClientPage } from 'src/app/shared/components/pager/pager.component';
@Component({
  selector: 'app-assistant',
  templateUrl: './assistant.component.html',
  styleUrls: ['./assistant.component.scss'],
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class AssistantComponent implements OnInit {
  private api = inject(AssistService);
  private billing = inject(BillingService);
  private followUps = inject(FollowUpsService);
  private toast = inject(ToastService);
  private route = inject(ActivatedRoute);
  private cdr = inject(ChangeDetectorRef);
  private host: HTMLElement = inject(ElementRef).nativeElement;
  perm = inject(PermissionService);

  /** Page of the earlier suggestions on screen (rows per page is chosen under the list). */
  hpg = new ClientPage();
  /** Page of the bookings needing attention on screen (rows per page is chosen under the list). */
  pg = new ClientPage();
  status: AssistStatus | null = null;
  attention: AttentionRow[] = [];
  loadingAttention = true;

  term = '';
  choices: AssistFindRow[] = [];
  selected: { eventsId: number; guestName: string | null; eventDate?: string | null } | null = null;
  tab: Tab = 'summary';

  busy = false;
  error: string | null = null;

  summary: SummarySuggestion | null = null;
  steps: StepRow[] = [];
  reply: ReplySuggestion | null = null;
  replyText = '';
  tone = 'friendly';
  goal = '';
  quote: QuoteSuggestion | null = null;
  quoteMade: { number: string } | null = null;
  history: AssistHistoryRow[] = [];

  private readonly typed$ = new Subject<string>();
  private readonly destroyRef = inject(DestroyRef);

  constructor() {
    this.typed$.pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef)).subscribe(t => this.find(t));
    this.destroyRef.onDestroy(() => this.search.stop());
  }

  ngOnInit(): void {
    this.api.status().subscribe({
      next: s => { this.status = s; this.cdr.markForCheck(); },
      error: () => { this.statusFailed = true; this.cdr.markForCheck(); },
    });
    this.loadAttention();
    const id = Number(this.route.snapshot.paramMap.get('id'));
    if (id) { this.choose({ eventsId: id, guestName: null }); this.showAgain = this.loadingAttention; }
  }

  /** Whether the assistant is on could not be found out: the Ask buttons stay off, and the page says why. */
  statusFailed = false;
  /** The attention list could not be loaded (it showed "Nothing is slipping" instead). */
  attentionFailed = false;
  /** The History tab is loading, or could not be loaded (it showed "Nothing asked yet" for both). */
  loadingHistory = false;
  historyFailed = false;

  loadAttention(): void {
    this.loadingAttention = true;
    this.attentionFailed = false;
    this.api.attention().subscribe({
      next: a => { this.attention = a; this.loadingAttention = false; this.cdr.markForCheck(); this.listDrawn(); },
      error: () => { this.attention = []; this.attentionFailed = true; this.loadingAttention = false; this.cdr.markForCheck(); this.listDrawn(); },
    });
  }

  get canAsk(): boolean { return !!this.status?.enabled && !!this.status?.ready; }

  // ---- choosing a booking -------------------------------------------------------------------------------------------

  /** The answer for what was typed last. */
  private readonly search = new Latest();
  private searching = false;
  /** What the list (or "No booking matches") is the answer for; null while nothing was asked. */
  private answeredFor: string | null = null;
  searchFailed = '';

  /** Nothing was found, or the search did not work: both used to show nothing at all (AST-02). */
  get noMatch(): boolean { return !this.searching && !this.choices.length && this.answeredFor !== null && this.answeredFor === this.term.trim(); }

  onTerm(term: string): void { this.term = term; this.typed$.next(term); }

  private find(term: string): void {
    const asked = term.trim();
    this.searchFailed = '';
    if (asked.length < 2) { this.search.stop(); this.choices = []; this.searching = false; this.answeredFor = null; this.cdr.markForCheck(); return; }
    this.searching = true;
    const answered = (choices: AssistFindRow[], failed = '') => { this.choices = choices; this.searchFailed = failed; this.searching = false; this.answeredFor = asked; this.cdr.markForCheck(); };
    this.search.run(this.api.find(asked), { next: c => answered(c), error: e => answered([], errorText(e, 'Please try again.')) });
  }

  choose(row: { eventsId: number; guestName: string | null; eventDate?: string | null }): void {
    this.selected = row;
    this.choices = [];
    this.term = '';
    this.typed$.next('');   // drops a search still on its way, and the same words can be searched again
    this.summary = null; this.steps = []; this.reply = null; this.replyText = ''; this.quote = null; this.quoteMade = null; this.history = []; this.hpg.reset(); this.error = null;
    this.tab = 'summary';
    this.busy = false;   // an answer still on its way for the booking left behind is dropped when it comes (run)
    this.cdr.markForCheck();
    this.showPanel();
  }

  /** Opened for one booking by its address: the list above the panel was still loading and pushes it down when it comes. */
  private showAgain = false;
  private listDrawn(): void {
    if (this.showAgain) { this.showAgain = false; this.showPanel(); }
  }

  /**
   * Brings the panel of the chosen booking into view, with the keyboard and the screen reader on its heading. It stands under the lists,
   * and the page went to the top instead: on a phone the button seemed to do nothing (AST-05, 1 Jan 2027).
   */
  private showPanel(): void {
    setTimeout(() => {
      const panel = this.host.querySelector<HTMLElement>('.as-panel');
      panel?.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true });
      panel?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    });
  }

  setTab(tab: Tab): void {
    this.tab = tab;
    this.error = null;
    if (tab === 'history' && this.selected) {
      this.loadHistory();
    }
  }

  loadHistory(): void {
    if (!this.selected) { return; }
    const id = this.selected.eventsId;
    this.loadingHistory = true;
    this.historyFailed = false;
    this.api.history(id).subscribe({
      next: h => { if (this.selected?.eventsId !== id) { return; } this.history = h; this.hpg.reset(); this.loadingHistory = false; this.cdr.markForCheck(); },
      error: () => { if (this.selected?.eventsId !== id) { return; } this.history = []; this.hpg.reset(); this.loadingHistory = false; this.historyFailed = true; this.cdr.markForCheck(); },
    });
  }

  // ---- asking -----------------------------------------------------------------------------------------------------------

  private run<T>(call: import('rxjs').Observable<T>, done: (r: T) => void): void {
    this.busy = true;
    this.error = null;
    // The answer belongs to the booking it was asked about. Another booking chosen meanwhile drops it: it used to appear under
    // the new booking, where "Add as follow-up" or "Make a draft quote" then saved it on the wrong one.
    const askedFor = this.selected?.eventsId;
    call.subscribe({
      next: r => { if (this.selected?.eventsId !== askedFor) { return; } this.busy = false; done(r); this.cdr.markForCheck(); },
      error: e => { if (this.selected?.eventsId !== askedFor) { return; } this.busy = false; this.error = errorText(e, 'The assistant could not answer. Please try again.'); this.cdr.markForCheck(); },
    });
  }

  /** Asking again counts as setting the earlier suggestion aside. */
  private setAside(id: number | undefined): void {
    if (id) { this.api.decide(id, 'dismissed', null).subscribe({ error: () => {} }); }
  }

  askSummary(): void {
    if (!this.selected) { return; }
    this.setAside(this.summary?.suggestionId);
    this.run(this.api.summary(this.selected.eventsId), r => {
      this.summary = r;
      this.steps = r.nextSteps.map(s => ({ ...s, dueDate: dayIn(s.inDays), made: false, busy: false }));
    });
  }

  askReply(): void {
    if (!this.selected) { return; }
    this.setAside(this.reply?.suggestionId);
    this.run(this.api.reply(this.selected.eventsId, this.tone, this.goal.trim() || null), r => { this.reply = r; this.replyText = r.message; });
  }

  askQuote(): void {
    if (!this.selected) { return; }
    this.setAside(this.quote?.suggestionId);
    this.quoteMade = null;
    this.run(this.api.quote(this.selected.eventsId), r => { this.quote = r; this.originalQuantities = r.lines.map(l => l.quantity); });
  }

  // ---- using what it said ----------------------------------------------------------------------------------------------------

  get lastDay(): string { return lastFollowUpDay(); }
  readonly dayProblem = followUpDayProblem;
  readonly afterEvent = afterEventNote;
  /** What is wrong with the day of a step: an empty box is only named once the button is pressed. */
  stepProblem(step: StepRow): string | null { return step.dateError ?? followUpDayProblem(step.dueDate); }

  makeFollowUp(step: StepRow): void {
    if (!this.selected || step.busy || step.made) { return; }
    // An earlier mistake is over once something else is done: its message stayed beside "Follow-up added" (AST-04).
    this.error = null;
    this.steps.forEach(s => s.dateError = undefined);
    step.dateError = !step.dueDate ? 'Choose a due date.' : followUpDayProblem(step.dueDate) ?? undefined;   // AST-03, FU-01
    if (step.dateError) { this.goTo('.as-step .ui-invalid'); return; }
    step.busy = true;
    this.followUps.create({ eventsId: this.selected.eventsId, dueDate: step.dueDate, type: step.type as FollowUpType, note: step.action }, true).subscribe({
      next: () => { step.busy = false; step.made = true; this.toast.success('Follow-up added', 'It is on the follow-up list.'); this.cdr.markForCheck(); },
      error: e => { step.busy = false; this.error = errorText(e, 'The follow-up could not be added.'); this.cdr.markForCheck(); },
    });
  }

  /** The cursor goes to the field that is wrong, once it is drawn so. */
  private goTo(field: string): void { setTimeout(() => this.host.querySelector<HTMLElement>(field)?.focus()); }

  finishSummary(used: boolean): void {
    if (!this.summary) { return; }
    const made = this.steps.filter(s => s.made);
    const changed = this.steps.some(s => s.made && s.action !== this.summary!.nextSteps.find(o => o.action === s.action)?.action);
    this.decide(this.summary.suggestionId, !used || !made.length ? 'dismissed' : changed ? 'edited' : 'accepted', made.map(s => `${s.type} ${s.dueDate}: ${s.action}`).join('\n'), () => { this.summary = null; this.steps = []; });
  }

  copyReply(): void {
    navigator.clipboard?.writeText(this.replyText).then(() => this.toast.success('Copied', 'Paste it into WhatsApp and send it yourself.'), () => {});
  }

  finishReply(used: boolean): void {
    if (!this.reply) { return; }
    const edited = this.replyText.trim() !== this.reply.message.trim();
    this.decide(this.reply.suggestionId, !used ? 'dismissed' : edited ? 'edited' : 'accepted', this.replyText, () => { this.reply = null; this.replyText = ''; });
  }

  removeLine(i: number): void { this.quote?.lines.splice(i, 1); }

  get quoteChanged(): boolean {
    return !!this.quote && (this.quote.lines.some((l, i) => l.quantity !== this.originalQuantities[i]) || this.quote.lines.length !== this.originalQuantities.length);
  }

  private originalQuantities: number[] = [];

  /** No line may be 0, empty or less: the total on screen counted it as 0, and the quote was made with 1 (AST-01, 1 Jan 2027). */
  badQuantity(line: { quantity: number | null }): boolean { return !(Number(line.quantity) > 0); }

  makeQuote(): void {
    if (!this.selected || !this.quote || !this.quote.lines.length || this.busy) { return; }
    this.error = null;
    if (this.quote.lines.some(l => this.badQuantity(l))) { this.goTo('.as-qty.ui-invalid'); return; }
    const edited = this.quoteChanged;
    const summary = this.quote.lines.map(l => `${l.quantity} x ${l.name} @ ${l.unitPrice}`).join('\n');
    this.busy = true;
    this.billing.createQuote({
      eventsId: this.selected.eventsId,
      lines: this.quote.lines.map(l => ({
        description: l.note ? `${l.name} (${l.note})` : l.name, sacCode: l.sacCode, unit: l.unit, quantity: Number(l.quantity),
        unitPrice: l.unitPrice, discountPercent: 0, gstRate: l.gstRate,
      })),
    }, true).subscribe({
      next: q => {
        this.busy = false;
        this.quoteMade = { number: (q as any).number };
        this.toast.success('Draft quote made', 'Review it in Quotes before sending.');
        this.decide(this.quote!.suggestionId, edited ? 'edited' : 'accepted', summary, () => { this.quote = null; });
      },
      error: e => { this.busy = false; this.error = errorText(e, 'The quote could not be made.'); this.cdr.markForCheck(); },
    });
  }

  dismissQuote(): void {
    if (this.quote) { this.decide(this.quote.suggestionId, 'dismissed', null, () => { this.quote = null; }); }
  }

  private decide(id: number, status: 'accepted' | 'edited' | 'dismissed', text: string | null, done: () => void): void {
    this.api.decide(id, status, text).subscribe({
      next: () => { this.error = null; done(); this.cdr.markForCheck(); },
      error: e => { this.error = errorText(e, 'Could not record that.'); this.cdr.markForCheck(); },
    });
  }

  // ---- looks ------------------------------------------------------------------------------------------------------------------

  typeLabel(t: string): string { return t === 'whatsapp' ? 'WhatsApp' : t.charAt(0).toUpperCase() + t.slice(1); }
  kindLabel(k: string): string { return k === 'summary' ? 'Summary' : k === 'reply' ? 'Reply' : 'Quote'; }
  statusClass(s: string): string { return s === 'Accepted' ? 'as-good' : s === 'Edited' ? 'as-mid' : 'as-faint'; }
  get stepTypes(): string[] { return ['call', 'whatsapp', 'visit', 'email', 'other']; }

  get lineTotal(): number { return (this.quote?.lines ?? []).reduce((s, l) => s + (Number(l.quantity) || 0) * l.unitPrice, 0); }
}
