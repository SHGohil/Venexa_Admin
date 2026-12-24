import { AfterViewInit, Directive, DoCheck, ElementRef, HostListener, Input, OnDestroy, OnInit, inject } from '@angular/core';
import { FormGroupDirective, NgControl } from '@angular/forms';
import { Subscription } from 'rxjs';
import { bringIntoView } from '../utils/bring-into-view';
import { goToFirstMistake } from '../utils/first-mistake';
import { isWrong } from '../validators/related-fields';

/* eslint-disable @angular-eslint/directive-selector -- these attach to markup every screen already has (the .ui-dd menus, role="tablist",
   form controls, form[formGroup]) so no template has to opt in; an app- attribute prefix would defeat that. */

// Backlog T38: keyboard and screen-reader behaviour that every screen should have, applied in one place rather than screen by screen.

/**
 * The header's account and notification menus (`.ui-dd`): they opened only on hover or keyboard focus, so a tap on a phone could
 * leave Sign out out of reach. Now the button opens and closes the menu (and says so with aria-expanded), and Esc, a click elsewhere,
 * choosing an item or moving focus away closes it.
 */
@Directive({ selector: '.ui-dd', standalone: false })
export class UiDropdownDirective implements AfterViewInit {
  private host = inject(ElementRef<HTMLElement>).nativeElement as HTMLElement;
  private trigger: HTMLElement | null = null;

  ngAfterViewInit(): void {
    this.trigger = this.host.querySelector(':scope > button');
    this.trigger?.setAttribute('aria-haspopup', 'true');
    this.trigger?.setAttribute('aria-expanded', 'false');
  }

  private set open(value: boolean) {
    this.host.classList.toggle('ui-dd-open', value);
    this.trigger?.setAttribute('aria-expanded', String(value));
  }

  private get open(): boolean {
    return this.host.classList.contains('ui-dd-open');
  }

  @HostListener('click', ['$event'])
  onClick(event: MouseEvent): void {
    const target = event.target as HTMLElement;
    if (this.trigger && this.trigger.contains(target)) {
      this.open = !this.open;
    } else if (target.closest('.ui-dd-link, a, button')) {
      this.open = false;   // an item was chosen
    }
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    if (this.open && !this.host.contains(event.target as Node)) this.open = false;
  }

  @HostListener('keydown.escape')
  onEscape(): void {
    if (!this.open) return;
    this.open = false;
    this.trigger?.focus();
  }

  @HostListener('focusout', ['$event'])
  onFocusOut(event: FocusEvent): void {
    if (event.relatedTarget && !this.host.contains(event.relatedTarget as Node)) this.open = false;
  }
}

/**
 * Every tab bar (`role="tablist"`): the selected tab says so (aria-selected, from the screen's own `ui-active`/`ui-on` class), only
 * it is a Tab stop, and the arrow keys, Home and End move between the tabs and choose them, as the ARIA tabs pattern expects.
 */
@Directive({ selector: '[role="tablist"]', standalone: false })
export class UiTabsDirective implements AfterViewInit, OnDestroy {
  private host = inject(ElementRef<HTMLElement>).nativeElement as HTMLElement;
  private observer?: MutationObserver;

  private get tabs(): HTMLElement[] {
    return Array.from(this.host.querySelectorAll<HTMLElement>('[role="tab"]')).filter(t => !t.hasAttribute('disabled'));
  }

  private sync = () => {
    const tabs = this.tabs;
    const selected = tabs.find(t => t.classList.contains('ui-active') || t.classList.contains('ui-on')) ?? null;
    tabs.forEach(t => {
      const on = t === selected;
      if (t.getAttribute('aria-selected') !== String(on)) t.setAttribute('aria-selected', String(on));
      const index = on || (!selected && t === tabs[0]) ? '0' : '-1';
      if (t.getAttribute('tabindex') !== index) t.setAttribute('tabindex', index);
    });
  };

