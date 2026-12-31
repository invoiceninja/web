/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { useQueryClient } from '@tanstack/react-query';
import collect from 'collect.js';
import { useSetAtom } from 'jotai';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MdTextSnippet } from 'react-icons/md';
import { useNavigate } from 'react-router-dom';
import { styled } from 'styled-components';
import { useColorScheme } from '$app/common/colors';
import { endpoint } from '$app/common/helpers';
import { request } from '$app/common/helpers/request';
import { route } from '$app/common/helpers/route';
import { toast } from '$app/common/helpers/toast/toast';
import { useFormatMoney } from '$app/common/hooks/money/useFormatMoney';
import { useHasPermission } from '$app/common/hooks/permissions/useHasPermission';
import { useCurrentCompany } from '$app/common/hooks/useCurrentCompany';
import { useEntityAssigned } from '$app/common/hooks/useEntityAssigned';
import { useResolveCurrency } from '$app/common/hooks/useResolveCurrency';
import { Expense } from '$app/common/interfaces/expense';
import { GenericSingleResourceResponse } from '$app/common/interfaces/generic-api-response';
import { Invoice } from '$app/common/interfaces/invoice';
import { DropdownElement } from '$app/components/dropdown/DropdownElement';
import { Button } from '$app/components/forms';
import { Icon } from '$app/components/icons/Icon';
import { Modal } from '$app/components/Modal';
import { Spinner } from '$app/components/Spinner';
import { invoiceAtom } from '$app/pages/invoices/common/atoms';
import {
  buildExpenseLineItem,
  resolveExpenseLineCurrencyId,
  resolveInvoiceCurrencyId,
} from '../helpers/expense-line-item';

interface Props {
  expenses: Expense[];
  bulkAction?: boolean;
}

const Div = styled.div`
  &:hover {
    background-color: ${(props) => props.theme.hoverColor};
  }
`;

export function AddToInvoiceAction(props: Props) {
  const [t] = useTranslation();

  const { expenses, bulkAction } = props;

  const navigate = useNavigate();
  const formatMoney = useFormatMoney();
  const hasPermission = useHasPermission();
  const entityAssigned = useEntityAssigned();
  const company = useCurrentCompany();
  const resolveCurrency = useResolveCurrency();

  const colors = useColorScheme();
  const queryClient = useQueryClient();

  const setInvoice = useSetAtom(invoiceAtom);

  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [visibleModal, setVisibleModal] = useState<boolean>(false);

  const handleOpenModal = () => {
    if (bulkAction) {
      const clientIds = collect(expenses).pluck('client_id').unique().toArray();

      if (clientIds.length > 1) {
        return toast.error('multiple_client_error');
      }
    }

    setVisibleModal(true);
  };

  const handleAddToInvoice = (invoice: Invoice) => {
    const invoiceCurrencyId = resolveInvoiceCurrencyId(
      invoice.client,
      company?.settings.currency_id
    );
    const targetUsesInclusiveTaxes = Boolean(invoice.uses_inclusive_taxes);

    setInvoice(
      () =>
        invoice && {
          ...invoice,
          line_items: [
            ...invoice.line_items,
            ...expenses.map((expense) => {
              const currencyId = resolveExpenseLineCurrencyId(
                expense,
                invoiceCurrencyId,
                company?.settings.currency_id
              );
              const precision = currencyId
                ? (resolveCurrency(currencyId)?.precision ?? 2)
                : 2;

              return buildExpenseLineItem({
                expense,
                targetUsesInclusiveTaxes,
                invoiceCurrencyId,
                precision,
              });
            }),
          ],
        }
    );

    navigate(
      route('/invoices/:id/edit?action=invoice_expense&table=products', {
        id: invoice.id,
      })
    );
  };

  useEffect(() => {
    if (visibleModal) {
      setIsLoading(true);

      queryClient
        .fetchQuery({
          queryKey: [
            '/api/v1/invoices',
            `include=client.group_settings&status=active&status_id=1,2,3&filter_deleted_clients=true&client_id=${expenses[0]?.client_id}`,
          ],

          queryFn: () =>
            request(
              'GET',
              endpoint(
                '/api/v1/invoices?include=client.group_settings&status=active&status_id=1,2,3&filter_deleted_clients=true&client_id=:clientId',
                { clientId: expenses[0]?.client_id || '' }
              )
            ),

          staleTime: 0,
        })
        .then((response: GenericSingleResourceResponse<Invoice[]>) => {
          if (hasPermission('edit_invoice')) {
            setInvoices(response.data.data);
          } else {
            setInvoices(
              response.data.data.filter((invoice) => entityAssigned(invoice))
            );
          }
        })
        .finally(() => setIsLoading(false));
    }

    if (!visibleModal) {
      setInvoices([]);
    }
  }, [visibleModal]);

  return (
    <>
      <Modal
        title={t('action_add_to_invoice')}
        onClose={() => setVisibleModal(false)}
        visible={visibleModal}
      >
        {Boolean(invoices.length) && (
          <div className="flex flex-col space-y-1">
            {invoices.map((invoice) => (
              <Div
                theme={{ hoverColor: colors.$5 }}
                key={invoice.id}
                onClick={() => handleAddToInvoice(invoice)}
                className="flex items-center justify-between cursor-pointer rounded py-1 px-2"
              >
                <p>{invoice?.number}</p>

                <p>
                  {formatMoney(
                    invoice.amount,
                    invoice.client?.country_id,
                    resolveInvoiceCurrencyId(
                      invoice.client,
                      company?.settings.currency_id
                    )
                  )}
                </p>
              </Div>
            ))}
          </div>
        )}

        {isLoading && (
          <div className="flex justify-center">
            <Spinner />
          </div>
        )}

        {!isLoading && !invoices.length && (
          <div className="flex flex-col space-y-4">
            <span className="text-center" style={{ color: colors.$3 }}>
              {t('no_invoices_found')}.
            </span>

            <Button
              className="w-full"
              behavior="button"
              onClick={() => setVisibleModal(false)}
            >
              {t('close')}
            </Button>
          </div>
        )}
      </Modal>

      <DropdownElement
        onClick={handleOpenModal}
        icon={<Icon element={MdTextSnippet} />}
      >
        {t('action_add_to_invoice')}
      </DropdownElement>
    </>
  );
}
