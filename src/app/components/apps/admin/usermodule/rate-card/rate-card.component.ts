import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { FormBuilder, Validators } from '@angular/forms';
import { BillingService, GST_RATES, MAX_PRICE, RateItem, UNITS } from 'src/app/shared/services/billing.service';
import { ModalService } from 'src/app/shared/services/modal.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import Swal from 'sweetalert2';

/** What the venue sells and at what price and GST rate. Quotes copy a row's values, so editing a price never changes a quote already made. */
import { ClientPage } from 'src/app/shared/components/pager/pager.component';
import { apiErrorText } from 'src/app/shared/utils/api-error';
import { pageError } from 'src/app/shared/utils/page-error';
import { goToFirstMistake } from 'src/app/shared/utils/first-mistake';
import { isWrong, notBlank } from 'src/app/shared/validators/related-fields';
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
  readonly wrong = isWrong;
  /** The usual units, and the item's own when it is another one (RATE-06). */
  units = UNITS;
  /** The categories in use are suggested, so the same one is not written in other words (RATE-04). */
  categories: string[] = [];

  items: RateItem[] = [];
  loading = true;
  /** The rate card could not be loaded: say so, rather than "your rate card is empty". */
  loadFailed = '';
  saving = false;
  editing: RateItem | null = null;

  private readonly fb = inject(FormBuilder);
  readonly form = this.fb.group({
    name: ['', [notBlank, Validators.maxLength(200)]],
    category: ['', Validators.maxLength(100)],
    unit: ['event', Validators.required],
    unitPrice: [null as number | null, [Validators.required, Validators.min(0), Validators.max(MAX_PRICE)]],   // empty at first: a forgotten price was saved as 0 (RATE-03)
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
    const byCategory = new Map<string, { name: string; items: RateItem[] }>();
    for (const item of this.items) {
      const name = item.category || 'Other', key = name.toLowerCase();
      const group = byCategory.get(key) ?? { name, items: [] };
      group.items.push(item);
      byCategory.set(key, group);
    }
    return [...byCategory.values()];
  }

  load(): void {
    this.loading = true;
    this.loadFailed = '';
    this.billing.rateItems().subscribe({
      next: items => {
        this.items = items;
        const used = this.groups.filter(g => g.items.some(i => i.category)).map(g => g.name);
        this.categories = used.length ? used : ['Hall', 'Food', 'Decor', 'Service'];
        this.loading = false;
        this.cdr.markForCheck();
      },
      error: e => { this.loading = false; this.loadFailed = pageError(e); this.cdr.markForCheck(); },
    });
  }

  openNew(dialog): void {
    this.editing = null;
    this.units = UNITS;
    this.form.reset({ name: '', category: '', unit: 'event', unitPrice: null, gstRate: 18, sacCode: '', isActive: true });
    this.modal.open(dialog, { size: 'md', watchInputs: true });
  }

  openEdit(item: RateItem, dialog): void {
    this.editing = item;
    this.units = UNITS.includes(item.unit) ? UNITS : [...UNITS, item.unit];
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

  /** An item in a package stays (its line would go back to an old price); the seasonal prices that go with it are named (RATE-01). */
  remove(item: RateItem): void {
    this.billing.rateItemUses(item.rateItemId).subscribe(uses => uses.packages.length ? this.offerToRetire(item, uses.packages) : this.askToDelete(item, uses.seasonalPrices));
  }

  private offerToRetire(item: RateItem, packages: string[]): void {
    const used = `It is used in ${packages.length === 1 ? 'the package' : 'the packages'} ${quoted(packages)}.`;
    Swal.fire({
      icon: 'info',
      titleText: `"${item.name}" cannot be deleted`,
      text: item.isActive
        ? `${used} You can stop offering it instead: it stays in the package but cannot be added to a quote on its own.`
        : `${used} It is not offered on its own any more. To delete it, take it out of ${packages.length === 1 ? 'the package' : 'these packages'} first.`,
      showCancelButton: item.isActive,
      confirmButtonText: item.isActive ? 'Stop offering it' : 'OK',
      focusCancel: item.isActive,
    }).then(answer => {
      if (!answer.isConfirmed || !item.isActive) { return; }
      const { name, category, unit, unitPrice, gstRate, sacCode } = item;
      this.billing.updateRateItem(item.rateItemId, { name, category, unit, unitPrice, gstRate, sacCode, isActive: false })
        .subscribe({ next: () => { this.toast.success('Saved', 'The item is not offered any more.'); this.load(); } });
    });
  }

  private askToDelete(item: RateItem, seasonal: string[]): void {
    const also = seasonal.length ? `${seasonal.length === 1 ? 'The seasonal price' : 'The seasonal prices'} ${quoted(seasonal)} for this item will be deleted too. ` : '';
    Swal.fire({
      icon: 'warning',
      titleText: `Delete "${item.name}"?`,
      text: `${also}Quotes already made keep their own copy.${item.isActive ? ' To stop offering it without deleting, untick Offered now instead.' : ''}`,
      showCancelButton: true,
      focusCancel: true,
      confirmButtonText: 'Delete',
      customClass: { confirmButton: 'ui-swal-danger' },   // destructive (Phase 08.1, I9)
    }).then(answer => {
      if (answer.isConfirmed) {
        this.billing.deleteRateItem(item.rateItemId).subscribe({ next: () => { this.toast.success('Deleted', 'Item removed.'); this.load(); } });
      }
    });
  }
}

const quoted = (names: string[]): string => names.map(n => `"${n}"`).join(', ');
