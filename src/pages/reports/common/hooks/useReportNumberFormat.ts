/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { useMemo } from 'react';
import { useCurrentCompany } from '$app/common/hooks/useCurrentCompany';
import { useResolveCurrency } from '$app/common/hooks/useResolveCurrency';
import { NumberFormat } from '../utils/sortingUtils';

/**
 * The number format of the company currency, which the API uses for the
 * amounts it formats in report previews (Number::formatValue).
 */
export function useReportNumberFormat(): NumberFormat {
  const company = useCurrentCompany();
  const resolveCurrency = useResolveCurrency();

  const currency = resolveCurrency(company?.settings?.currency_id);

  const decimalSeparator = currency?.decimal_separator;
  const precision = currency?.precision;

  return useMemo(
    () => ({ decimalSeparator, precision }),
    [decimalSeparator, precision]
  );
}
