/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2026. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import {
  captureCampaignVisit,
  reportCampaignRegistration,
} from '$app/common/helpers/campaign-attribution';

class MemoryStorage {
  private items = new Map<string, string>();

  get length() {
    return this.items.size;
  }

  clear() {
    this.items.clear();
  }

  getItem(key: string) {
    return this.items.has(key) ? (this.items.get(key) as string) : null;
  }

  key(index: number) {
    return Array.from(this.items.keys())[index] ?? null;
  }

  removeItem(key: string) {
    this.items.delete(key);
  }

  setItem(key: string, value: string) {
    this.items.set(key, String(value));
  }
}

const WORKER_URL = 'https://attribution.invoicing.co';

let storage: MemoryStorage;
let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  storage = new MemoryStorage();
  fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 201 }));

  vi.stubGlobal('sessionStorage', storage);
  vi.stubGlobal('fetch', fetchMock);
  vi.stubGlobal('document', { referrer: 'https://www.google.com/' });

  vi.stubEnv('VITE_IS_HOSTED', 'true');
  vi.stubEnv('VITE_ATTRIBUTION_WORKER_URL', `${WORKER_URL}/`);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('campaign-attribution', () => {
  test('does nothing on self-hosted builds or when worker url is empty', () => {
    vi.stubEnv('VITE_IS_HOSTED', 'false');

    captureCampaignVisit('/register', new URLSearchParams('utm_source=google'));
    reportCampaignRegistration({
      userId: 'usr_1',
      email: 'selfhosted@example.com',
      accountKey: 'acct_1',
      signupMethod: 'email',
      landingPath: '/register',
      searchParameters: new URLSearchParams('utm_source=google'),
    });

    expect(fetchMock).not.toHaveBeenCalled();

    vi.stubEnv('VITE_IS_HOSTED', 'true');
    vi.stubEnv('VITE_ATTRIBUTION_WORKER_URL', '');

    captureCampaignVisit('/register', new URLSearchParams('utm_source=google'));

    expect(fetchMock).not.toHaveBeenCalled();
  });

  test('captures /register visits and preserves first-touch visit_id in sessionStorage', () => {
    captureCampaignVisit(
      '/register',
      new URLSearchParams('utm_source=google&gclid=abc123')
    );

    expect(fetchMock).toHaveBeenCalledTimes(1);

    const [endpointUrl, requestInit] = fetchMock.mock.calls[0];
    const requestBody = JSON.parse(requestInit.body as string);

    expect(endpointUrl).toBe(`${WORKER_URL}/api/visits`);
    expect(requestInit.keepalive).toBe(true);
    expect(requestBody.landing_path).toBe('/register');
    expect(requestBody.referrer).toBe('https://www.google.com/');
    expect(requestBody.params).toEqual({
      utm_source: 'google',
      gclid: 'abc123',
    });

    // A second visit call in the same tab keeps first-touch attribution intact.
    captureCampaignVisit('/register', new URLSearchParams('utm_source=other'));

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  test('skips /login visits without query params and captures /login visits with params', () => {
    captureCampaignVisit('/login', new URLSearchParams());

    expect(fetchMock).not.toHaveBeenCalled();

    captureCampaignVisit(
      '/login',
      new URLSearchParams('utm_source=chatgpt&oppref=op_1')
    );

    expect(fetchMock).toHaveBeenCalledTimes(1);

    const [, requestInit] = fetchMock.mock.calls[0];
    const requestBody = JSON.parse(requestInit.body as string);

    expect(requestBody.landing_path).toBe('/login');
    expect(requestBody.params).toEqual({
      utm_source: 'chatgpt',
      oppref: 'op_1',
    });
  });

  test('links email registration to stored visit_id and clears sessionStorage', () => {
    captureCampaignVisit(
      '/register',
      new URLSearchParams('utm_source=meta&fbclid=fb_99')
    );

    const visitBody = JSON.parse(fetchMock.mock.calls[0][1].body as string);

    reportCampaignRegistration({
      userId: 'usr_email',
      email: 'newuser@example.com',
      accountKey: 'acct_email',
      signupMethod: 'email',
      landingPath: '/register',
      searchParameters: new URLSearchParams(),
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);

    const [endpointUrl, requestInit] = fetchMock.mock.calls[1];
    const registrationBody = JSON.parse(requestInit.body as string);

    expect(endpointUrl).toBe(`${WORKER_URL}/api/registrations`);
    expect(registrationBody).toEqual({
      visit_id: visitBody.visit_id,
      user_id: 'usr_email',
      email: 'newuser@example.com',
      account_key: 'acct_email',
      signup_method: 'email',
      landing_path: '/register',
      referrer: 'https://www.google.com/',
      params: {
        utm_source: 'meta',
        fbclid: 'fb_99',
      },
    });
    expect(storage.getItem('in_campaign_visit')).toBeNull();
  });

  test('reports fresh oauth signups and ignores returning oauth logins', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2027-01-02T12:00:00Z'));

    const currentUnixSeconds = Math.floor(Date.now() / 1000);

    // Returning user created 10 minutes ago must not be reported.
    reportCampaignRegistration({
      userId: 'usr_existing',
      email: 'existing@example.com',
      accountKey: 'acct_existing',
      signupMethod: 'google',
      userCreatedAt: currentUnixSeconds - 600,
      landingPath: '/login',
      searchParameters: new URLSearchParams('utm_source=google'),
    });

    expect(fetchMock).not.toHaveBeenCalled();

    // Newly created OAuth user (30s ago) is reported with fallback params when no visit was stored.
    reportCampaignRegistration({
      userId: 'usr_fresh',
      email: 'fresh@example.com',
      accountKey: 'acct_fresh',
      signupMethod: 'google',
      userCreatedAt: currentUnixSeconds - 30,
      landingPath: '/register',
      searchParameters: new URLSearchParams('utm_source=google&gclid=fresh_1'),
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);

    const [, requestInit] = fetchMock.mock.calls[0];
    const registrationBody = JSON.parse(requestInit.body as string);

    expect(registrationBody.visit_id).toBeNull();
    expect(registrationBody.signup_method).toBe('google');
    expect(registrationBody.account_key).toBe('acct_fresh');
    expect(registrationBody.params).toEqual({
      utm_source: 'google',
      gclid: 'fresh_1',
    });
  });
});
