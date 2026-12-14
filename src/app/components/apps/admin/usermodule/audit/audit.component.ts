import { Latest } from 'src/app/shared/utils/latest';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { AuditRow, AuditService } from 'src/app/shared/services/audit.service';

/** The access log screen (/settings/audit): newest first, filterable by kind of change. */
import { savedPageSize } from 'src/app/shared/components/pager/pager.component';
@Component({
  selector: 'app-audit',
  templateUrl: './audit.component.html',
  styleUrls: ['./audit.component.scss'],
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class AuditComponent implements OnInit {
  private audit = inject(AuditService);
  private cdr = inject(ChangeDetectorRef);

  pageSize = savedPageSize();

  readonly filters = [
    { label: 'All changes', value: '' },
    { label: 'Roles', value: 'role.' },
    { label: 'Permissions', value: 'role.permissions' },
    { label: 'Users', value: 'user.' },
  ];

  rows: AuditRow[] = [];
  total = 0;
  page = 1;
  filter = '';
  loading = true;
  /** The page could not be loaded: said as such, not as "nothing recorded". */
  failed = false;

  ngOnInit(): void {
    this.load(1);
  }

  get pageCount(): number {
    return Math.max(1, Math.ceil(this.total / this.pageSize));
  }

  setFilter(value: string): void {
    this.filter = value;
    this.load(1);
  }

  /** One page answer at a time: a slower answer for the filter left behind showed under the new one. */
  private readonly latest = new Latest();

  load(page: number): void {
    this.loading = true;
    this.failed = false;
    this.latest.run(this.audit.page(page, this.pageSize, this.filter), {
      next: result => {
        this.rows = result.items;
        this.total = result.total;
        this.page = page;
        this.loading = false;
        this.cdr.markForCheck();
      },
      error: () => {
        // the error and the previous filter's rows used to show together (review A12)
        this.rows = [];
        this.total = 0;
        this.loading = false;
        this.failed = true;
        this.cdr.markForCheck();
      },
    });
  }

  /** The first and last entry shown, for "Showing 26–50 of 399". */
  get firstShown(): number { return this.total ? (this.page - 1) * this.pageSize + 1 : 0; }
  get lastShown(): number { return Math.min(this.total, (this.page - 1) * this.pageSize + this.rows.length); }

  /**
   * A tone for the action's badge (the words are the API's): red for someone losing the right to sign in, blue for a change to who
   * may do what, neutral for everything else.
   */
  tone(action: string): string {
    if (/^user\.(locked|deleted|deactivated)/.test(action)) { return 'ui-lost'; }
    if (/^role\.|^user\.(role|permissions|created|activated)/.test(action)) { return 'ui-open'; }
    return 'ui-neutral';
  }

  /** "user.role.changed" -> "User role changed". */
  describe(action: string): string {
    const text = action.replace(/\./g, ' ');
    return text.charAt(0).toUpperCase() + text.slice(1);
  }
}
