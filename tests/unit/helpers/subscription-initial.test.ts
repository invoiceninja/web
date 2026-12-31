/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2026. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { describe, expect, it } from 'vitest';
import { Frequency } from '$app/common/enums/frequency';
import { Subscription } from '$app/common/interfaces/subscription';
import {
  buildInitialSubscription,
  DEFAULT_POST_PURCHASE_REST_METHOD,
  ENDLESS_REMAINING_CYCLES,
  parseRemainingCycles,
} from '$app/pages/settings/subscriptions/common/helpers/initial-subscription';

function makeSubscription(overrides: Partial<Subscription> = {}): Subscription {
  return {
    id: '',
    remaining_cycles: 0,
    frequency_id: '',
    name: '',
    ...overrides,
  } as Subscription;
}

describe('buildInitialSubscription', () => {
  it('defaults remaining_cycles to -1 (endless) when server returns 0 (#34)', () => {
    const result = buildInitialSubscription(
      makeSubscription({ remaining_cycles: 0 })
    );

    expect(result.remaining_cycles).toBe(ENDLESS_REMAINING_CYCLES);
    expect(result.frequency_id).toBe(Frequency.Monthly);
  });

  it('defaults remaining_cycles to -1 when missing or NaN', () => {
    expect(
      buildInitialSubscription(
        makeSubscription({ remaining_cycles: undefined as unknown as number })
      ).remaining_cycles
    ).toBe(-1);

    expect(
      buildInitialSubscription(
        makeSubscription({ remaining_cycles: Number.NaN })
      ).remaining_cycles
    ).toBe(-1);
  });

  it('preserves -1 and positive remaining_cycles values', () => {
    expect(
      buildInitialSubscription(makeSubscription({ remaining_cycles: -1 }))
        .remaining_cycles
    ).toBe(-1);

    expect(
      buildInitialSubscription(makeSubscription({ remaining_cycles: 12 }))
        .remaining_cycles
    ).toBe(12);
  });

  it('defaults post_purchase_rest_method to post when missing or empty', () => {
    expect(
      buildInitialSubscription(makeSubscription()).webhook_configuration
        .post_purchase_rest_method
    ).toBe(DEFAULT_POST_PURCHASE_REST_METHOD);

    expect(
      buildInitialSubscription(
        makeSubscription({
          webhook_configuration: {
            post_purchase_body: '',
            post_purchase_headers: {},
            post_purchase_rest_method: '',
            post_purchase_url: '',
            return_url: '',
          },
        })
      ).webhook_configuration.post_purchase_rest_method
    ).toBe('post');
  });

  it('preserves post_purchase_rest_method when provided', () => {
    expect(
      buildInitialSubscription(
        makeSubscription({
          webhook_configuration: {
            post_purchase_body: '',
            post_purchase_headers: {},
            post_purchase_rest_method: 'put',
            post_purchase_url: '',
            return_url: '',
          },
        })
      ).webhook_configuration.post_purchase_rest_method
    ).toBe('put');
  });
});

describe('parseRemainingCycles', () => {
  it('parses integer values and falls back to endless (-1) on invalid input', () => {
    expect(parseRemainingCycles('-1')).toBe(-1);
    expect(parseRemainingCycles('0')).toBe(0);
    expect(parseRemainingCycles('12')).toBe(12);
    expect(parseRemainingCycles('')).toBe(-1);
    expect(parseRemainingCycles('abc')).toBe(-1);
  });
});
