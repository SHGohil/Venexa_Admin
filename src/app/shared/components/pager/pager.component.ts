import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from "@angular/core";

/** The rows-per-page choices offered under every list. */
export const PAGE_SIZES = [10, 25, 50, 100];
const KEY = "vx.pageSize";

/** The person's chosen rows per page (one choice for every list, kept in this browser), 25 until they pick. */
export function savedPageSize(): number {
  try {
    const n = Number(localStorage.getItem(KEY));
    return PAGE_SIZES.includes(n) ? n : 25;
  } catch {
    return 25;
  }
}

function savePageSize(n: number): void {
  try { localStorage.setItem(KEY, String(n)); } catch { /* storage blocked: the choice lasts for this page only */ }
}

/**
 * Paging for a list that is already in the browser (one day's bookings, the rate card, the users...).
 * `rows(all)` returns the current page; the page number is clamped, never written back, so a filter that
 * shortens the list simply shows its last page. Call `reset()` when a search or filter changes.
 */
export class ClientPage {
  page = 1;
  size = savedPageSize();

  rows<T>(all: readonly T[] | null | undefined): T[] {
    const list = all ?? [];
    const count = Math.max(1, Math.ceil(list.length / this.size));
    const page = Math.min(Math.max(1, this.page), count);
    return list.slice((page - 1) * this.size, page * this.size);
  }

  reset(): void { this.page = 1; }

  setSize(n: number): void { this.size = n; this.page = 1; }
}

/**
 * The pager under a list: "1–25 of 120", Previous / Next and "Rows per page". Works the same for lists paged by the
 * server (`(pageChange)` asks for that page) and lists paged in the browser (`ClientPage`). Hidden while everything
 * fits in the smallest page, so short lists stay clean.
 */
@Component({
  selector: "app-pager",
  templateUrl: "./pager.component.html",
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class PagerComponent {
  @Input() page = 1;
  @Input() total = 0;
  @Input() pageSize = 25;
  /** What the rows are, for the spoken label ("Pages of customers"). */
  @Input() label = "";
  @Output() pageChange = new EventEmitter<number>();
  @Output() pageSizeChange = new EventEmitter<number>();

  readonly sizes = PAGE_SIZES;

  get visible(): boolean { return this.total > PAGE_SIZES[0]; }
  get pageCount(): number { return Math.max(1, Math.ceil(this.total / this.pageSize)); }
  get current(): number { return Math.min(Math.max(1, this.page), this.pageCount); }
  get first(): number { return this.total ? (this.current - 1) * this.pageSize + 1 : 0; }
  get last(): number { return Math.min(this.total, this.current * this.pageSize); }

  go(page: number): void {
    if (page >= 1 && page <= this.pageCount && page !== this.current) this.pageChange.emit(page);
  }

  choose(value: string): void {
    const n = Number(value);
    if (!PAGE_SIZES.includes(n) || n === this.pageSize) return;
    savePageSize(n);
    this.pageSizeChange.emit(n);
  }
}
