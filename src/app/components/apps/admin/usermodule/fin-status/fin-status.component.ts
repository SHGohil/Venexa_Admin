import { ChangeDetectionStrategy, Component, Input } from '@angular/core';

/**
 * One look for every money and document state the API sends (payment status, instalment state, quote, invoice, credit note,
 * entry and agreement states). The word is always the API's own; only the tone (the dot) is chosen here. Unknown words get the
 * neutral tone. Nothing is derived: the component never decides a state.
 */
const TONES: Record<string, 'confirmed' | 'tentative' | 'open' | 'lost' | 'neutral'> = {
  // money
  'Paid': 'confirmed', 'Part paid': 'tentative', 'Overdue': 'lost', 'Unpaid': 'neutral', 'Due': 'open',
  // quotes
  'Draft': 'neutral', 'Sent': 'open', 'Accepted': 'confirmed', 'Rejected': 'lost', 'Expired': 'neutral', 'Superseded': 'neutral',
  // invoices, credit notes, entries
  'Issued': 'open', 'Cancelled': 'lost', 'Recorded': 'confirmed', 'Reversed': 'neutral',
  // agreements and links
  // deliveries (emails, messages)
  'Failed': 'lost', 'Pending': 'tentative', 'Queued': 'tentative', 'Skipped': 'neutral',
  'Signed': 'confirmed', 'Void': 'lost', 'Voided': 'lost', 'Active': 'confirmed', 'Switched off': 'neutral',
};

@Component({
  selector: 'app-fin-status',
  template: `<span class="ui-badge ui-{{ tone }}">{{ status || '—' }}</span>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false,
})
export class FinStatusComponent {
  @Input() status: string | null | undefined = null;
  get tone(): string { return TONES[(this.status ?? '').trim()] ?? 'neutral'; }
}
