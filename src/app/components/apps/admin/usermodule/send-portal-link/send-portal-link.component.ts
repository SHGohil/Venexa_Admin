import { ChangeDetectionStrategy, ChangeDetectorRef, Component, EventEmitter, Input, Output, inject } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { PortalLinkSent, PortalSendOptions, PortalService } from 'src/app/shared/services/portal.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import { apiErrorText } from 'src/app/shared/utils/api-error';

/**
 * "Send link to customer" on a booking's payments page (backlog T18): makes a new portal link and sends it by WhatsApp or email in one
 * step. Before anything is sent it asks the API which channels can be used and shows why one cannot (no consent, messaging off,
 * no address), so the button never fails for a reason the screen could have said first. Needs `portal.manage`.
 */
@Component({
  selector: 'app-send-portal-link',
  templateUrl: './send-portal-link.component.html',
  styleUrls: ['./send-portal-link.component.scss'],
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class SendPortalLinkComponent {
  private portal = inject(PortalService);
  private toast = inject(ToastService);
  private cdr = inject(ChangeDetectorRef);

  @Input({ required: true }) eventId!: number;

  /** A link was made and sent (or queued): the page lists it and shows its address once. */
  @Output() sent = new EventEmitter<PortalLinkSent>();

  open = false;
  loading = false;
  options: PortalSendOptions | null = null;
  email = '';
  busy: 'whatsapp' | 'email' | null = null;
  error: string | null = null;

  toggle(): void {
    this.open = !this.open;
    this.error = null;
    if (!this.open) return;
    this.loading = true;
    this.options = null;
    this.portal.sendOptions(this.eventId).subscribe({
      next: o => { this.options = o; this.email = o.email ?? ''; this.loading = false; this.cdr.markForCheck(); },
      error: (e: HttpErrorResponse) => { this.loading = false; this.error = this.text(e); this.cdr.markForCheck(); },
    });
  }

  send(channel: 'whatsapp' | 'email'): void {
    if (this.busy) return;
    this.busy = channel;
    this.error = null;
    this.portal.sendLink({ eventsId: this.eventId, channel, to: channel === 'email' ? this.email.trim() || null : null }).subscribe({
      next: r => {
        this.busy = null;
        const where = channel === 'whatsapp' ? `WhatsApp to ${r.sentTo}` : `email to ${r.sentTo}`;
        if (r.status === 'Sent') this.toast.success('Link sent', `Sent by ${where}.`);
        else if (r.status === 'Pending') this.toast.success('Link on its way', r.sendsAt && new Date(r.sendsAt).getTime() > Date.now() + 120000
          ? `Queued for ${where}; it goes at ${new Date(r.sendsAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}, after quiet hours.`
          : `Queued for ${where}.`);
        else {
          // The link exists but did not go: say so here (the panel stays open) and let the page show the link to copy.
          this.error = `Not delivered: ${r.error ?? 'the provider refused it.'} You can copy the link below and send it yourself.`;
          this.sent.emit(r);
          this.cdr.markForCheck();
          return;
        }
        this.open = false;
        this.sent.emit(r);
        this.cdr.markForCheck();
      },
      error: (e: HttpErrorResponse) => { this.busy = null; this.error = this.text(e); this.cdr.markForCheck(); },
    });
  }

  private text(e: HttpErrorResponse): string {
    const said = apiErrorText(e, '');
    if (said) return said;
    if (e.status === 0) return 'The server did not respond. Check the connection and try again.';
    return 'The link could not be sent. Please try again.';
  }
}
