/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2026. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { Frequency } from '$app/common/enums/frequency';
import { Subscription } from '$app/common/interfaces/subscription';

export const ENDLESS_REMAINING_CYCLES = -1;
export const DEFAULT_POST_PURCHASE_REST_METHOD = 'post';

export function buildInitialSubscription(data: Subscription): Subscription {
  const remainingCycles =
    data.remaining_cycles === ENDLESS_REMAINING_CYCLES ||
    data.remaining_cycles > 0
      ? data.remaining_cycles
      : ENDLESS_REMAINING_CYCLES;

  return {
    ...data,
    frequency_id: Frequency.Monthly,
    remaining_cycles: remainingCycles,
    webhook_configuration: {
      post_purchase_headers: {},
      post_purchase_body: '',
      post_purchase_rest_method:
        data.webhook_configuration?.post_purchase_rest_method ||
        DEFAULT_POST_PURCHASE_REST_METHOD,
      post_purchase_url: '',
      return_url: '',
    },
  };
}

export function parseRemainingCycles(value: string): number {
  const parsed = Number.parseInt(value, 10);

  return Number.isNaN(parsed) ? ENDLESS_REMAINING_CYCLES : parsed;
}
