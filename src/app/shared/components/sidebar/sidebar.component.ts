import { Component, ElementRef, Injector, ViewEncapsulation, HostListener, ChangeDetectionStrategy, afterNextRender, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { Menu, NavService } from '../../services/nav.service';
import { LayoutService } from '../../services/layout.service';
import { PermissionService } from '../../services/permission.service';
import { PrototypeSkinService } from '../../services/prototype-skin.service';
import { bringIntoView } from '../../utils/bring-into-view';

/** One heading of NavService's menu and the items under it (the sidebar shows each as a collapsible group). */
export interface NavGroup { key: string; label: string; items: Menu[]; }

@Component({
    selector: 'app-sidebar',
    templateUrl: './sidebar.component.html',
    styleUrls: ['./sidebar.component.scss'],
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class SidebarComponent {
  private router = inject(Router);
  navServices = inject(NavService);
  layout = inject(LayoutService);



  public iconSidebar;
  public menuItems: Menu[];

  // For Horizontal Menu
  public margin: any = 0;
  public width: any = window.innerWidth;
  public leftArrowNone: boolean = true;
  public rightArrowNone: boolean = false;

  /** PROTOTYPE luxe sidebar: items above the first heading (the dashboard), then the headings as collapsible groups. */
  topItems: Menu[] = [];
  groups: NavGroup[] = [];
  /** The menu item of the page on screen. */
  current?: Menu;
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly injector = inject(Injector);
  /** Groups opened or closed by hand; otherwise the group holding the current page is open. */
  private openState = new Map<string, boolean>();
  userName = '';
  readonly skin = inject(PrototypeSkinService);
  readonly perm = inject(PermissionService);

  get initials(): string {
    return (this.userName || '?').trim().slice(0, 2).toUpperCase();
  }

  constructor() {
    try {
      this.userName = JSON.parse(localStorage.getItem('user') ?? 'null')?.userdata?.userName ?? '';
    } catch {
      this.userName = '';
    }
    // Both streams are long-lived: navServices.items is a BehaviorSubject and
    // router.events never completes. takeUntilDestroyed ends them with the
    // component.
    //
    // These used to be nested, so every emission of `items` opened another
    // router.events subscription and none were ever closed - the leak
    // compounded with each menu change. They are now independent.
    this.navServices.items
      .pipe(takeUntilDestroyed())
      .subscribe(menuItems => {
        this.menuItems = menuItems;
        this.buildGroups(menuItems);
        this.showCurrent();
      });

    this.router.events
      .pipe(takeUntilDestroyed())
      .subscribe((event) => {
        if (event instanceof NavigationEnd) { this.showCurrent(); }
        const menuItems = this.menuItems;
        if (menuItems && event instanceof NavigationEnd) {
          menuItems.filter(items => {
            if (items.path === event.url) {
              this.setNavActive(items);
            }
            if (!items.children) { return false; }
            items.children.filter(subItems => {
              if (subItems.path === event.url) {
                this.setNavActive(subItems);
              }
              if (!subItems.children) { return false; }
              subItems.children.filter(subSubItems => {
                if (subSubItems.path === event.url) {
                  this.setNavActive(subSubItems);
                }
              });
            });
          });
        }
      });
  }

  private buildGroups(items: Menu[]) {
    this.topItems = [];
    this.groups = [];
    let current: NavGroup | null = null;
    for (const item of items ?? []) {
      if (item.headTitle1) {
        current = { key: item.headTitle1.toLowerCase().replace(/\s+/g, '-'), label: item.headTitle1, items: [] };
        this.groups.push(current);
      } else if (current) {
        current.items.push(item);
      } else {
        this.topItems.push(item);
      }
    }
    this.groups = this.groups.filter(g => g.items.length);
  }

  isOpen(group: NavGroup): boolean {
    const set = this.openState.get(group.key);
    if (set !== undefined) { return set; }
    // open by default: the group holding the current page; on a page outside every group (the dashboard), the first group
    const holder = this.groups.find(g => g.items.includes(this.current!));
    return holder ? holder === group : group === this.groups[0];
  }

  /** Marks the item of the page on screen, and scrolls the menu to it when it is out of sight (after a refresh, or from a link). */
  private showCurrent() {
    this.current = this.navServices.itemFor(this.router.url);
    afterNextRender(() => {
      const menu = this.host.querySelector<HTMLElement>('.ui-sidebar');
      if (!menu) { return; }
      // its group may still be opening, and another closing: wait for that, or the place is wrong
      const moving = menu.getAnimations({ subtree: true }).filter(a => (a as CSSTransition).transitionProperty === 'grid-template-rows');
      void Promise.allSettled(moving.map(a => a.finished)).then(() => {
        const link = menu.querySelector<HTMLElement>('[aria-current="page"]');
        if (link) { bringIntoView(menu, link, 'down'); }
      });
    }, { injector: this.injector });
  }

  toggleGroup(group: NavGroup) {
    this.openState.set(group.key, !this.isOpen(group));
  }

  @HostListener('window:resize', ['$event'])
  onResize(event) {
    this.width = event.target.innerWidth - 500;
  }

  sidebarToggle() {
    this.navServices.collapseSidebar = !this.navServices.collapseSidebar;
  }

  // Active Nave state
  setNavActive(item) {
    this.menuItems.filter(menuItem => {
      if (menuItem !== item) {
        menuItem.active = false;
      }
      if (menuItem.children && menuItem.children.includes(item)) {
        menuItem.active = true;
      }
      if (menuItem.children) {
        menuItem.children.filter(submenuItems => {
          if (submenuItems.children && submenuItems.children.includes(item)) {
            menuItem.active = true;
            submenuItems.active = true;
          }
        });
      }
    });
  }

  // Click Toggle menu
  toggletNavActive(item) {
    if (!item.active) {
      this.menuItems.forEach(a => {
        if (this.menuItems.includes(item)) {
          a.active = false;
        }
        if (!a.children) { return false; }
        a.children.forEach(b => {
          if (a.children.includes(item)) {
            b.active = false;
          }
        });
      });
    }
    item.active = !item.active;
  }


  // For Horizontal Menu
  scrollToLeft() {
    if (this.margin >= -this.width) {
      this.margin = 0;
      this.leftArrowNone = true;
      this.rightArrowNone = false;
    } else {
      this.margin += this.width;
      this.rightArrowNone = false;
    }
  }

  scrollToRight() {
    if (this.margin <= -3051) {
      this.margin = -3464;
      this.leftArrowNone = false;
      this.rightArrowNone = true;
    } else {
      this.margin += -this.width;
      this.leftArrowNone = false;
    }
  }
}
