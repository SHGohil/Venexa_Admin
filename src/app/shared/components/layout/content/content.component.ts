import { AfterViewInit, Component, OnInit, ChangeDetectionStrategy, DoCheck, ElementRef, Injector, ViewChild, afterNextRender, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router'
import * as feather from 'feather-icons';
import { LayoutService } from '../../../services/layout.service';
import { NavService } from '../../../services/nav.service';

@Component({
    selector: 'app-content',
    templateUrl: './content.component.html',
    styleUrls: ['./content.component.scss'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class ContentComponent implements OnInit, AfterViewInit, DoCheck {

  /**
   * Collapsing or expanding the desktop rail (luxe skin). The grid column changes once (a single layout pass) and the
   * main area is then slid from where it was to where it now is with a transform (FLIP), so the page is not laid out
   * again on every frame as a grid-column transition would do (measured in Phase 03). Phones use the drawer instead.
   */
  @ViewChild('main') private main?: ElementRef<HTMLElement>;
  private readonly injector = inject(Injector);
  private lastCollapsed?: boolean;

  ngDoCheck(): void {
    const now = this.navServices.collapseSidebar;
    if (this.lastCollapsed === undefined) { this.lastCollapsed = now; return; }
    if (now === this.lastCollapsed) { return; }
    this.lastCollapsed = now;
    const el = this.main?.nativeElement;
    const luxe = document.documentElement.classList.contains('vx-luxe');
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!el || !luxe || reduce || window.innerWidth < 992) { return; }
    // ngDoCheck runs before this component's template applies the new class: measure the old position now
    const before = el.getBoundingClientRect().left;
    afterNextRender(() => {
      const dx = before - el.getBoundingClientRect().left;
      if (Math.abs(dx) < 1) { return; }
      const ms = parseFloat(getComputedStyle(el).getPropertyValue('--dur-nav')) || 250;
      el.animate([{ transform: `translateX(${dx}px)` }, { transform: 'none' }], { duration: ms, easing: 'cubic-bezier(.65, 0, .35, 1)' });
    }, { injector: this.injector });
  }

  constructor(private route: ActivatedRoute, public navServices: NavService,
    public layout: LayoutService) {

      this.route.queryParams.subscribe((params) => {
        this.layout.config.settings.layout = params.layout ? params.layout : this.layout.config.settings.layout
      })
  }

  ngAfterViewInit() {
    setTimeout(() => {
      feather.replace();
    });
  }

  get layoutClass() {
    switch(this.layout.config.settings.layout){
      case "Dubai":
        return "compact-wrapper"
      case "London":
        return "only-body"
      case "Seoul":
        return "compact-wrapper modern-type"
      case "LosAngeles":
        return this.navServices.horizontal ? "horizontal-wrapper material-type" : "compact-wrapper material-type"
      case "Paris":
        return "compact-wrapper dark-sidebar"
      case "Tokyo":
        return "compact-sidebar"
      case "Madrid":
        return "compact-wrapper color-sidebar"
      case "Moscow":
        return "compact-sidebar compact-small"
      case "NewYork":
        return "compact-wrapper box-layout"
      case "Singapore":
        return this.navServices.horizontal ? "horizontal-wrapper enterprice-type" : "compact-wrapper enterprice-type"
      case "Rome":
        return "compact-sidebar compact-small material-icon"
      case "Barcelona":
        return this.navServices.horizontal ? "horizontal-wrapper enterprice-type advance-layout" : "compact-wrapper enterprice-type advance-layout"
      case "horizontal-wrapper":
        return this.navServices.horizontal ? "horizontal-wrapper" : "compact-wrapper"
      default:
        return "compact-wrapper"
    }
  }
  
  ngOnInit() {
    
  }

}
