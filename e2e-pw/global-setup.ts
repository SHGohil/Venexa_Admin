import { PASSWORD, api } from './helpers';

/** Makes the people the tests sign in as: a full admin and a person who may only see the calendar. Safe to run twice. */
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
}
