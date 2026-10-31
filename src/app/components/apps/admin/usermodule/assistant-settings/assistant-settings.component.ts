import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { FormBuilder, Validators } from '@angular/forms';
import { AssistService, AssistSettings } from 'src/app/shared/services/assist.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import Swal from 'sweetalert2';

/** The owner's switch for the assistant, the house style it is given, and what it has been used for. */
@Component({
  selector: 'app-assistant-settings',
  templateUrl: './assistant-settings.component.html',
  styleUrls: ['./assistant-settings.component.scss'],
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class AssistantSettingsComponent implements OnInit {
  info: AssistSettings | null = null;
  loading = true;
  saving = false;

  private readonly fb = inject(FormBuilder);
  readonly form = this.fb.group({
    enabled: [false],
    note: ['', Validators.maxLength(1000)],
  });

  constructor(private api: AssistService, private toast: ToastService, private cdr: ChangeDetectorRef) {}

  ngOnInit(): void {
    this.api.settings().subscribe({
      next: s => {
        this.info = s;
        this.form.reset({ enabled: s.enabled, note: s.note ?? '' });
        this.loading = false;
        this.cdr.markForCheck();
      },
      error: () => { this.loading = false; this.cdr.markForCheck(); },
    });
  }

  save(): void {
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    const v = this.form.getRawValue();
    this.saving = true;
    this.api.saveSettings({ enabled: !!v.enabled, note: v.note ?? '' }).subscribe({
      next: () => { this.saving = false; this.toast.success('Saved', v.enabled ? 'The assistant is on.' : 'The assistant is off.'); this.cdr.markForCheck(); },
      error: e => {
        this.saving = false;
        Swal.fire({ icon: 'error', title: 'Could not save', text: typeof e?.error === 'string' ? e.error : 'Please check the details.' });
        this.cdr.markForCheck();
      },
    });
  }
}
