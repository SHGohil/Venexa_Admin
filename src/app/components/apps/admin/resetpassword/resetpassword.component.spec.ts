import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { ReportsService } from 'src/app/shared/services/reports.service';
import { SessionService } from 'src/app/shared/services/session.service';
import { ResetpasswordComponent } from './resetpassword.component';

// Review 08 Dec 2026: this screen demanded a capital and a special character while the API, the reset code and the Users screen
// ask for 8 characters, so a password set elsewhere could not be changed here; and it threw on a login saved without `userdata`.
describe('ResetpasswordComponent (change password)', () => {
  let saved: string | null;

  beforeEach(() => {
    saved = localStorage.getItem('user');
    TestBed.configureTestingModule({
      providers: [
        { provide: Router, useValue: {} },
        { provide: ReportsService, useValue: {} },
        { provide: SessionService, useValue: {} },
      ],
    });
    TestBed.overrideComponent(ResetpasswordComponent, { set: { template: '', styleUrls: [] } });
  });

  afterEach(() => {
    if (saved === null) { localStorage.removeItem('user'); } else { localStorage.setItem('user', saved); }
  });

  function create(): ResetpasswordComponent {
    const component = TestBed.createComponent(ResetpasswordComponent).componentInstance;
    component.ngOnInit();
    return component;
  }

  it('takes any password of 8 characters or more, as the API does', () => {
    localStorage.setItem('user', JSON.stringify({ token: 't', userdata: { userId: 4 } }));
    const password = create().resetForm.controls['password'];

    password.setValue('longenough');
    expect(password.valid).toBeTrue();

    password.setValue('short');
    expect(password.hasError('minlength')).toBeTrue();
  });

  it('opens for a login saved without its user details', () => {
    localStorage.setItem('user', JSON.stringify({ token: 't' }));
    expect(() => create()).not.toThrow();
  });
});
