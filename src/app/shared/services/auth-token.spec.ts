import { AdminGuard } from '../guard/admin.guard';
import { browserStorage, readAuthToken, readStoredUser, saveRenewedToken } from './auth-token';

/**
 * Review P-2 (13 Dec 2026): the enquiry form embedded in a venue's website stayed blank in a browser that blocks third-party
 * storage (Incognito), because merely reading window.localStorage throws there and took the start-up check down with it.
 */
describe('Reading the saved login where the browser refuses storage', () => {
  beforeEach(() => {
    spyOnProperty(window, 'localStorage', 'get').and.throwError(new DOMException('Access is denied for this document.', 'SecurityError'));
  });

  it('treats the visitor as signed out instead of throwing', () => {
    expect(browserStorage()).toBeNull();
    expect(readAuthToken()).toBe('');
    expect(readStoredUser()).toBeNull();
    expect(() => saveRenewedToken('t')).not.toThrow();
    expect(AdminGuard.isSignedIn()).toBeFalse();
  });
});