  ngAfterViewInit(): void {
    this.sync();
    // the screens change the class when a tab is chosen (and add or remove tabs); keep the attributes in step
    this.observer = new MutationObserver(this.sync);
    this.observer.observe(this.host, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
  }

  ngOnDestroy(): void {
    this.observer?.disconnect();
  }

  @HostListener('keydown', ['$event'])
  onKey(event: KeyboardEvent): void {
    const tabs = this.tabs;
    const at = tabs.indexOf(document.activeElement as HTMLElement);
    if (at < 0) return;
    const next = event.key === 'ArrowRight' ? (at + 1) % tabs.length
      : event.key === 'ArrowLeft' ? (at - 1 + tabs.length) % tabs.length
      : event.key === 'Home' ? 0
      : event.key === 'End' ? tabs.length - 1
      : -1;
    if (next < 0) return;
    event.preventDefault();
    tabs[next].focus();
    tabs[next].click();
  }
}

/**
 * A row or card that opens something when clicked (`uiKeyClick`, with tabindex="0"): Enter and Space open it too (it answered Enter
 * only), and it looks clickable (`ui-clickable`: pointer and hover).
 */
@Directive({ selector: '[uiKeyClick]', standalone: false, host: { class: 'ui-clickable' } })
export class UiKeyClickDirective {
  private host = inject(ElementRef<HTMLElement>).nativeElement as HTMLElement;

  @HostListener('keydown', ['$event'])
  onKey(event: KeyboardEvent): void {
    if (event.target !== this.host || (event.key !== 'Enter' && event.key !== ' ')) return;
    event.preventDefault();
    this.host.click();
  }
}

/**
 * A grid of focusable cells (`uiGridNav`: the calendar, the special-dates picker): one Tab stop for the whole grid instead of one per cell, and the arrow keys
 * move between cells (left and right along a row, up and down the same column), Home and End to the ends of the row.
 */
@Directive({ selector: '[uiGridNav]', standalone: false })
export class UiGridNavDirective implements AfterViewInit, OnDestroy {
  /** Which elements are the cells. */
  @Input() uiGridNav = 'td[data-cell]';

  /** Which elements are the rows (a table's rows, or for example a month of day buttons). */
  @Input() uiGridRows = 'tr';

  private host = inject(ElementRef<HTMLElement>).nativeElement as HTMLElement;
  private observer?: MutationObserver;
  private current: HTMLElement | null = null;

  private rows(): HTMLElement[][] {
    return Array.from(this.host.querySelectorAll(this.uiGridRows))
      .map(r => Array.from(r.querySelectorAll<HTMLElement>(this.uiGridNav)))
      .filter(r => r.length > 0);
  }

  private sync = () => {
    const cells = this.rows().flat();
    if (!this.current || !cells.includes(this.current)) this.current = cells[0] ?? null;
    cells.forEach(c => { const i = c === this.current ? '0' : '-1'; if (c.getAttribute('tabindex') !== i) c.setAttribute('tabindex', i); });
  };

  ngAfterViewInit(): void {
    this.sync();
    this.observer = new MutationObserver(this.sync);
    this.observer.observe(this.host, { subtree: true, childList: true });
  }

  ngOnDestroy(): void {
    this.observer?.disconnect();
  }

  @HostListener('focusin', ['$event'])
  onFocus(event: FocusEvent): void {
    const cell = (event.target as HTMLElement).closest<HTMLElement>(this.uiGridNav);
    if (cell && this.host.contains(cell)) { this.current = cell; this.sync(); }
  }

  @HostListener('keydown', ['$event'])
  onKey(event: KeyboardEvent): void {
    const rows = this.rows();
    const r = rows.findIndex(row => row.includes(document.activeElement as HTMLElement));
    if (r < 0) return;
    const c = rows[r].indexOf(document.activeElement as HTMLElement);
    let target: HTMLElement | undefined;
    switch (event.key) {
      case 'ArrowRight': target = rows[r][c + 1]; break;
      case 'ArrowLeft': target = rows[r][c - 1]; break;
      case 'ArrowDown': target = rows[r + 1]?.[Math.min(c, rows[r + 1].length - 1)]; break;
      case 'ArrowUp': target = rows[r - 1]?.[Math.min(c, rows[r - 1].length - 1)]; break;
      case 'Home': target = rows[r][0]; break;
      case 'End': target = rows[r][rows[r].length - 1]; break;
      default: return;
    }
    event.preventDefault();
    if (target) { this.current = target; this.sync(); target.focus(); }
  }
}

/**
 * A reactive form field: when the screen shows it is wrong (invalid once touched), it says so to a screen reader (aria-invalid) and
 * points at the message under it (aria-describedby, the `.ui-err` in the same `.ui-field` or table cell), beside any help text the
 * field already points at.
 */
@Directive({
  selector: 'input[formControlName], select[formControlName], textarea[formControlName], input[formControl], select[formControl], textarea[formControl]',
  standalone: false,
})
export class UiFieldA11yDirective implements DoCheck {
  private host = inject(ElementRef<HTMLElement>).nativeElement as HTMLElement;
  private control = inject(NgControl, { self: true, optional: true });
  private last = '';
  private help: string | null | undefined;
  private static ids = 0;

