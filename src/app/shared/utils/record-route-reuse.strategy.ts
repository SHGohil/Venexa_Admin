import { Injectable } from '@angular/core';
import { ActivatedRouteSnapshot, BaseRouteReuseStrategy } from '@angular/router';

/**
 * A page belongs to the record in its address: another record is a new page (UI-03, 23 Dec 2026).
 *
 * Angular keeps the page when only the number in the address changes, and most of these pages read it once. So invoice 1 stayed on
 * screen under the address of invoice 2, a customer's link showed the customer before, and a function sheet was saved over the wrong
 * one. Starting the page again also leaves nothing of the first record behind: a private link just made, a half-typed form, a payment
 * being checked. The guards still run first, so unsaved changes are asked about, and what follows the ? never restarts a page.
 */
@Injectable()
export class RecordRouteReuseStrategy extends BaseRouteReuseStrategy {
  override shouldReuseRoute(future: ActivatedRouteSnapshot, current: ActivatedRouteSnapshot): boolean {
    return super.shouldReuseRoute(future, current) && Object.keys(future.params).every(name => future.params[name] === current.params[name]);
  }
}
