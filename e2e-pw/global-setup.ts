import { PASSWORD, api } from './helpers';

/** Makes the people the tests sign in as: a full admin, a person who may only see the calendar, and a seller whose edits need approval. Safe to run twice. */
export default async function globalSetup(): Promise<void> {
  const a = api();
  const users: { userName: string }[] = await a.get('/Users').catch(() => []);
  const have = new Set((users ?? []).map(u => u.userName));

  if (!have.has('e2e_admin')) {
    await a.post('/Users', { userName: 'e2e_admin', password: PASSWORD, email: 'e2e_admin@tests.invalid', roleId: 1 });
  }
  if (!have.has('e2e_viewer')) {
    const role = await a.post('/Roles', { roleName: `E2E viewer ${Date.now()}`, permissions: [{ key: 'calendar.view', scope: 'all' }] });
    await a.post('/Users', { userName: 'e2e_viewer', password: PASSWORD, email: 'e2e_viewer@tests.invalid', roleId: role.rolesId });
  }
  if (!have.has('e2e_seller')) {
    // a Sales Executive: their edits wait for approval (events.edit.request, not .direct)
    const role = await a.post('/Roles', { roleName: `E2E seller ${Date.now()}`, permissions: ['dashboard.view', 'reports.view', 'events.view', 'events.create', 'events.edit.request', 'changerequests.view', 'calendar.view', 'availability.view', 'specialdates.view', 'lookups.view', 'customers.view', 'followups.view', 'holds.manage', 'notifications.view'].map(key => ({ key, scope: 'all' })) });
    await a.post('/Users', { userName: 'e2e_seller', password: PASSWORD, email: 'e2e_seller@tests.invalid', roleId: role.rolesId });
  }
}
