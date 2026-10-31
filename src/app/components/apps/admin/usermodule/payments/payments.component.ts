import { ChangeDetectionStrategy, ChangeDetectorRef, Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { Subject, debounceTime, distinctUntilChanged } from 'rxjs';
import { OutstandingRow, PaymentsService } from 'src/app/shared/services/payments.service';
import { PermissionService } from 'src/app/shared/services/permission.service';

/** Who still owes money and who is overdue, worst first, plus a way to open any event's ledger. */
@Component({
  selector: 'app-payments',
  templateUrl: './payments.component.html',
  styleUrls: ['./payments.component.scss'],
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class PaymentsComponent implements OnInit {
  rows: OutstandingRow[] = [];
  loading = true;

  term = '';
  choices: { eventsId: number; guestName: string | null; phonenumber: string | null; eventDate: string | null }[] = [];
  searching = false;

  private readonly typed$ = new Subject<string>();
  private readonly destroyRef = inject(DestroyRef);

  constructor(private payments: PaymentsService, private router: Router, private cdr: ChangeDetectorRef, public perm: PermissionService) {}

  ngOnInit(): void {
    this.typed$.pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef)).subscribe(term => this.find(term));
    this.payments.outstanding().subscribe({
      next: rows => { this.rows = rows; this.loading = false; this.cdr.markForCheck(); },
      error: () => { this.loading = false; this.cdr.markForCheck(); },
    });
  }

  get totalBalance(): number {
    return this.rows.reduce((sum, r) => sum + r.balance, 0);
  }

  get totalOverdue(): number {
    return this.rows.reduce((sum, r) => sum + r.overdue, 0);
  }

  onTerm(term: string): void {
    this.term = term;
    this.typed$.next(term);
  }

  private find(term: string): void {
    if (term.trim().length < 2) { this.choices = []; this.cdr.markForCheck(); return; }
    this.searching = true;
    this.payments.eventSearch(term.trim()).subscribe({
      next: choices => { this.choices = choices; this.searching = false; this.cdr.markForCheck(); },
      error: () => { this.searching = false; this.cdr.markForCheck(); },
    });
  }

  open(eventId: number): void {
    this.router.navigate(['/admin/payments/event', eventId]);
  }

  tagClass(status: string): string {
    return status === 'Overdue' ? 'pay-overdue' : status === 'Paid' ? 'pay-paid' : 'pay-part';
  }
}
