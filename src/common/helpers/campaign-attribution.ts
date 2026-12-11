/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2026. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { isHosted } from '$app/common/helpers';

const VISIT_STORAGE_KEY = 'in_campaign_visit';
const NEW_OAUTH_WINDOW_SECONDS = 120;

export type CampaignSignupMethod = 'email' | 'google' | 'apple' | 'microsoft';

export type CampaignLandingPath = '/register' | '/login';

interface StoredCampaignVisit {
  visitId: string;
  landingPath: string;
  referrer: string | null;
  parameters: Record<string, string>;
}

export interface ReportCampaignRegistrationInput {
  userId: string;
  email: string;
  accountKey: string;
  signupMethod: CampaignSignupMethod;
  landingPath: string;
  searchParameters: URLSearchParams;
  userCreatedAt?: number;
}

function readWorkerBaseUrl(): string | null {
  if (!isHosted()) {
    return null;
  }

  const configuredUrl = import.meta.env.VITE_ATTRIBUTION_WORKER_URL;

  if (!configuredUrl) {
    return null;
  }

  const trimmedUrl = configuredUrl.trim();

  if (trimmedUrl.length === 0) {
    return null;
  }

  return trimmedUrl.replace(/\/+$/, '');
}

function readStoredVisit(): StoredCampaignVisit | null {
  try {
    const rawValue = sessionStorage.getItem(VISIT_STORAGE_KEY);

    if (!rawValue) {
      return null;
    }

    const parsedValue = JSON.parse(rawValue) as Partial<StoredCampaignVisit>;

    if (
      typeof parsedValue.visitId !== 'string' ||
      parsedValue.visitId.length === 0
    ) {
      return null;
    }

    return {
      visitId: parsedValue.visitId,
      landingPath:
        typeof parsedValue.landingPath === 'string'
          ? parsedValue.landingPath
          : '/register',
      referrer:
        typeof parsedValue.referrer === 'string' ? parsedValue.referrer : null,
      parameters:
        parsedValue.parameters && typeof parsedValue.parameters === 'object'
          ? parsedValue.parameters
          : {},
    };
  } catch {
    return null;
  }
}

function writeStoredVisit(visit: StoredCampaignVisit): void {
  try {
    sessionStorage.setItem(VISIT_STORAGE_KEY, JSON.stringify(visit));
  } catch {
    // Ignore storage failures in restricted browsing modes.
  }
}

function clearStoredVisit(): void {
  try {
    sessionStorage.removeItem(VISIT_STORAGE_KEY);
  } catch {
    // Ignore storage failures in restricted browsing modes.
  }
}

function readDocumentReferrer(): string | null {
  if (typeof document === 'undefined') {
    return null;
  }

  const referrer = document.referrer.trim();

  if (referrer.length === 0) {
    return null;
  }

  return referrer;
}

function sendAttributionPayload(endpointUrl: string, payload: unknown): void {
  try {
    void fetch(endpointUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      keepalive: true,
      body: JSON.stringify(payload),
    }).catch(() => {});
  } catch {
    // Attribution reporting must never block or interrupt authentication flows.
  }
}

export function captureCampaignVisit(
  landingPath: CampaignLandingPath,
  searchParameters: URLSearchParams
): void {
  const workerBaseUrl = readWorkerBaseUrl();

  if (!workerBaseUrl) {
    return;
  }

  const currentParameters = Object.fromEntries(searchParameters);
  const hasQueryParameters = Object.keys(currentParameters).length > 0;

  if (landingPath === '/login' && !hasQueryParameters) {
    return;
  }

  const existingVisit = readStoredVisit();

  if (existingVisit) {
    return;
  }

  const visit: StoredCampaignVisit = {
    visitId: crypto.randomUUID(),
    landingPath,
    referrer: readDocumentReferrer(),
    parameters: currentParameters,
  };

  writeStoredVisit(visit);

  sendAttributionPayload(`${workerBaseUrl}/api/visits`, {
    visit_id: visit.visitId,
    landing_path: visit.landingPath,
    referrer: visit.referrer,
    params: visit.parameters,
  });
}

export function reportCampaignRegistration(
  input: ReportCampaignRegistrationInput
): void {
  const workerBaseUrl = readWorkerBaseUrl();

  if (!workerBaseUrl) {
    return;
  }

  // OAuth hits the same login endpoint for existing and new users; only report fresh accounts.
  if (input.signupMethod !== 'email') {
    if (typeof input.userCreatedAt !== 'number') {
      return;
    }

    const currentUnixSeconds = Math.floor(Date.now() / 1000);
    const accountAgeSeconds = currentUnixSeconds - input.userCreatedAt;

    if (accountAgeSeconds > NEW_OAUTH_WINDOW_SECONDS) {
      return;
    }
  }

  const storedVisit = readStoredVisit();
  const fallbackParameters = Object.fromEntries(input.searchParameters);

  clearStoredVisit();

  sendAttributionPayload(`${workerBaseUrl}/api/registrations`, {
    visit_id: storedVisit?.visitId ?? null,
    user_id: input.userId,
    email: input.email,
    account_key: input.accountKey,
    signup_method: input.signupMethod,
    landing_path: storedVisit?.landingPath ?? input.landingPath,
    referrer: storedVisit?.referrer ?? readDocumentReferrer(),
    params: storedVisit?.parameters ?? fallbackParameters,
  });
}
