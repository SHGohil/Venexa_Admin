import { ChangeDetectionStrategy, ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { Latest } from 'src/app/shared/utils/latest';
import { HttpErrorResponse } from '@angular/common/http';
import { CancellationReport, CancellationsService } from 'src/app/shared/services/cancellations.service';

/** Cancellations made in a period: what each booking was worth, what was kept, and what is to be (or was) refunded. */
import { ClientPage } from 'src/app/shared/components/pager/pager.component';
import { apiErrorText } from 'src/app/shared/utils/api-error';
@Component({
  selector: 'app-cancellations',
  templateUrl: './cancellations.component.html',
  styleUrls: ['./cancellations.component.scss'],
  standalone: false,
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class CancellationsComponent implements OnInit {
  /** Page of the cancellations on screen (rows per page is chosen under the list). */
  pg = new ClientPage();
  private api = inject(CancellationsService);
  private cdr = inject(ChangeDetectorRef);

  from = CancellationsComponent.day(-90);
  to = CancellationsComponent.day(0);
  report: CancellationReport | null = null;
  loading = false;
  error: string | null = null;

  /** A calendar day `offset` days from today, as yyyy-MM-dd in local time. */
  static day(offset: number): string {
    const d = new Date();
    d.setDate(d.getDate() + offset);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  ngOnInit(): void {
    this.load();
  }

  private readonly latest = new Latest();

  load(): void {
    this.loading = true;
    this.error = null;
    // One answer at a time, and none kept from earlier dates under an error (review N-FE-54 to N-FE-62).
    this.latest.run(this.api.report(this.from, this.to), {
      next: r => { this.report = r; this.loading = false; this.cdr.markForCheck(); },
      error: (e: HttpErrorResponse) => {
        this.report = null;
        this.loading = false;
        this.error = apiErrorText(e, 'The report could not be loaded.');
        this.cdr.markForCheck();
      },
    });
  }
}
