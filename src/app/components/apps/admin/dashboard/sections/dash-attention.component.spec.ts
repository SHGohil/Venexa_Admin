import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { DashAttentionComponent } from './dash-attention.component';

/**
 * Review N-FE-14 (13 Dec 2026): "Needs attention" said "All in order" while its checks were still loading and when they had
 * failed, so a person could take a failed check for a clear day.
 */
describe('DashAttentionComponent', () => {
  let page: HTMLElement;
  const render = (status: { loading: boolean; failed: string[] }, items: any[] = []) => {
    TestBed.configureTestingModule({ imports: [DashAttentionComponent], providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(DashAttentionComponent);
    fixture.componentRef.setInput('items', items);
    fixture.componentRef.setInput('status', status);
    fixture.detectChanges();
    page = fixture.nativeElement as HTMLElement;
    return page.textContent ?? '';
  };

  it('says it is checking while the checks load, not that all is in order', () => {
    const text = render({ loading: true, failed: [] });
    expect(text).toContain('Checking what needs attention');
    expect(text).not.toContain('All in order');
  });

  it('says what could not be checked when a check failed', () => {
    const text = render({ loading: false, failed: ['follow-ups', 'overdue payments'] });
    expect(text).toContain('Could not check follow-ups and overdue payments just now.');
    expect(text).not.toContain('All in order');
  });

  it('says all is in order only once every check has answered with nothing to do', () => {
    expect(render({ loading: false, failed: [] })).toContain('All in order');
  });

  it('still lists what it found, with a note on what it could not check', () => {
    const text = render({ loading: false, failed: ['lapsing holds'] },
      [{ key: 'fu', tone: 'error', icon: 'phone', title: '2 overdue follow-ups', text: 'Customers waiting.', link: '/follow-ups' }]);
    expect(text).toContain('2 overdue follow-ups');
    expect(text).toContain('Could not check lapsing holds just now.');
  });

  // DASH-05
  it('opens a page on the tab an item names, and without one when it names none', () => {
    const item = { tone: 'error', icon: 'phone', title: 'An item', text: 'Its text.' };
    render({ loading: false, failed: [] },
      [{ ...item, key: 'fu', link: '/follow-ups', query: { tab: 'overdue' } }, { ...item, key: 'pay', link: '/payments' }]);
    expect([...page.querySelectorAll('a')].map(a => a.getAttribute('href'))).toEqual(['/follow-ups?tab=overdue', '/payments']);
  });
});
