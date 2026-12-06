import { Page } from '@playwright/test';

// Backlog T38: the checks behind a11y.spec.ts, run inside the page. WCAG 2.2 AA: text needs 4.5:1 against what is behind it
// (3:1 when large: 24px, or 18.66px bold), and the parts of a control you need to see (an input's border, a focus outline) 3:1.
// The background is worked out by stacking the element's ancestors' backgrounds (with their transparency) on the page colour; an
// element on a picture or gradient, a disabled control, or text hidden from everyone is left out, as WCAG does.

export interface Finding { kind: 'text' | 'border' | 'focus'; what: string; fg: string; bg: string; ratio: number; need: number; }

/**
 * Waits for CSS transitions and animations that will end (a button fading from disabled to enabled, a card fading in) so a colour is
 * never measured half-way between two states; endless ones (a loading shimmer) are left alone, and the wait is capped.
 */
export async function settle(page: Page, capMs = 2000): Promise<void> {
  await page.evaluate(async cap => {
    const ending = () => document.getAnimations().filter(a => { try { return a.effect?.getComputedTiming().iterations !== Infinity; } catch { return false; } });
    await Promise.race([Promise.allSettled(ending().map(a => a.finished)), new Promise(r => setTimeout(r, cap))]);
  }, capMs);
}

/** Text and control-border contrast on the page as it is now (once transitions have finished). */
export async function contrast(page: Page): Promise<Finding[]> {
  await settle(page);
  return page.evaluate(() => {
    type C = { r: number; g: number; b: number; a: number };
    const parse = (s: string): C | null => {
      let m = s.match(/^rgba?\(([^)]+)\)/);
      if (m) {
        const p = m[1].split(/[\s,\/]+/).filter(Boolean).map(Number);
        return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
      }
      m = s.match(/^color\(srgb ([^)]+)\)/);
      if (m) {
        const p = m[1].split(/[\s\/]+/).filter(Boolean).map(Number);
        return { r: p[0] * 255, g: p[1] * 255, b: p[2] * 255, a: p.length > 3 ? p[3] : 1 };
      }
      return null;
    };
    const over = (top: C, under: C): C => ({
      r: top.r * top.a + under.r * (1 - top.a), g: top.g * top.a + under.g * (1 - top.a), b: top.b * top.a + under.b * (1 - top.a), a: 1,
    });
    const lum = (c: C) => {
      const ch = (v: number) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
      return 0.2126 * ch(c.r) + 0.7152 * ch(c.g) + 0.0722 * ch(c.b);
    };
    const ratio = (a: C, b: C) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
    const hex = (c: C) => '#' + [c.r, c.g, c.b].map(v => Math.round(v).toString(16).padStart(2, '0')).join('');

    /** What is behind the element: its own and its ancestors' backgrounds stacked on the page colour; null on an image. */
    const behind = (el: Element): C | null => {
      const chain: Element[] = [];
      for (let e: Element | null = el; e; e = e.parentElement) chain.push(e);
      let bg: C = { r: 255, g: 255, b: 255, a: 1 };
      for (const e of chain.reverse()) {
        const cs = getComputedStyle(e);
        if (cs.backgroundImage && cs.backgroundImage !== 'none') return null;
        const c = parse(cs.backgroundColor);
        if (c && c.a > 0) bg = over(c, bg);
      }
      return bg;
    };
    const visible = (el: Element) => {
      const r = el.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) return false;
      const cs = getComputedStyle(el);
      return cs.visibility !== 'hidden' && cs.display !== 'none' && Number(cs.opacity) > 0.1;
    };
    const exempt = (el: Element) =>
      !!el.closest('[disabled], [aria-disabled="true"], [aria-hidden="true"], .ui-skeleton, svg, .sr-only, .visually-hidden, input[type=hidden]');
    const label = (el: Element) => {
      const t = (el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 40);
      const cls = String((el as HTMLElement).className || '').split(' ')[0];
      return `${el.tagName.toLowerCase()}${cls ? '.' + cls : ''} "${t}"`;
    };

    const out: { kind: 'text' | 'border' | 'focus'; what: string; fg: string; bg: string; ratio: number; need: number }[] = [];
    const seen = new Set<string>();
    const add = (f: typeof out[number]) => { const k = `${f.kind}|${f.fg}|${f.bg}|${f.what}`; if (!seen.has(k)) { seen.add(k); out.push(f); } };

    // text: every element that holds text of its own
    for (const el of Array.from(document.querySelectorAll('body *'))) {
      const own = Array.from(el.childNodes).some(n => n.nodeType === 3 && (n.textContent ?? '').trim().length > 0);
      if (!own || exempt(el) || !visible(el)) continue;
      const cs = getComputedStyle(el);
      const bg = behind(el);
      const fg = parse(cs.color);
      if (!bg || !fg) continue;
      const shown = over(fg, bg);
      const size = parseFloat(cs.fontSize);
      const bold = Number(cs.fontWeight) >= 700;
      const need = size >= 24 || (bold && size >= 18.66) ? 3 : 4.5;
      const r = ratio(shown, bg);
      if (r < need - 0.01) add({ kind: 'text', what: label(el), fg: hex(shown), bg: hex(bg), ratio: Math.round(r * 100) / 100, need });
    }

    // placeholders
    for (const el of Array.from(document.querySelectorAll('input[placeholder], textarea[placeholder]')) as HTMLInputElement[]) {
      if (el.value || exempt(el) || !visible(el)) continue;
      const fg = parse(getComputedStyle(el, '::placeholder').color);
      const bg = behind(el);
      if (!fg || !bg) continue;
      const shown = over(fg, bg);
      const r = ratio(shown, bg);
      if (r < 4.49) add({ kind: 'text', what: `placeholder "${el.placeholder.slice(0, 30)}"`, fg: hex(shown), bg: hex(bg), ratio: Math.round(r * 100) / 100, need: 4.5 });
    }

    // control borders: what shows where a text box, list or tick box is
    for (const el of Array.from(document.querySelectorAll('input:not([type=hidden]):not([type=range]), select, textarea, .ng-select .ng-select-container'))) {
      if (exempt(el) || !visible(el)) continue;
      const cs = getComputedStyle(el);
      if (parseFloat(cs.borderTopWidth) < 1 || cs.borderTopStyle === 'none') continue;
      const line = parse(cs.borderTopColor);
      const outside = el.parentElement ? behind(el.parentElement) : null;
      if (!line || !outside) continue;
      const shown = over(line, outside);
      const r = ratio(shown, outside);
      if (r < 2.99) add({ kind: 'border', what: label(el), fg: hex(shown), bg: hex(outside), ratio: Math.round(r * 100) / 100, need: 3 });
    }
    return out;
  });
}

