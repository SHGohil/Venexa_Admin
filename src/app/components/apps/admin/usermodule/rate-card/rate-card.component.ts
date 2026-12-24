import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { FormBuilder, Validators } from '@angular/forms';
import { BillingService, GST_RATES, RateItem } from 'src/app/shared/services/billing.service';
import { ModalService } from 'src/app/shared/services/modal.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import Swal from 'sweetalert2';

/** What the venue sells and at what price and GST rate. Quotes copy a row's values, so editing a price never changes a quote already made. */
import { ClientPage } from 'src/app/shared/components/pager/pager.component';
import { apiErrorText } from 'src/app/shared/utils/api-error';
import { pageError } from 'src/app/shared/utils/page-error';
import { goToFirstMistake } from 'src/app/shared/utils/first-mistake';
@Component({
  selector: 'app-rate-card',
  templateUrl: './rate-card.component.html',
  styleUrls: ['./rate-card.component.scss'],
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class RateCardComponent implements OnInit {
  private billing = inject(BillingService);
  private modal = inject(ModalService);
  private toast = inject(ToastService);
  private cdr = inject(ChangeDetectorRef);
  perm = inject(PermissionService);

  readonly gstRates = GST_RATES;
  readonly units = ['event', 'slot', 'plate', 'hour', 'day', 'each'];

  items: RateItem[] = [];
  loading = true;
  /** The rate card could not be loaded: say so, rather than "your rate card is empty". */
  loadFailed = '';
  saving = false;
  editing: RateItem | null = null;

  private readonly fb = inject(FormBuilder);
  readonly form = this.fb.group({
    name: ['', [Validators.required, Validators.maxLength(200)]],
    category: ['', Validators.maxLength(100)],
    unit: ['event', Validators.required],
    unitPrice: [0, [Validators.required, Validators.min(0)]],
    gstRate: [18, Validators.required],
    sacCode: ['', Validators.maxLength(20)],
    isActive: [true],
  });

  ngOnInit(): void {
    this.load();
  }

  /** Each category's table is paged on its own. */
  private pages = new Map<string, ClientPage>();
  pageOf(category: string): ClientPage {
    let p = this.pages.get(category);
    if (!p) { p = new ClientPage(); this.pages.set(category, p); }
    return p;
  }

  /** The items grouped by category, in the order they are shown. */
  get groups(): { name: string; items: RateItem[] }[] {
    const byCategory = new Map<string, RateItem[]>();
    for (const item of this.items) {
      const key = item.category || 'Other';
      byCategory.set(key, [...(byCategory.get(key) ?? []), item]);
    }
    return [...byCategory.entries()].map(([name, items]) => ({ name, items }));
  }

  load(): void {
    this.loading = true;
    this.loadFailed = '';
    this.billing.rateItems().subscribe({
      next: items => { this.items = items; this.loading = false; this.cdr.markForCheck(); },
      error: e => { this.loading = false; this.loadFailed = pageError(e); this.cdr.markForCheck(); },
    });
  }

  openNew(dialog): void {
    this.editing = null;
    this.form.reset({ name: '', category: '', unit: 'event', unitPrice: 0, gstRate: 18, sacCode: '', isActive: true });
    this.modal.open(dialog, { size: 'md', watchInputs: true });
  }

  openEdit(item: RateItem, dialog): void {
    this.editing = item;
    this.form.reset({
      name: item.name, category: item.category ?? '', unit: item.unit, unitPrice: item.unitPrice,
      gstRate: item.gstRate, sacCode: item.sacCode ?? '', isActive: item.isActive,
    });
    this.modal.open(dialog, { size: 'md', watchInputs: true });
  }

  save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      goToFirstMistake();
      return;
    }
    const v = this.form.getRawValue();
    const body = {
      name: v.name!, category: v.category, unit: v.unit, unitPrice: Number(v.unitPrice), gstRate: Number(v.gstRate),
      sacCode: v.sacCode, isActive: !!v.isActive,
    };
    this.saving = true;
    const request: any = this.editing ? this.billing.updateRateItem(this.editing.rateItemId, body) : this.billing.createRateItem(body);
    request.subscribe({
      next: () => {
        this.saving = false;
        this.modal.dismissAll();
        this.toast.success('Saved', this.editing ? 'Item updated.' : 'Item added.');
        this.load();
      },
      error: (error: any) => {
        this.saving = false;
        Swal.fire({ icon: 'error', title: 'Could not save', text: apiErrorText(error, 'Please check the details.') });
      },
    });
  }

  remove(item: RateItem): void {
    Swal.fire({
      icon: 'warning',
      titleText: `Delete "${item.name}"?`,
      text: 'Quotes already made keep their own copy. To stop offering it without deleting, untick Offered now instead.',
      showCancelButton: true,
      confirmButtonText: 'Delete',
      customClass: { confirmButton: 'ui-swal-danger' },   // destructive (Phase 08.1, I9)
    }).then(answer => {
      if (answer.isConfirmed) {
        this.billing.deleteRateItem(item.rateItemId).subscribe({ next: () => { this.toast.success('Deleted', 'Item removed.'); this.load(); } });
      }
    });
  }
}
