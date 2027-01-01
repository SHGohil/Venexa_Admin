import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { FormArray, FormBuilder, Validators } from '@angular/forms';
import { BillingService, GST_RATES, MAX_PRICE, RateItem, UNITS } from 'src/app/shared/services/billing.service';
import { ModalService } from 'src/app/shared/services/modal.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { PriceRule, PricingService, SalesPackage, WEEKDAYS } from 'src/app/shared/services/pricing.service';
import { ToastService } from 'src/app/shared/services/toast.service';
import Swal from 'sweetalert2';

/** Seasonal price changes and packages. Both only decide what a quote line starts as; quotes keep their own copy. */
import { ClientPage } from 'src/app/shared/components/pager/pager.component';
import { apiErrorText } from 'src/app/shared/utils/api-error';
import { pageError } from 'src/app/shared/utils/page-error';
import { isWrong, notBefore, notZero, onlyWhen, recheck } from 'src/app/shared/validators/related-fields';
import { goToFirstMistake } from 'src/app/shared/utils/first-mistake';
@Component({
  selector: 'app-pricing',
  templateUrl: './pricing.component.html',
  styleUrls: ['./pricing.component.scss'],
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class PricingComponent implements OnInit {
  private pricing = inject(PricingService);
  private billing = inject(BillingService);
  private modal = inject(ModalService);
  private toast = inject(ToastService);
  private cdr = inject(ChangeDetectorRef);
  perm = inject(PermissionService);

  /** Page of the packages on screen (rows per page is chosen under the list). */
  ppg = new ClientPage();
  /** Page of the seasonal prices on screen (rows per page is chosen under the list). */
  pg = new ClientPage();
  readonly weekdays = WEEKDAYS;
  readonly gstRates = GST_RATES;
  readonly units = UNITS;

  tab: 'seasons' | 'packages' = 'seasons';
  rules: PriceRule[] = [];
  packages: SalesPackage[] = [];
  items: RateItem[] = [];
  loading = true;
  /** A list could not be loaded: its tab says so, rather than "none yet". */
  rulesFailed = '';
  packagesFailed = '';
  saving = false;
  editingRule: PriceRule | null = null;
  editingPackage: SalesPackage | null = null;

  private readonly fb = inject(FormBuilder);
  readonly wrong = isWrong;

  readonly ruleForm = this.fb.group({
    name: ['', [Validators.required, Validators.maxLength(100)]],
    startDate: ['', Validators.required],
    endDate: ['', [Validators.required, notBefore('startDate')]],
    days: this.fb.control<string[]>([]),
    appliesTo: ['all'],           // all | category | item
    category: ['', onlyWhen(v => v.appliesTo === 'category', Validators.required)],
    rateItemId: this.fb.control<number | null>(null, onlyWhen(v => v.appliesTo === 'item', Validators.required)),
    percent: [10, [Validators.required, Validators.min(-90), Validators.max(500), notZero]],
    isActive: [true],
  });

  readonly packageForm = this.fb.group({
    name: ['', [Validators.required, Validators.maxLength(100)]],
    description: ['', Validators.maxLength(500)],
    isActive: [true],
    lines: this.fb.array<any>([]),
  });

  ngOnInit(): void {
    recheck(this.ruleForm, ['startDate'], ['endDate']);
    recheck(this.ruleForm, ['appliesTo'], ['category', 'rateItemId']);
    this.billing.rateItems().subscribe({ next: i => { this.items = i; this.cdr.markForCheck(); }, error: () => {} });
    this.load();
  }

  get canManage(): boolean {
    return this.perm.has('settings.manage');
  }

  get categories(): string[] {
    return [...new Set(this.items.map(i => i.category).filter((c): c is string => !!c))].sort();
  }

  get lineArray(): FormArray {
    return this.packageForm.controls.lines as FormArray;
  }

  /** Lists still on their way: the first to arrive ended the loading state, so the other tab said "No packages yet" (review N-UI-15). */
  private pending = 0;

  load(): void {
    this.loading = true;
    this.pending = 2;
    this.rulesFailed = '';
    this.packagesFailed = '';
    this.pricing.rules().subscribe({ next: r => { this.rules = r; this.loaded(); }, error: e => { this.rulesFailed = pageError(e); this.loaded(); } });
    this.pricing.packages().subscribe({ next: p => { this.packages = p; this.loaded(); }, error: e => { this.packagesFailed = pageError(e); this.loaded(); } });
  }

  private loaded(): void {
    this.pending = Math.max(0, this.pending - 1);
    this.loading = this.pending > 0;
    this.cdr.markForCheck();
  }

  // ---- seasonal rules -----------------------------------------------------------------------

  appliesTo(rule: PriceRule): string {
    if (rule.rateItemId != null) { return this.items.find(i => i.rateItemId === rule.rateItemId)?.name ?? 'One item'; }
    return rule.category ? `Everything in ${rule.category}` : 'Everything';
  }

  daysOf(rule: PriceRule): string {
    return rule.weekdays ? rule.weekdays.split(',').join(', ') : 'Every day';
  }

  change(rule: PriceRule): string {
    return `${rule.percent > 0 ? '+' : ''}${rule.percent}%`;
  }

  openRule(dialog, rule: PriceRule | null = null): void {
    this.editingRule = rule;
    this.ruleForm.reset({
      name: rule?.name ?? '',
      startDate: rule?.startDate.slice(0, 10) ?? '',
      endDate: rule?.endDate.slice(0, 10) ?? '',
      days: rule?.weekdays ? rule.weekdays.split(',') : [],
      appliesTo: rule?.rateItemId != null ? 'item' : rule?.category ? 'category' : 'all',
      category: rule?.category ?? '',
      rateItemId: rule?.rateItemId ?? null,
      percent: rule?.percent ?? 10,
      isActive: rule?.isActive ?? true,
    });
    this.modal.open(dialog, { size: 'md', watchInputs: true });
  }

  toggleDay(day: string): void {
    const current = this.ruleForm.controls.days.value ?? [];
    this.ruleForm.controls.days.setValue(current.includes(day) ? current.filter(d => d !== day) : [...current, day]);
  }

  dayOn(day: string): boolean {
    return (this.ruleForm.controls.days.value ?? []).includes(day);
  }

  saveRule(): void {
    if (this.ruleForm.invalid) {
      this.ruleForm.markAllAsTouched();
      goToFirstMistake();
      return;
    }
    const v = this.ruleForm.getRawValue();
    const body = {
      name: v.name!, startDate: v.startDate!, endDate: v.endDate!,
      weekdays: (v.days ?? []).length ? (v.days ?? []).join(',') : null,
      rateItemId: v.appliesTo === 'item' ? Number(v.rateItemId) : null,
      category: v.appliesTo === 'category' ? v.category : null,
      percent: Number(v.percent), isActive: !!v.isActive,
    };
    this.saving = true;
    const request: any = this.editingRule ? this.pricing.updateRule(this.editingRule.priceRuleId, body) : this.pricing.createRule(body);
    request.subscribe({
      next: () => { this.saving = false; this.modal.dismissAll(); this.toast.success('Saved', 'Seasonal price saved.'); this.load(); },
      error: (e: any) => this.failed(e),
    });
  }

  removeRule(rule: PriceRule): void {
    Swal.fire({ icon: 'warning', titleText: `Delete "${rule.name}"?`, text: 'Quotes already made keep their prices.', showCancelButton: true, confirmButtonText: 'Delete', customClass: { confirmButton: 'ui-swal-danger' } }).then(a => {
      if (a.isConfirmed) {
        this.pricing.deleteRule(rule.priceRuleId).subscribe({ next: () => { this.toast.success('Deleted', 'Seasonal price removed.'); this.load(); } });
      }
    });
  }

  // ---- packages -----------------------------------------------------------------------------

  private lineGroup(line?: Partial<{ rateItemId: number | null; description: string; sacCode: string | null; unit: string; quantity: number; perGuest: boolean; unitPrice: number; discountPercent: number; gstRate: number }>) {
    return this.fb.group({
      rateItemId: [line?.rateItemId ?? null],
      description: [line?.description ?? '', [Validators.required, Validators.maxLength(300)]],
      sacCode: [line?.sacCode ?? ''],
      unit: [line?.unit ?? 'event'],
      quantity: [line?.quantity ?? 1, [Validators.required, Validators.min(0.001)]],
      perGuest: [line?.perGuest ?? false],
      unitPrice: [line?.unitPrice ?? 0, [Validators.required, Validators.min(0), Validators.max(MAX_PRICE)]],
      discountPercent: [line?.discountPercent ?? 0, [Validators.min(0), Validators.max(100)]],
      gstRate: [line?.gstRate ?? 18, Validators.required],
    });
  }

  openPackage(dialog, pack: SalesPackage | null = null): void {
    this.editingPackage = pack;
    this.packageForm.reset({ name: pack?.name ?? '', description: pack?.description ?? '', isActive: pack?.isActive ?? true });
    this.lineArray.clear();
    for (const line of pack?.lines ?? [this.blankLine()]) {
      this.lineArray.push(this.lineGroup(line));
    }
    this.modal.open(dialog, { size: 'xl', watchInputs: true });
  }

  private blankLine() {
    return { rateItemId: null, description: '', sacCode: '', unit: 'event', quantity: 1, perGuest: false, unitPrice: 0, discountPercent: 0, gstRate: 18 };
  }

  addLine(): void {
    this.lineArray.push(this.lineGroup(this.blankLine()));
  }

  removeLine(index: number): void {
    this.lineArray.removeAt(index);
  }

  /** Choosing a rate card item fills the line in; its price then follows the rate card (and seasons) when the package is used. */
  linkItem(index: number, id: string): void {
    const item = this.items.find(i => i.rateItemId === Number(id));
    const line = this.lineArray.at(index);
    if (!item) {
      line.patchValue({ rateItemId: null });
      return;
    }
    line.patchValue({ rateItemId: item.rateItemId, description: item.name, sacCode: item.sacCode ?? '', unit: item.unit, unitPrice: item.unitPrice, gstRate: item.gstRate });
  }

  itemLinked(index: number): boolean {
    return this.lineArray.at(index).value.rateItemId != null;
  }

  savePackage(): void {
    if (this.packageForm.invalid || !this.lineArray.length) {
      this.packageForm.markAllAsTouched();
      goToFirstMistake();
      return;
    }
    const v = this.packageForm.getRawValue();
    const body = {
      name: v.name!, description: v.description || null, isActive: !!v.isActive,
      lines: v.lines.map((l: any) => ({
        rateItemId: l.rateItemId != null ? Number(l.rateItemId) : null, description: l.description, sacCode: l.sacCode || null, unit: l.unit,
        quantity: Number(l.quantity), perGuest: !!l.perGuest, unitPrice: Number(l.unitPrice), discountPercent: Number(l.discountPercent || 0), gstRate: Number(l.gstRate),
      })),
    };
    this.saving = true;
    const request: any = this.editingPackage ? this.pricing.updatePackage(this.editingPackage.salesPackageId, body) : this.pricing.createPackage(body);
    request.subscribe({
      next: () => { this.saving = false; this.modal.dismissAll(); this.toast.success('Saved', 'Package saved.'); this.load(); },
      error: (e: any) => this.failed(e),
    });
  }

  removePackage(pack: SalesPackage): void {
    Swal.fire({ icon: 'warning', titleText: `Delete "${pack.name}"?`, text: 'Quotes already made keep their lines. To stop offering it, untick Offered instead.', showCancelButton: true, confirmButtonText: 'Delete', customClass: { confirmButton: 'ui-swal-danger' } }).then(a => {
      if (a.isConfirmed) {
        this.pricing.deletePackage(pack.salesPackageId).subscribe({ next: () => { this.toast.success('Deleted', 'Package removed.'); this.load(); } });
      }
    });
  }

  private failed(error: any): void {
    this.saving = false;
    this.cdr.markForCheck();
    Swal.fire({ icon: 'error', title: 'Could not save', text: apiErrorText(error, 'Please check the details.') });
  }
}
