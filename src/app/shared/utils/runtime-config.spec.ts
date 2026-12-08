import { applyRuntimeConfig, loadRuntimeConfig } from './runtime-config';

// Review 08 Dec 2026: the API address was fixed at build time, so every venue needed its own build and a forgotten edit shipped a
// dead app. It is now read from assets/config.json when the app starts.
describe('runtime config (assets/config.json)', () => {
  const built = () => ({ backendAPIURL: 'https://api.venexa.example/api', supportContact: '' });

  it('takes the API address and support contact from the file', () => {
    const env = built();
    expect(applyRuntimeConfig(env, { backendAPIURL: ' https://bookings.venue.in/api/ ', supportContact: 'help@venue.in' }))
      .toEqual(['backendAPIURL', 'supportContact']);
    expect(env.backendAPIURL).toBe('https://bookings.venue.in/api');
    expect(env.supportContact).toBe('help@venue.in');
  });

  it('accepts a same-site path such as /api', () => {
    const env = built();
    applyRuntimeConfig(env, { backendAPIURL: '/api' });
    expect(env.backendAPIURL).toBe('/api');
  });

  it('keeps the built-in address when the file says something unusable', () => {
    spyOn(console, 'error');
    for (const bad of [{ backendAPIURL: 'javascript:alert(1)' }, { backendAPIURL: 42 }, null, 'text' as any]) {
      const env = built();
      applyRuntimeConfig(env, bad);
      expect(env.backendAPIURL).toBe('https://api.venexa.example/api');
    }
  });

  it('starts with the built-in values when the file is missing or broken', async () => {
    spyOn(console, 'error');
    const env = built();
    await loadRuntimeConfig(env, (() => Promise.resolve(new Response('not found', { status: 404 }))) as any);
    await loadRuntimeConfig(env, (() => Promise.resolve(new Response('{oops', { status: 200 }))) as any);
    await loadRuntimeConfig(env, (() => Promise.reject(new Error('offline'))) as any);
    expect(env.backendAPIURL).toBe('https://api.venexa.example/api');
    expect(console.error).toHaveBeenCalled();   // and says the placeholder is still in use
  });

  it('reads the file without the browser cache', async () => {
    const env = built();
    const fetcher = jasmine.createSpy('fetch').and.returnValue(Promise.resolve(new Response(JSON.stringify({ backendAPIURL: 'https://a.in/api' }))));
    await loadRuntimeConfig(env, fetcher as any);
    expect(fetcher).toHaveBeenCalledWith('assets/config.json', { cache: 'no-store' });
    expect(env.backendAPIURL).toBe('https://a.in/api');
  });
});
