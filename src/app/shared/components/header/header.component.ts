import { Component, OnInit, DOCUMENT, inject, ChangeDetectionStrategy, HostListener, TemplateRef, ViewChild, ElementRef } from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { NavigationEnd, Router } from "@angular/router";
import { Title } from "@angular/platform-browser";
import { filter } from "rxjs";
import { HttpClient } from "@angular/common/http";
import { skipGlobalErrorDialog } from "../../interceptors/http-error.context";
import { ModalRef, ModalService } from "../../services/modal.service";

import { Menu, NavService } from "../../services/nav.service";
import { LayoutService } from "../../services/layout.service";
import { environment } from "../../../../environments/environment";
import { PermissionService } from "../../services/permission.service";
import { PrototypeSkinService } from "../../services/prototype-skin.service";

import { SETTINGS_GROUPS } from "../../../components/apps/admin/usermodule/settings-nav/settings-groups";

/** The settings screens, shown in the breadcrumb under All settings. */
const SETTINGS_PATHS = new Set(SETTINGS_GROUPS.flatMap(g => g.links.map(l => l.path)));

@Component({
    selector: "app-header",
    templateUrl: "./header.component.html",
    styleUrls: ["./header.component.scss"],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class HeaderComponent implements OnInit {
  layout = inject(LayoutService);
  navServices = inject(NavService);
  private modal = inject(ModalService);
  private router = inject(Router);
  private document = inject(DOCUMENT);

  public elem: any;
  public dark = false;

  /** The quick finder (Ctrl K): every page this person may open, filtered as they type. */
  query = "";
  selected = 0;
  results: PaletteItem[] = [];
  private pages: PaletteItem[] = [];
  @ViewChild("palette", { static: true }) private palette?: TemplateRef<unknown>;

  readonly skin = inject(PrototypeSkinService);
  readonly perm = inject(PermissionService);
  readonly supportContact = environment.supportContact;
  /** Without a support contact in config.json: the venue's administrators to ask, from the API. */
  administrators: { name: string | null; email: string | null }[] = [];
  private readonly http = inject(HttpClient);
  /** The staff app's and the API's builds, for the Help menu: "1.0.0 · app abc1234 · server def5678" (review GL-13). */
  versionText: string | null = null;

  /** The breadcrumb's current page: its name fades in on each navigation (Web Animations, motion tokens). */
  @ViewChild("crumbCurrent") private crumbCurrent?: ElementRef<HTMLElement>;
  private readonly crumbFade = inject(Router).events
    .pipe(filter(e => e instanceof NavigationEnd), takeUntilDestroyed())
    .subscribe(() => this.fadeCrumb());

  private fadeCrumb(): void {
    const el = this.crumbCurrent?.nativeElement;
    if (!el || !this.skin.active() || matchMedia("(prefers-reduced-motion: reduce)").matches) { return; }
    const ms = parseFloat(getComputedStyle(el).getPropertyValue("--motion-standard")) || 200;
    el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: ms, easing: "cubic-bezier(.2, 0, 0, 1)" });
  }

  private readonly titles = inject(Title);

  /** The menu item the current page belongs to (the longest menu path the URL starts with). */
  private get menuItem(): Menu | undefined {
    const url = this.router.url.split(/[?#]/)[0];
    const items = ((this.navServices.items.value as Menu[]) ?? []).filter(i => i.path && (url === i.path || url.startsWith(i.path + "/")));
    return items.sort((a, b) => b.path!.length - a.path!.length)[0];
  }

  /** On a detail page (e.g. /payments/event/12) the menu page it belongs to, shown as a link back to it. */
  get crumbParent(): Menu | undefined {
    const item = this.menuItem;
    const url = this.router.url.split(/[?#]/)[0];
    if (item && url !== item.path) { return item; }
    // a settings screen sits under "All settings" (the overview at /settings), when the person may open it
    if (item && SETTINGS_PATHS.has(item.path!)) {
      return ((this.navServices.items.value as Menu[]) ?? []).find(i => i.path === '/settings');
    }
    return undefined;
  }

  /** The current page's name: its menu title, or on a detail page the route's own title ("Event payments"). */
  get crumbTitle(): string {
    const item = this.menuItem;
    const routeTitle = (this.titles.getTitle() || "").replace(/\s*·\s*TithiBook\s*$/, "").trim();
    const url = this.router.url.split(/[?#]/)[0];
    if (item && (!this.crumbParent || url === item.path)) { return item.title ?? routeTitle; }
    return routeTitle || item?.title || "TithiBook";
  }

  @ViewChild("menuButton") private menuButton?: { nativeElement: HTMLElement };

  /** On a phone the menu is a drawer over the page: Esc closes it and puts focus back on the menu button (T38). */
  @HostListener("document:keydown.escape")
  onEscape() {
    if (window.innerWidth <= 991 && !this.navServices.collapseSidebar && !this.document.querySelector(".cdk-overlay-container .ui-modal-pane, .cdk-dialog-container")) {
      this.navServices.collapseSidebar = true;
      this.menuButton?.nativeElement.focus();
    }
  }

  @HostListener("document:keydown", ["$event"])
  onShortcut(event: KeyboardEvent) {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
      event.preventDefault();
      if (this.palette) {
        void this.openPalette(this.palette);
      }
    }
  }

  async openPalette(template: TemplateRef<unknown>) {
    // a form open in a dialog is not thrown away by a shortcut: ask first when it holds unsaved changes
    if (!(await this.modal.dismissAllAsking())) return;
    this.palette = template;
    let group = "";
    this.pages = [];
    for (const item of this.navServices.items.value as Menu[]) {
      if (item.headTitle1) {
        group = item.headTitle1;
      } else if (item.path) {
        this.pages.push({ path: item.path, title: item.title ?? "", icon: item.icon ?? "file", group: group || "General" });
      }
    }
    this.query = "";
    this.onQuery("");
    this.modal.open(template, { size: "md" });
    setTimeout(() => this.document.getElementById("paletteInput")?.focus(), 50);
  }

  onQuery(value: string) {
    this.query = value;
    const words = value.toLowerCase().split(/\s+/).filter(w => !!w);
    this.results = this.pages.filter(p => words.every(w => (p.title + " " + p.group).toLowerCase().includes(w)));
    this.selected = 0;
  }

  onKey(event: KeyboardEvent, modal: ModalRef) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      this.selected = Math.min(this.selected + 1, this.results.length - 1);
      this.revealSelected();
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      this.selected = Math.max(this.selected - 1, 0);
      this.revealSelected();
    } else if (event.key === "Enter" && this.results[this.selected]) {
      event.preventDefault();
      this.go(this.results[this.selected], modal);
    }
  }

  /** Keeps the highlighted page in view when the arrows move past the visible part of the list. */
  private revealSelected() {
    setTimeout(() => this.document.getElementById(`palette-opt-${this.selected}`)?.scrollIntoView({ block: "nearest" }));
  }

  go(item: PaletteItem, modal: ModalRef) {
    modal.close();
    this.router.navigate([item.path]);
  }

  ngOnInit() {
    this.elem = document.documentElement;
    let saved: string | null = null;
    try { saved = localStorage.getItem("theme"); } catch { /* storage blocked */ }
    if (saved) {
      this.elem.dataset.theme = saved;
    }
    this.dark = this.isDark();
    this.loadVersions();
    if (!this.supportContact) {
      this.http.get<{ name: string | null; email: string | null }[]>(`${environment.backendAPIURL}/me/administrators`, { context: skipGlobalErrorDialog() })
        .subscribe({ next: list => { this.administrators = (list ?? []).filter(a => a.name || a.email); }, error: () => {} });
    }
  }

  private loadVersions(): void {
    let app: { version?: string; commit?: string | null } | null = null;
    let server: string | null = null;
    const show = () => {
      const parts = [app?.version ? `Version ${app.version}` : null, app?.commit ? `app ${app.commit}` : null,
        server ? `server ${server.includes('+') ? server.split('+')[1] : server}` : null].filter(Boolean);
      this.versionText = parts.length ? parts.join(' · ') : null;
    };
    this.http.get<{ version?: string; commit?: string | null }>('assets/build.json', { context: skipGlobalErrorDialog() }).subscribe({ next: b => { app = b; show(); }, error: () => {} });
    this.http.get<{ version: string }>(`${environment.backendAPIURL}/me/version`, { context: skipGlobalErrorDialog() }).subscribe({ next: v => { server = v.version; show(); }, error: () => {} });
  }

  /** Light/dark lives on <html data-theme>; with nothing stored it follows the OS setting. */
  private isDark(): boolean {
    const set = this.elem.dataset.theme;
    return set ? set === "dark" : window.matchMedia("(prefers-color-scheme: dark)").matches;
  }

  toggleTheme() {
    this.elem.dataset.theme = this.isDark() ? "light" : "dark";
    this.dark = this.isDark();
    try { localStorage.setItem("theme", this.elem.dataset.theme); } catch { /* storage blocked */ }
  }

  sidebarToggle() {
    this.navServices.collapseSidebar = !this.navServices.collapseSidebar;
    this.navServices.megaMenu = false;
    this.navServices.levelMenu = false;
  }
}

interface PaletteItem {
  path: string;
  title: string;
  icon: string;
  group: string;
}