/** Presses Tab up to `stops` times and checks each stop shows a focus outline of at least 2px at 3:1 against what is behind it. */
export async function focusOutline(page: Page, stops = 12): Promise<Finding[]> {
  const out: Finding[] = [];
  await page.locator('body').click({ position: { x: 1, y: 1 }, force: true }).catch(() => {});
  for (let i = 0; i < stops; i++) {
    await page.keyboard.press('Tab');
    const f = await page.evaluate(() => {
      let el = document.activeElement as HTMLElement | null;
      if (!el || el === document.body) return null;
      // ng-select keeps focus on a hidden input; its box is what shows it
      const select = el.closest('.ng-select');
      if (select) el = select.querySelector('.ng-select-container') as HTMLElement;
      // a native file input is shown by its label
      if (el.matches('input[type=file]') && el.previousElementSibling?.matches('label')) el = el.previousElementSibling as HTMLElement;
      const parse = (s: string) => {
        const m = s.match(/^rgba?\(([^)]+)\)/);
        if (!m) return null;
        const p = m[1].split(/[\s,\/]+/).filter(Boolean).map(Number);
        return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
      };
      const lum = (c: any) => {
        const ch = (v: number) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
        return 0.2126 * ch(c.r) + 0.7152 * ch(c.g) + 0.0722 * ch(c.b);
      };
      const cs = getComputedStyle(el);
      const t = (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 30);
      const what = `${el.tagName.toLowerCase()} "${t}"`;
      const width = parseFloat(cs.outlineWidth);
      const color = parse(cs.outlineColor);
      if (cs.outlineStyle === 'none' || width < 2 || !color) return { what, fg: cs.outlineStyle === 'none' ? 'none' : cs.outlineColor, bg: '', ratio: 0 };
      // what is around the element: the nearest ancestor with a solid background
      let bg = { r: 255, g: 255, b: 255, a: 1 };
      for (let e: Element | null = el.parentElement; e; e = e.parentElement) {
        const c = parse(getComputedStyle(e).backgroundColor);
        if (c && c.a >= 0.9) { bg = c; break; }
      }
      const x = lum(color), y = lum(bg);
      return { what, fg: cs.outlineColor, bg: `rgb(${bg.r}, ${bg.g}, ${bg.b})`, ratio: Math.round(((Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)) * 100) / 100 };
    });
    if (f && f.ratio < 2.99) out.push({ kind: 'focus', what: f.what, fg: f.fg, bg: f.bg, ratio: f.ratio, need: 3 });
  }
  return out;
}
