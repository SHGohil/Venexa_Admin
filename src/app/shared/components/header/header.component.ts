import { Component, OnInit, Inject, DOCUMENT, ChangeDetectionStrategy, HostListener, TemplateRef, ViewChild } from "@angular/core";
import { Router } from "@angular/router";
import { ModalRef, ModalService } from "../../services/modal.service";

import { Menu, NavService } from "../../services/nav.service";
import { LayoutService } from "../../services/layout.service";

@Component({
    selector: "app-header",
    templateUrl: "./header.component.html",
    styleUrls: ["./header.component.scss"],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class HeaderComponent implements OnInit {
  public elem: any;
  public dark = false;

  /** The quick finder (Ctrl K): every page this person may open, filtered as they type. */
  query = "";
  selected = 0;
  results: PaletteItem[] = [];
  private pages: PaletteItem[] = [];
  @ViewChild("palette", { static: true }) private palette?: TemplateRef<unknown>;

  constructor(
    public layout: LayoutService,
    public navServices: NavService,
    private modal: ModalService,
    private router: Router,
    @Inject(DOCUMENT) private document: any,
  ) {}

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
        this.openPalette(this.palette);
      }
    }
  }

  openPalette(template: TemplateRef<unknown>) {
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
    this.modal.dismissAll();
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
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      this.selected = Math.max(this.selected - 1, 0);
    } else if (event.key === "Enter" && this.results[this.selected]) {
      event.preventDefault();
      this.go(this.results[this.selected], modal);
    }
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
