import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { AuditRow, AuditService } from 'src/app/shared/services/audit.service';

/** The access log screen (/settings/audit): newest first, filterable by kind of change. */
@Component({
  selector: 'app-audit',
  templateUrl: './audit.component.html',
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class AuditComponent implements OnInit {
  readonly pageSize = 50;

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

  constructor(private audit: AuditService, private cdr: ChangeDetectorRef) {}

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

  load(page: number): void {
    this.loading = true;
    this.audit.page(page, this.pageSize, this.filter).subscribe({
      next: result => {
        this.rows = result.items;
        this.total = result.total;
        this.page = page;
        this.loading = false;
        this.cdr.markForCheck();
      },
      error: () => {
        this.loading = false;
        this.cdr.markForCheck();
      },
    });
  }

  /** "user.role.changed" -> "User role changed". */
  describe(action: string): string {
    const text = action.replace(/\./g, ' ');
    return text.charAt(0).toUpperCase() + text.slice(1);
  }
}
