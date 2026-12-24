import { PrototypeSkinService } from 'src/app/shared/services/prototype-skin.service';
import { CommonModule } from '@angular/common';
import { SharedModule } from 'src/app/shared/shared.module';
import { environment } from 'src/environments/environment';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { FormBuilder, Validators } from '@angular/forms';
import { PublicAvailability, PublicDay, PublicEnquiryService, PublicInfo, PublicSlot, PublicVenue } from 'src/app/shared/services/public-enquiry.service';
import { guestErrorText } from 'src/app/shared/utils/api-error';
import { Latest } from 'src/app/shared/utils/latest';
import { putCursor } from 'src/app/shared/utils/put-cursor';

function pad(n: number): string { return String(n).padStart(2, '0'); }

/**
 * The page a visitor to the venue's website sees: pick a venue, look at which dates are free, choose a date and time,
 * and send an enquiry. No sign-in. Shows free or booked only, never who booked.
 */
@Component({
  selector: 'app-public-enquiry',
  templateUrl: './public-enquiry.component.html',
  styleUrls: ['./public-enquiry.component.scss'],
  imports: [CommonModule, SharedModule],
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class PublicEnquiryComponent implements OnInit {
  private api = inject(PublicEnquiryService);
  private cdr = inject(ChangeDetectorRef);

  /** Asked for here so the design system is on when a customer opens this page straight from a link (no app shell). */
  readonly skin = inject(PrototypeSkinService);

  readonly weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  /** When the page was opened, as the API's signed token (SEC-1); asked for again after each send and after an expired one. */
  private formToken: string | null = null;

  /** When the token arrived: the API takes a form sent within 2.5 s of it for a bot, says "received" and saves nothing. */
  private tokenAt = 0;
  static readonly TokenMinAgeMs = 3000;

  private loadToken(): void {
    this.api.form().subscribe({ next: f => { this.formToken = f.token; this.tokenAt = Date.now(); }, error: () => { this.formToken = null; } });
  }

  info: PublicInfo | null = null;
  loading = true;
  unavailable = false;
  /** The page could not be loaded for some other reason than enquiries being switched off (review P-3): offered again. */
  loadFailed = false;

  venue: PublicVenue | null = null;
  year = new Date().getFullYear();
  monthIndex = new Date().getMonth();
  availability: PublicAvailability | null = null;
  loadingMonth = false;

  date: string | null = null;
  slotIds: number[] = [];

  sending = false;
  error: string | null = null;
  done: { reference: number | null } | null = null;

  private readonly fb = inject(FormBuilder);
  readonly form = this.fb.group({
    name: ['', [Validators.required, Validators.maxLength(100)]],
    phone: ['', [Validators.required, Validators.minLength(7), Validators.maxLength(40)]],
    email: ['', [Validators.email, Validators.maxLength(200)]],
    guests: [null as number | null, [Validators.min(1), Validators.max(100000)]],
    eventTypeId: [null as number | null],
    message: ['', Validators.maxLength(1000)],
    consent: [false],
    website: [''],   // a trap: people never see it
  });

  /** The venue's privacy notice, shown under the consent tick box (DPDP). */
  notice: string | null = null;

  ngOnInit(): void {
    this.loadToken();
    this.api.privacy().subscribe({ next: n => { this.notice = n.text; this.cdr.markForCheck(); }, error: () => {} });
    this.loadInfo();
  }

  /** What the page needs to draw itself. Only a 404 means enquiries are switched off; any other failure offers Try again. */
  loadInfo(): void {
    this.loading = true;
    this.loadFailed = false;
    this.api.info().subscribe({
      next: info => {
        this.info = info;
        this.loading = false;
        if (info.venues.length === 1) { this.chooseVenue(info.venues[0]); }
        this.cdr.markForCheck();
      },
      error: e => {
        if (e?.status === 404) { this.unavailable = true; } else { this.loadFailed = true; }
        this.loading = false;
        this.cdr.markForCheck();
      },
    });
  }

  /** The venue's logo, served by the API; null when there is none. */
  get logoUrl(): string | null {
    return this.info?.logoVersion ? `${environment.backendAPIURL}/public/logo?v=${encodeURIComponent(this.info.logoVersion)}` : null;
  }

  get monthKey(): string {
    return `${this.year}-${pad(this.monthIndex + 1)}`;
  }

  get monthTitle(): string {
    return new Date(this.year, this.monthIndex, 1).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
  }

  /** The month as weeks of seven cells, starting on Monday; empty cells pad the first and last week. */
  get weeks(): (PublicDay | null)[][] {
    const days = this.availability?.days ?? [];
    if (!days.length) { return []; }
    const lead = (new Date(this.year, this.monthIndex, 1).getDay() + 6) % 7;
    const cells: (PublicDay | null)[] = [...Array(lead).fill(null), ...days];
    while (cells.length % 7) { cells.push(null); }
    const weeks: (PublicDay | null)[][] = [];
    for (let i = 0; i < cells.length; i += 7) { weeks.push(cells.slice(i, i + 7)); }
    return weeks;
  }

  dayNumber(day: PublicDay): number {
    return Number(day.date.slice(8, 10));
  }

  dayKey(day: PublicDay): string {
    return day.date.slice(0, 10);
  }

  get canGoBack(): boolean {
    const now = new Date();
    return this.year > now.getFullYear() || this.monthIndex > now.getMonth();
  }

  get canGoForward(): boolean {
    const limit = new Date(); limit.setDate(limit.getDate() + 700);
    return this.year < limit.getFullYear() || this.monthIndex < limit.getMonth();
  }

  chooseVenue(venue: PublicVenue): void {
    this.venue = venue;
    this.date = null;
    this.chosenBusy = [];
    this.slotIds = [];
    this.loadMonth();
  }

  move(delta: number): void {
    const next = new Date(this.year, this.monthIndex + delta, 1);
    this.year = next.getFullYear();
    this.monthIndex = next.getMonth();
    this.loadMonth();
  }

  /** One month's answer at a time: a slow answer for the month left behind must not fill in the month now shown (review UI-7). */
  private readonly month = new Latest();

  private loadMonth(then?: () => void): void {
    if (!this.venue) { this.month.stop(); return; }
    this.loadingMonth = true;
    this.availability = null;   // the days of the month left behind are not shown under this month's name while it loads
    this.month.run(this.api.availability(this.venue.venueId, this.monthKey), {
      next: availability => { this.availability = availability; this.loadingMonth = false; then?.(); this.cdr.markForCheck(); },
      error: () => { this.availability = null; this.loadingMonth = false; this.cdr.markForCheck(); },
    });
  }

  choose(day: PublicDay): void {
    if (day.status === 'busy' || day.status === 'past') { return; }
    this.date = this.dayKey(day);
    this.chosenBusy = [...day.busySlotIds];
    this.slotIds = [];
    this.error = null;
  }

  /**
   * The times already taken on the chosen day, kept from when it was chosen. Looked up in the month on screen instead, they were
   * lost as soon as the visitor looked at another month: every time of the chosen day then showed as free and could be picked.
   */
  private chosenBusy: number[] = [];

  /** After a reload: the chosen day's taken times as they are now, and none of them left ticked. A day now fully booked is let go. */
  private refreshChosenDay(): void {
    const day = (this.availability?.days ?? []).find(d => this.dayKey(d) === this.date);
    if (!day) { return; }
    if (day.status === 'busy') { this.date = null; this.chosenBusy = []; this.slotIds = []; return; }
    this.chosenBusy = [...day.busySlotIds];
    this.slotIds = this.slotIds.filter(s => !this.chosenBusy.includes(s));
  }

  isBusy(slot: PublicSlot): boolean {
    return this.chosenBusy.includes(slot.eventTimeId);
  }

  toggleSlot(slot: PublicSlot): void {
    if (this.isBusy(slot)) { return; }
    this.slotIds = this.slotIds.includes(slot.eventTimeId) ? this.slotIds.filter(s => s !== slot.eventTimeId) : [...this.slotIds, slot.eventTimeId];
  }

  /** Where the visitor is: 1 choosing a venue, 2 a date, 3 a time, 4 their details. */
  get step(): number { return !this.venue ? 1 : !this.date ? 2 : !this.slotIds.length ? 3 : 4; }

  /** The chosen times, by name, in the venue's own order. */
  get chosenSlots(): string {
    return (this.info?.slots ?? []).filter(s => this.slotIds.includes(s.eventTimeId)).map(s => s.name).join(', ');
  }

  get chosenDateText(): string {
    return this.date ? new Date(this.date + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : '';
  }

  send(): void {
    if (this.sending) { return; }
    this.error = null;
    if (!this.venue || !this.date || !this.slotIds.length) {
      this.error = 'Please choose a venue, a date and at least one time.';
      return;
    }
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.error = 'Please check your details.';
      return;
    }
    if (!this.formToken) {
      // The page could not get its token when it opened: ask again, and let the person send in a moment.
      this.loadToken();
      this.error = 'Sorry, the form was not ready. Please wait a few seconds and send it again.';
      return;
    }
    // A second enquiry sent straight after the first, with the token fetched a moment ago, was answered "received" and dropped, while
    // the page said thank you (review P-1, 12 Dec 2026): wait until the token is old enough.
    this.sending = true;
    const wait = PublicEnquiryComponent.TokenMinAgeMs - (Date.now() - this.tokenAt);
    if (wait > 0) { setTimeout(() => this.post(), wait); } else { this.post(); }
  }

  private post(): void {
    const v = this.form.getRawValue();
    const formToken = this.formToken;
    if (!this.venue || !formToken) { this.sending = false; this.cdr.markForCheck(); return; }
    this.api.send({
      name: v.name!.trim(), phone: v.phone!.trim(), email: v.email?.trim() || null, eventDate: this.date, venueId: this.venue.venueId,
      slotIds: this.slotIds, guests: v.guests ? Number(v.guests) : null, eventTypeId: v.eventTypeId ? Number(v.eventTypeId) : null,
      message: v.message?.trim() || null, consent: !!v.consent, website: v.website || null, formToken,
    }).subscribe({
      next: result => {
        this.sending = false;
        if (result?.reference == null) {
          // The answer the API gives what it takes for a bot: nothing was saved, so do not say thank you. A new token, then send again.
          this.formToken = null;
          this.loadToken();
          this.error = 'Sorry, that did not go through. Please wait a few seconds and send it again.';
        } else {
          this.done = { reference: result.reference };
          putCursor('#peDone');
          this.loadToken();
        }
        this.cdr.markForCheck();
      },
      error: error => {
        this.sending = false;
        // 410: the page had been open too long, so fetch a new token. Other refusals keep it: it is spent only when an enquiry is
        // made, and a new one would be too fresh for an immediate retry.
        if (error?.status === 410) { this.formToken = null; this.loadToken(); }
        this.error = error?.status === 429 ? 'You have sent several enquiries already. Please try again later, or call us.'
          : guestErrorText(error, 'Sorry, we could not send that. Please try again, or call us.');
        // The time was taken meanwhile. The month reloaded, but the chosen day kept its old taken times, so the taken one stayed
        // ticked and sending again gave the same refusal (review P-12). It is now marked taken and unticked.
        if (error?.status === 409) {
          if (this.date) { this.year = Number(this.date.slice(0, 4)); this.monthIndex = Number(this.date.slice(5, 7)) - 1; }   // the chosen day's month
          this.loadMonth(() => this.refreshChosenDay());
        }
        this.cdr.markForCheck();
      },
    });
  }
}
