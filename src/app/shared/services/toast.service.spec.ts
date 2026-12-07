import { fakeAsync, tick } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { ToastMessage, ToastService } from './toast.service';

describe('ToastService (G-38)', () => {
  let service: ToastService;
  let current: ToastMessage[];

  beforeEach(() => {
    service = new ToastService();
    service.toasts$.subscribe(t => (current = t));
  });

  it('gives each tone its own toast', () => {
    service.success('Saved');
    service.info('Season applied');
    service.warning('Saved, but');
    service.error('Could not refresh');
    expect(current.map(t => t.tone)).toEqual(['success', 'info', 'warning', 'error']);
  });

  it('dismisses a toast on its own after its time, errors last longest', fakeAsync(() => {
    service.success('Saved');
    service.error('Failed');
    tick(3500);
    expect(current.map(t => t.title)).toEqual(['Failed']);
    tick(4500);
    expect(current).toEqual([]);
  }));

  it('dismisses one toast by id and keeps the others', async () => {
    service.success('One');
    service.success('Two');
    const [first] = await firstValueFrom(service.toasts$);
    service.dismiss(first.id);
    expect(current.map(t => t.title)).toEqual(['Two']);
  });
});
