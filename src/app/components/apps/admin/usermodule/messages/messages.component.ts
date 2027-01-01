import { ChangeDetectionStrategy, ChangeDetectorRef, Component, HostListener, OnInit, inject } from '@angular/core';
import { FormBuilder, Validators } from '@angular/forms';
import { HasUnsavedChanges, warnOnUnload } from 'src/app/shared/guard/unsaved-changes.guard';
import { MessageRow, MessageSettings, MessageSummary, MessageTemplate, MessagesService } from 'src/app/shared/services/messages.service';
import { ModalService } from 'src/app/shared/services/modal.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import Swal from 'sweetalert2';

type Tab = 'outbox' | 'templates' | 'settings';

/** Messages to customers, staff and the owner: what was sent (and why not), what each message says, and the switches. */
import { savedPageSize } from 'src/app/shared/components/pager/pager.component';
import { ClientPage } from 'src/app/shared/components/pager/pager.component';
import { apiErrorText } from 'src/app/shared/utils/api-error';
import { Latest } from 'src/app/shared/utils/latest';
import { pageError } from 'src/app/shared/utils/page-error';
import { goToFirstMistake } from 'src/app/shared/utils/first-mistake';
@Component({
  selector: 'app-messages',
  templateUrl: './messages.component.html',
  styleUrls: ['./messages.component.scss'],
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class MessagesComponent implements OnInit, HasUnsavedChanges {
  private api = inject(MessagesService);
  private modal = inject(ModalService);
  private toast = inject(ToastService);
  private cdr = inject(ChangeDetectorRef);
  perm = inject(PermissionService);

  /** Page of the templates on screen (rows per page is chosen under the list). */
  tpg = new ClientPage();
  readonly statusTabs = [
    { value: '', label: 'All' }, { value: 'Pending', label: 'Waiting' }, { value: 'Sent', label: 'Sent' },
    { value: 'Failed', label: 'Failed' }, { value: 'Skipped', label: 'Not sent' },
  ];
  pageSize = savedPageSize();
  readonly hours = Array.from({ length: 24 }, (_, i) => i);

  tab: Tab = 'outbox';
  status = '';
  rows: MessageRow[] = [];
  total = 0;
  page = 1;
  loading = true;
  /** The outbox could not be loaded: it showed "No messages here" as if nothing had been sent (review A8). */
  loadFailed = '';
  /** Message ids whose Retry is on its way, so a second click queues nothing twice (review A10). */
  retrying = new Set<number>();
  private readonly outboxCall = new Latest();
  summary: MessageSummary | null = null;

  templates: MessageTemplate[] = [];
  editing: MessageTemplate | null = null;
  settings: MessageSettings | null = null;
  saving = false;
  testPhone = '';
  testKey = 'booking_confirmed';

  private readonly fb = inject(FormBuilder);
  readonly templateForm = this.fb.group({
    body: ['', [Validators.required, Validators.maxLength(1000)]],
    providerTemplateName: ['', Validators.maxLength(100)],
    isEnabled: [false],
  });
  readonly settingsForm = this.fb.group({
    messagesEnabled: [false],
    ownerPhone: ['', Validators.maxLength(40)],
    quietStartHour: [21],
    quietEndHour: [8],
    functionSheetPhones: ['', Validators.maxLength(400)],
  });

  ngOnInit(): void {
    this.loadOutbox(1);
    this.loadTemplates();
    this.loadSettings();
  }

  /**
   * What each message says is being loaded, or could not be. "What we say" was then an empty table, and the choice of a test message an
   * empty list, with no word about it and no way to try again (MSG-04, 1 Jan 2027).
   */
  loadingTemplates = true;
  templatesFailed = '';

  loadTemplates(): void {
    this.loadingTemplates = true;
    this.templatesFailed = '';
    this.api.templates().subscribe({
      next: t => { this.templates = t; this.loadingTemplates = false; this.cdr.markForCheck(); },
      error: e => { this.templates = []; this.templatesFailed = pageError(e); this.loadingTemplates = false; this.cdr.markForCheck(); },
    });
  }

  /** "Try again", wherever it stands: every part of the page that could not be loaded is asked for again, not only the one on screen. */
  loadAgain(): void {
    if (this.loadFailed) { this.loadOutbox(this.page); }
    if (this.templatesFailed) { this.loadTemplates(); }
    if (this.settingsFailed) { this.loadSettings(); }
  }

  /** The settings could not be loaded: the Settings tab said nothing at all. */
  settingsFailed = '';

  loadSettings(): void {
    this.settingsFailed = '';
    this.api.settings().subscribe({
      next: s => {
        this.settings = s;
        this.settingsForm.reset({ messagesEnabled: s.messagesEnabled, ownerPhone: s.ownerPhone ?? '', quietStartHour: s.quietStartHour, quietEndHour: s.quietEndHour, functionSheetPhones: s.functionSheetPhones ?? '' });
        if (!this.canChange) { this.settingsForm.controls.quietStartHour.disable(); this.settingsForm.controls.quietEndHour.disable(); }
        this.cdr.markForCheck();
      },
      error: e => { this.settingsFailed = pageError(e); this.cdr.markForCheck(); },
    });
  }

  /** An hour as the rest of the app writes times: 9 pm, 12 am. */
  hourLabel(h: number): string {
    const n = Number(h);
    return `${n % 12 === 0 ? 12 : n % 12} ${n < 12 ? 'am' : 'pm'}`;
  }

  get pageCount(): number {
    return Math.max(1, Math.ceil(this.total / this.pageSize));
  }

  get canChange(): boolean {
    return this.perm.has('messages.settings');
  }

  setTab(tab: Tab): void {
    this.tab = tab;
  }

  setStatus(status: string): void {
    this.status = status;
    this.loadOutbox(1);
  }

  loadOutbox(page: number): void {
    this.loading = true;
    this.loadFailed = '';
    this.page = page;
    // An earlier filter's answer arriving last replaced the list for the filter now chosen (review A9): only the latest call counts.
    this.outboxCall.run(this.api.outbox(this.status, page, this.pageSize), {
      next: ({ items, total }) => { this.rows = items; this.total = total; this.loading = false; this.cdr.markForCheck(); },
      error: e => { this.rows = []; this.loadFailed = pageError(e); this.loading = false; this.cdr.markForCheck(); },
    });
    this.api.summary().subscribe({ next: s => { this.summary = s; this.cdr.markForCheck(); } });
  }

  templateName(key: string): string {
    // Without the list of messages: "Booking confirmed" from booking_confirmed, not the code itself.
    return this.templates.find(t => t.key === key)?.name ?? key.charAt(0).toUpperCase() + key.slice(1).replace(/_/g, ' ');
  }

  statusLabel(status: string): string {
    return status === 'Pending' ? 'Waiting' : status === 'Skipped' ? 'Not sent' : status;
  }

  tagClass(status: string): string {
    return status === 'Sent' ? 'ms-good' : status === 'Failed' ? 'ms-bad' : status === 'Pending' ? 'ms-mid' : 'ms-off';
  }

  retry(row: MessageRow): void {
    if (this.retrying.has(row.messageId)) return;
    this.retrying.add(row.messageId);
    this.api.retry(row.messageId).subscribe({
      next: () => { this.retrying.delete(row.messageId); this.toast.success('Queued again', 'It will be sent within a minute.'); this.loadOutbox(this.page); },
      error: e => { this.retrying.delete(row.messageId); this.toast.error('Not queued', apiErrorText(e, 'The message could not be queued again.')); this.cdr.markForCheck(); },
    });
  }

  // ---- templates --------------------------------------------------------------------------------

  openTemplate(template: MessageTemplate, dialog): void {
    this.editing = template;
    this.templateForm.reset({ body: template.body, providerTemplateName: template.providerTemplateName ?? '', isEnabled: template.isEnabled });
    this.modal.open(dialog, { size: 'lg', watchInputs: true });
  }

  /** Puts the placeholder where the cursor is (it always went on the end, review A17), then leaves the cursor after it. */
  insert(placeholder: string, box?: HTMLTextAreaElement): void {
    const current = this.templateForm.controls.body.value ?? '';
    const text = `{${placeholder}}`;
    const start = box ? box.selectionStart ?? current.length : current.length;
    const end = box ? box.selectionEnd ?? start : start;
    this.templateForm.controls.body.setValue(current.slice(0, start) + text + current.slice(end));
    this.templateForm.controls.body.markAsDirty();
    if (box) {
      const at = start + text.length;
      setTimeout(() => { box.focus(); box.setSelectionRange(at, at); });
    }
  }

  saveTemplate(): void {
    if (this.templateForm.invalid || !this.editing) {
      this.templateForm.markAllAsTouched();
      goToFirstMistake();
      return;
    }
    const v = this.templateForm.getRawValue();
    this.saving = true;
    this.api.saveTemplate(this.editing.messageTemplateId, { body: v.body!, providerTemplateName: v.providerTemplateName || null, isEnabled: !!v.isEnabled }).subscribe({
      next: () => {
        this.saving = false;
        this.modal.dismissAll();
        this.toast.success('Saved', 'Message updated.');
        this.loadTemplates();
      },
      error: error => { this.saving = false; this.showError(error); },
    });
  }

  /**
   * Messages whose switch is being saved. A quick double click sent "on" twice, then turned the switch over twice: it showed Off while the
   * message was on, and customers would have got it (MSG-01, 1 Jan 2027).
   */
  switching = new Set<number>();

  /** A click while the switch is being saved does nothing. It is not disabled, as that would take the keyboard focus away from it. */
  holdSwitch(event: Event, template: MessageTemplate): void {
    if (this.switching.has(template.messageTemplateId)) { event.preventDefault(); }
  }

  toggleTemplate(template: MessageTemplate, box?: HTMLInputElement): void {
    const id = template.messageTemplateId, on = !template.isEnabled;
    if (this.switching.has(id)) { return; }
    this.switching.add(id);
    this.api.switchTemplate(id, on).subscribe({
      next: () => { this.switching.delete(id); template.isEnabled = on; this.cdr.markForCheck(); },
      // Not saved: the switch goes back. The model did not change, so Angular would leave the switch showing the wrong state.
      error: error => { this.switching.delete(id); if (box) { box.checked = template.isEnabled; } this.showError(error); },
    });
  }

  // ---- settings and test ------------------------------------------------------------------------

  /** Its own flag: `saving` is also on while a test message goes out, and then changed settings must still be asked about. */
  private savingSettings = false;

  /** Changed settings were lost without a word when another page was opened (MSG-03). The other tabs of this page keep them. */
  hasUnsavedChanges(): boolean { return this.settingsForm.dirty && !this.savingSettings; }

  @HostListener('window:beforeunload', ['$event'])
  onBeforeUnload(event: BeforeUnloadEvent): void { warnOnUnload(event, this.hasUnsavedChanges()); }

  saveSettings(): void {
    if (this.settingsForm.invalid) {
      this.settingsForm.markAllAsTouched();
      goToFirstMistake();
      return;
    }
    const v = this.settingsForm.getRawValue();
    this.saving = this.savingSettings = true;
    this.api.saveSettings({
      messagesEnabled: !!v.messagesEnabled, ownerPhone: v.ownerPhone || null,
      quietStartHour: Number(v.quietStartHour), quietEndHour: Number(v.quietEndHour), functionSheetPhones: v.functionSheetPhones || null,
    }).subscribe({
      next: () => {
        this.saving = this.savingSettings = false;
        this.settingsForm.markAsPristine();
        // The banner at the top reads these: it said "switched off" after switching messaging on, until the page was reloaded.
        if (this.settings) {
          this.settings = { ...this.settings, messagesEnabled: !!v.messagesEnabled, ownerPhone: v.ownerPhone || null,
            quietStartHour: Number(v.quietStartHour), quietEndHour: Number(v.quietEndHour), functionSheetPhones: v.functionSheetPhones || null };
        }
        this.toast.success('Saved', 'Messaging settings updated.');
        this.cdr.markForCheck();
      },
      error: error => { this.saving = this.savingSettings = false; this.showError(error); },
    });
  }

  sendTest(): void {
    if (!this.testPhone.trim()) {
      Swal.fire({ icon: 'info', title: 'Enter a phone number', text: 'The test message is sent to this number straight away.' });
      return;
    }
    this.saving = true;
    this.api.test(this.testPhone, this.testKey).subscribe({
      next: row => {
        this.saving = false;
        if (row.status === 'Sent') {
          this.toast.success('Sent', `Test message sent via ${this.settings?.provider ?? 'the provider'}.`);
        } else {
          Swal.fire({ icon: 'error', title: 'The test message failed', text: row.error ?? 'The provider refused it.' });
        }
        this.loadOutbox(1);
      },
      error: error => { this.saving = false; this.showError(error); },
    });
  }

  private showError(error: any): void {
    // A refused wording names what is wrong and every detail there is, so a longer message is allowed (MSG-02).
    const text = apiErrorText(error, 'Please check the details.', 1000);
    Swal.fire({ icon: 'error', title: 'Could not save', text });
    this.cdr.markForCheck();
  }
}
