/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { endpoint } from '$app/common/helpers';
import { request } from '$app/common/helpers/request';
import { Settings } from '$app/common/interfaces/company.interface';

export const INVOICE_REMINDER_SETTING_KEYS: (keyof Settings)[] = [
  'enable_reminder1',
  'enable_reminder2',
  'enable_reminder3',
  'num_days_reminder1',
  'num_days_reminder2',
  'num_days_reminder3',
  'schedule_reminder1',
  'schedule_reminder2',
  'schedule_reminder3',
  'enable_reminder_endless',
  'endless_reminder_frequency_id',
];

/**
 * Determine whether any invoice reminder schedule setting changed between saved and pending settings.
 */
export function haveInvoiceReminderSettingsChanged(
  previousSettings?: Partial<Settings>,
  nextSettings?: Partial<Settings>
): boolean {
  if (!previousSettings && !nextSettings) {
    return false;
  }

  return INVOICE_REMINDER_SETTING_KEYS.some(
    (key) => previousSettings?.[key] !== nextSettings?.[key]
  );
}

/**
 * Trigger background recalculation of next_send_date for sent/partial invoices.
 */
export function triggerInvoiceRemindersUpdate(): void {
  void request('POST', endpoint('/api/v1/invoices/update_reminders')).catch(
    () => {}
  );
}
