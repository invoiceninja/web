/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { useClientResolver } from '$app/common/hooks/clients/useClientResolver';
import { useCurrentCompany } from '$app/common/hooks/useCurrentCompany';
import { useResolveCurrency } from '$app/common/hooks/useResolveCurrency';
import { InvoiceItem } from '$app/common/interfaces/invoice-item';
import { Product } from '$app/common/interfaces/product';
import {
  ProductTableResource,
  RelationType,
} from '../components/ProductsTable';
import {
  applyProductToLineItem,
  isBlankManualTaskLine,
} from '../helpers/apply-product-to-line-item';

interface Props {
  relationType: RelationType;
  resource: ProductTableResource;
  type: 'product' | 'task';
  onChange: (index: number, lineItem: InvoiceItem) => unknown;
  withOptionalLines?: boolean;
}

export function useHandleProductChange(props: Props) {
  const company = useCurrentCompany();

  const resolveCurrency = useResolveCurrency();
  const resolveClient = useClientResolver();

  const resource = props.resource;

  return async (
    index: number,
    product_key: string,
    product: Product | null
  ) => {
    const lineItem = { ...resource.line_items[index] };

    if (!product) {
      // When we deal with inline product key
      // keep everything but the name.
      lineItem.product_key = product_key;

      return props.onChange(index, lineItem);
    }

    const additive = props.type === 'task';
    const shouldFillCost = !additive || isBlankManualTaskLine(lineItem);
    const shouldResolveClient =
      company.fill_products &&
      company.convert_products &&
      shouldFillCost &&
      Boolean(resource.client_id);

    let clientCurrencyId: string | undefined;

    if (shouldResolveClient && resource.client_id) {
      // Use client from resource if available to avoid permission issues
      const clientPromise =
        'client' in resource && resource.client
          ? Promise.resolve(resource.client)
          : resolveClient.find(resource.client_id).catch(() => null);

      const client = await clientPromise;
      clientCurrencyId = client?.settings.currency_id;
    }

    const updatedLineItem = applyProductToLineItem({
      lineItem,
      product,
      company,
      clientCurrencyId,
      resolveCurrency,
      relationType: props.relationType,
      type: props.type,
      withOptionalLines: props.withOptionalLines,
    });
    updatedLineItem.product_key = updatedLineItem.product_key || product_key;

    return props.onChange(index, updatedLineItem);
  };
}