  ngDoCheck(): void {
    const wrong = isWrong(this.control?.control);
    // most messages wait until the field is left (touched), after typing has already made it wrong, and the text can change with the error
    const now = wrong ? `wrong ${this.control!.touched} ${Object.keys(this.control!.errors ?? {})}` : 'right';
    if (now === this.last) return;
    this.last = now;
    // after this check has drawn (or removed) the message
    queueMicrotask(() => {
      if (wrong) this.host.setAttribute('aria-invalid', 'true'); else this.host.removeAttribute('aria-invalid');
      if (this.help === undefined) this.help = this.host.getAttribute('aria-describedby');
      const message = wrong ? this.host.closest('.ui-field, td')?.querySelector<HTMLElement>('.ui-err') : null;
      if (message && !message.id) message.id = `ui-err-${++UiFieldA11yDirective.ids}`;
      const describedBy = [message?.id, this.help].filter(Boolean).join(' ');
      if (describedBy) this.host.setAttribute('aria-describedby', describedBy); else this.host.removeAttribute('aria-describedby');
    });
  }
}

/** A reactive form that is submitted with mistakes goes to the first field that is wrong. A Save outside the form calls the same helper. */
@Directive({ selector: 'form[formGroup]', standalone: false })
export class UiFocusInvalidDirective implements OnInit, OnDestroy {
  private host = inject(ElementRef<HTMLElement>).nativeElement as HTMLElement;
  private form = inject(FormGroupDirective, { self: true });
  private sub?: Subscription;

  ngOnInit(): void {
    this.sub = this.form.ngSubmit.subscribe(() => {
      if (this.form.invalid) goToFirstMistake(this.host);
    });
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
  }
}

/**
 * A strip of links or buttons that slides sideways on a small screen (tab bars, filters, and `uiStrip`: the settings tabs, the
 * calendar's months): the chosen one is in sight when the strip appears, when another is chosen and when the screen is turned.
 */
@Directive({ selector: '[uiStrip], .ui-tabs, .ui-seg', standalone: false })
export class UiStripDirective implements AfterViewInit, OnDestroy {
  private host = inject(ElementRef<HTMLElement>).nativeElement as HTMLElement;
  private chosen?: MutationObserver;
  private size?: ResizeObserver;
  private item: HTMLElement | null = null;

  private show = () => {
    const item = this.host.querySelector<HTMLElement>('[aria-current="page"], [aria-pressed="true"], [aria-selected="true"]');
    if (!item) return;
    if (item !== this.item) {
      if (this.item) this.size?.unobserve(this.item);
      this.size?.observe(item);   // the font arrives a moment later and makes it wider
      this.item = item;
    }
    bringIntoView(this.host, item, 'across');
  };

  ngAfterViewInit(): void {
    this.chosen = new MutationObserver(this.show);
    this.chosen.observe(this.host, { subtree: true, attributes: true, attributeFilter: ['aria-current', 'aria-pressed', 'aria-selected'] });
    this.size = new ResizeObserver(this.show);   // also runs once now, and when a folded strip opens
    this.size.observe(this.host);
  }

  ngOnDestroy(): void {
    this.chosen?.disconnect();
    this.size?.disconnect();
  }
}

export const A11Y_DIRECTIVES = [UiDropdownDirective, UiTabsDirective, UiStripDirective, UiKeyClickDirective, UiGridNavDirective, UiFieldA11yDirective, UiFocusInvalidDirective];
