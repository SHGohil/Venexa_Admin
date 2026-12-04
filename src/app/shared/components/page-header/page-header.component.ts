import { Component, Input, ChangeDetectionStrategy, inject } from '@angular/core';
import { Router } from '@angular/router';
import { Menu, NavService } from '../../services/nav.service';

// One page-title pattern instead of every screen inventing its own heading
// markup (a bare <h4>, an <h5> stuffed inside a card-header, an invalid-case
// <H6>...). Primary action (e.g. "Add Users") is passed as projected content
// so each screen keeps its own click handler.
@Component({
    selector: 'app-page-header',
    templateUrl: './page-header.component.html',
    styleUrls: ['./page-header.component.scss'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class PageHeaderComponent {
  /** Optional small-caps line above the title. Without it, the menu group the page belongs to ("Sales", "Finance"). */
  @Input() kicker?: string;

  private readonly nav = inject(NavService);
  private readonly router = inject(Router);

  /** The kicker shown: the one given, or the heading of the menu group that holds the current page. */
  get area(): string {
    if (this.kicker !== undefined) { return this.kicker; }
    const url = this.router.url.split(/[?#]/)[0];
    let heading = '';
    let best: { path: string; heading: string } | null = null;
    for (const item of (this.nav.items.value as Menu[]) ?? []) {
      if (item.headTitle1) { heading = item.headTitle1; continue; }
      const p = item.path ?? '';
      if (p && (url === p || url.startsWith(p + '/')) && (!best || p.length > best.path.length)) {
        best = { path: p, heading };
      }
    }
    return best?.heading ?? '';
  }
  @Input() title = '';
  @Input() subtitle?: string;
}
