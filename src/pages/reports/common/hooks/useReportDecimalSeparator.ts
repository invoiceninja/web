/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { useCurrentCompany } from '$app/common/hooks/useCurrentCompany';
import { useResolveCurrency } from '$app/common/hooks/useResolveCurrency';

/**
 * The decimal separator of report preview values. The API formats them with
 * the company currency's separators (Number::formatValue), e.g. "1.234,56"
 * for EUR.
 */
export function useReportDecimalSeparator(): string | undefined {
  const company = useCurrentCompany();
  const resolveCurrency = useResolveCurrency();

  return (
    resolveCurrency(company?.settings?.currency_id)?.decimal_separator ||
    undefined
  );
}
