import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, RouterModule } from '@angular/router';
import { environment } from 'src/environments/environment';
import { ModalService } from 'src/app/shared/services/modal.service';
import { PermissionService } from 'src/app/shared/services/permission.service';
import { SharedModule } from 'src/app/shared/shared.module';
import { UsernotificationComponent } from './usernotification.component';

describe('UsernotificationComponent', () => {
  const api = `${environment.backendAPIURL}/EventNotifications`;
  let fixture: ComponentFixture<UsernotificationComponent>;
  let backend: HttpTestingController;
  const text = (el: Element | null | undefined) => ((el as HTMLElement | null)?.innerText ?? '').replace(/\s+/g, ' ').trim();
  const notice = (id: number, more = {}) => ({ eventNotificationsId: id, action: `Notice ${id}`, eventId: 5, isRead: false, createdDate: new Date().toISOString(), eventdetails: { guestName: 'Mehta' }, ...more });
  const answer = (page: number, items: unknown[], total: number, unread: number) => {
    backend.expectOne(r => r.url === api && r.params.get('page') === String(page)).flush(items, { headers: { 'X-Total-Count': String(total) } });
    const bell = backend.match(`${api}/summary?take=1`).filter(r => !r.cancelled);
    expect(bell.length).toBe(1);
    bell[0].flush({ unread, items: [] });
    fixture.detectChanges();
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [UsernotificationComponent], imports: [SharedModule, RouterModule], schemas: [CUSTOM_ELEMENTS_SCHEMA],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    spyOn(TestBed.inject(PermissionService), 'has').and.returnValue(true);
    fixture = TestBed.createComponent(UsernotificationComponent);
    backend = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
  });
  afterEach(() => TestBed.inject(ModalService).dismissAll());

  it('says when each notice came and what the list holds (NOT-01, NOT-03)', () => {
    answer(1, [notice(2), notice(1, { createdDate: '2026-01-05T06:00:00Z' })], 2, 2);
    const times = [...fixture.nativeElement.querySelectorAll('time')].map(text);
    expect(times[0]).toMatch(/^Today, \d/);
    expect(times[1]).toBe('05 Jan 2026');
    expect(text(fixture.nativeElement)).toContain('2 unread · The last 7 days, and older ones until you read them');
  });

  it('offers the booking in the window of a notice (NOT-02)', () => {
    answer(1, [notice(2)], 1, 1);
    fixture.nativeElement.querySelector('.ui-ecard').click();
    backend.match(`${environment.backendAPIURL}/Events/5`).forEach(r => { if (!r.cancelled) { r.flush({ eventsId: 5, guestName: 'Mehta' }); } });
    fixture.detectChanges();
    const link = [...document.querySelectorAll<HTMLAnchorElement>('.cdk-dialog-container a')].find(a => text(a) === 'Open booking');
    expect(link?.getAttribute('href')).toBe('/bookings/5');
  });

  it('goes back to the last page when the one on screen is empty', () => {
    answer(1, [notice(2)], 40, 1);
    fixture.componentInstance.turn(3);
    backend.expectOne(r => r.url === api && r.params.get('page') === '3').flush([], { headers: { 'X-Total-Count': '40' } });
    backend.expectOne(`${api}/summary?take=1`).flush({ unread: 1, items: [] });
    const last = Math.min(2, Math.ceil(40 / fixture.componentInstance.pg.size));
    answer(last, [notice(1)], 40, 1);
    expect(fixture.componentInstance.pg.page).toBe(last);
  });
});
