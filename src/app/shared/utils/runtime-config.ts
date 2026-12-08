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
  try {
    const response = await fetcher('assets/config.json', { cache: 'no-store' });
    if (response.ok) {
      applyRuntimeConfig(environment, await response.json());
    }
  } catch {
    // No file, or not JSON: the built-in values stand.
  }
  if (/\.example(\/|$)/i.test(new URL(environment.backendAPIURL, 'http://x').host + '/')) {
    console.error('The API address is still the placeholder. Set backendAPIURL in assets/config.json on the server.');
  }
}
