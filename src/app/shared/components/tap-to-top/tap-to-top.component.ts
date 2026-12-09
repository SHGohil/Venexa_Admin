import { Component, HostListener, ChangeDetectionStrategy, inject } from '@angular/core';
import { ViewportScroller } from '@angular/common';

@Component({
    selector: 'app-tap-to-top',
    templateUrl: './tap-to-top.component.html',
    styleUrls: ['./tap-to-top.component.scss'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class TapToTopComponent {
  private viewScroller = inject(ViewportScroller);

  
  public show: boolean = false;

  // @HostListener Decorator
  @HostListener("window:scroll", [])
  onWindowScroll() {
    const number = window.pageYOffset || document.documentElement.scrollTop || document.body.scrollTop || 0;
  	if (number > 600) { 
  	  this.show = true;
  	} else {
  	  this.show = false;
  	}
  }

  tapToTop() {
  	this.viewScroller.scrollToPosition([0, 0]);
  	// focus follows to the top too, or the next Tab jumps back down the page
  	(document.querySelector<HTMLElement>('main, [role="main"], .ui-content'))?.focus?.({ preventScroll: true });
  }

}
