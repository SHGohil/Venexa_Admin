/**
 * Settings read when the app starts, from `assets/config.json` beside the built files, so one build serves every venue: each
 * deployment edits that file instead of rebuilding with its own address. A missing or unreadable file, or a value that is not
 * usable, leaves the built-in value in place.
 *
 *   { "backendAPIURL": "https://bookings.example.in/api", "supportContact": "support@example.in" }
 */
export interface RuntimeConfig {
  backendAPIURL?: unknown;
  supportContact?: unknown;
}

export interface ConfigurableEnvironment {
  backendAPIURL: string;
  supportContact?: string;
  /**
   * Why this deployment cannot reach its API, said on the sign-in page; null when it is set up. A missing or wrong
   * assets/config.json only showed "the server did not respond" after a sign-in attempt (review GL-9, 12 Dec 2026).
   */
  configProblem?: string | null;
}

/** Applies what the file says onto the environment object, keeping only values that can work. Returns what was changed. */
export function applyRuntimeConfig(environment: ConfigurableEnvironment, config: RuntimeConfig | null | undefined): string[] {
  const changed: string[] = [];
  if (!config || typeof config !== 'object') {
    return changed;
  }

  if (typeof config.backendAPIURL === 'string') {
    const address = config.backendAPIURL.trim().replace(/\/+$/, '');
    if (/^https?:\/\/[^\s/]+/i.test(address) || address.startsWith('/')) {
      environment.backendAPIURL = address;
      changed.push('backendAPIURL');
    } else if (address) {
      console.error(`assets/config.json: backendAPIURL "${config.backendAPIURL}" is not an http(s) address or a path; the built-in one is used.`);
    }
  }

  if (typeof config.supportContact === 'string') {
    environment.supportContact = config.supportContact.trim();
    changed.push('supportContact');
  }

  return changed;
}

/** Reads `assets/config.json` (never from a cache, so an edited file applies on the next load) and applies it. Never throws. */
export async function loadRuntimeConfig(environment: ConfigurableEnvironment, fetcher: typeof fetch = fetch): Promise<void> {
  environment.configProblem = null;
  let found = false;
  try {
    const response = await fetcher('assets/config.json', { cache: 'no-store' });
    if (response.ok) {
      found = true;
      let config: RuntimeConfig;
      try { config = await response.json(); } catch {
        environment.configProblem = 'Its settings file (assets/config.json) is not valid JSON.';
        console.error('assets/config.json is not valid JSON; the built-in values are used.');
        return;
      }
      const given = config && typeof config === 'object' && config.backendAPIURL !== undefined;
      if (given && !applyRuntimeConfig(environment, config).includes('backendAPIURL')) {
        environment.configProblem = 'The API address in its settings file (assets/config.json) is not an http(s) address or a path.';
      } else if (!given) {
        applyRuntimeConfig(environment, config);
      }
    }
  } catch {
    // No file, or the network failed: the built-in values stand.
  }
  if (!environment.configProblem && /\.example(\/|$)/i.test(new URL(environment.backendAPIURL, 'http://x').host + '/')) {
    environment.configProblem = found
      ? 'Its settings file (assets/config.json) does not give the API address (backendAPIURL).'
      : 'Its settings file (assets/config.json) is missing.';
    console.error('The API address is still the placeholder. Set backendAPIURL in assets/config.json on the server.');
  }
}
