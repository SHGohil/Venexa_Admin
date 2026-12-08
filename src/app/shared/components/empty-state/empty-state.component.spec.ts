import { Component, Input } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { EmptyStateComponent } from './empty-state.component';

@Component({ selector: 'app-svg-icon', template: '' })
class IconStub {
  @Input() icon = '';
}

// A list that could not be loaded must not read as "nothing here": tone="error" tints it and announces it.
describe('EmptyStateComponent tone', () => {
  function render(tone?: 'neutral' | 'error', icon?: string) {
    TestBed.configureTestingModule({ declarations: [EmptyStateComponent], imports: [IconStub] });
    const fixture = TestBed.createComponent(EmptyStateComponent);
    if (tone) fixture.componentInstance.tone = tone;
    if (icon) fixture.componentInstance.icon = icon;
    fixture.detectChanges();
    const box = fixture.nativeElement.querySelector('.es') as HTMLElement;
    const shown = fixture.debugElement.query(d => d.componentInstance instanceof IconStub).componentInstance as IconStub;
    return { box, shown };
  }

  it('is a quiet status by default', () => {
    const { box, shown } = render();
    expect(box.getAttribute('role')).toBe('status');
    expect(box.classList).not.toContain('es-error');
    expect(shown.icon).toBe('file');
  });

  it('is an alert in the error colour, with the error icon in place of the default one', () => {
    const { box, shown } = render('error');
    expect(box.getAttribute('role')).toBe('alert');
    expect(box.classList).toContain('es-error');
    expect(shown.icon).toBe('x-circle');
  });

  it('keeps an icon the screen chose', () => {
    expect(render('error', 'calendar').shown.icon).toBe('calendar');
  });
});
