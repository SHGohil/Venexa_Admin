import { ConfigurableEnvironment, applyRuntimeConfig, loadRuntimeConfig } from './runtime-config';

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

  // Review GL-9 (12 Dec 2026): a missing or wrong config.json failed quietly; staff saw sign-in, then "the server did not respond".
  it('says why the deployment is not set up, and nothing once it is', async () => {
    spyOn(console, 'error');
    const answer = (body: string, status = 200) => (() => Promise.resolve(new Response(body, { status }))) as any;
    const env: ConfigurableEnvironment = built();

    await loadRuntimeConfig(env, answer('not found', 404));
    expect(env.configProblem).toContain('is missing');
    await loadRuntimeConfig(env, answer('{oops'));
    expect(env.configProblem).toContain('not valid JSON');
    await loadRuntimeConfig(env, answer(JSON.stringify({ backendAPIURL: 'ftp://x' })));
    expect(env.configProblem).toContain('not an http(s) address');
    await loadRuntimeConfig(env, answer(JSON.stringify({ supportContact: 'help@x.in' })));
    expect(env.configProblem).toContain('does not give the API address');

    await loadRuntimeConfig(env, answer(JSON.stringify({ backendAPIURL: 'https://a.in/api' })));
    expect(env.configProblem).toBeNull();
    const dev = { backendAPIURL: 'http://localhost:5096/api' } as any;   // no file in development: nothing to say
    await loadRuntimeConfig(dev, answer('not found', 404));
    expect(dev.configProblem).toBeNull();
  });

  it('reads the file without the browser cache', async () => {
    const env = built();
    const fetcher = jasmine.createSpy('fetch').and.returnValue(Promise.resolve(new Response(JSON.stringify({ backendAPIURL: 'https://a.in/api' }))));
    await loadRuntimeConfig(env, fetcher as any);
    expect(fetcher).toHaveBeenCalledWith('assets/config.json', { cache: 'no-store' });
    expect(env.backendAPIURL).toBe('https://a.in/api');
  });
});
