/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { Element } from '$app/components/cards';
import { Divider } from '$app/components/cards/Divider';
import { Button, InputField } from '$app/components/forms';
import Toggle from '$app/components/forms/Toggle';
import { CompanyGateway } from '$app/common/interfaces/company-gateway';
import { ValidationBag } from '$app/common/interfaces/validation-bag';
import { useTranslation } from 'react-i18next';
import { request } from '$app/common/helpers/request';
import { endpoint } from '$app/common/helpers';
import { toast } from '$app/common/helpers/toast/toast';
import { useState } from 'react';
import { Modal } from '$app/components/Modal';
import { AxiosError } from 'axios';
import { $refetch } from '$app/common/hooks/useRefetch';
import { useAtom } from 'jotai';
import { useColorScheme } from '$app/common/colors';
import {
  ConfirmActionModal,
  confirmActionModalAtom,
} from '$app/pages/recurring-invoices/common/components/ConfirmActionModal';
import { useResolveConfigValue } from '../../hooks/useResolveConfigValue';
import { useHandleCredentialsChange } from '../../hooks/useHandleCredentialsChange';
import { Field } from '../../hooks/useResolveInputField';

interface Props {
  companyGateway: CompanyGateway;
  setCompanyGateway: React.Dispatch<
    React.SetStateAction<CompanyGateway | undefined>
  >;
  errors: ValidationBag | undefined;
  isGatewaySaved?: boolean;
}

type Channel = 'credit' | 'ach';

const CHANNELS: Record<
  Channel,
  { label: string; mid: string; tokenKey: string }
> = {
  credit: { label: 'credit_card', mid: 'ecommerceMid', tokenKey: 'tokenKey' },
  ach: { label: 'ach', mid: 'achMid', tokenKey: 'achTokenKey' },
};

export function Datacap(props: Props) {
  const [t] = useTranslation();
  const colors = useColorScheme();

  const config = useResolveConfigValue(props.companyGateway);
  const handleChange = useHandleCredentialsChange(props.setCompanyGateway);

  const [isBusy, setIsBusy] = useState<boolean>(false);
  const [rotateChannel, setRotateChannel] = useState<Channel>('credit');
  const [setKeyChannel, setSetKeyChannel] = useState<Channel | null>(null);
  const [apiKey, setApiKey] = useState<string>('');
  const [, setIsRotateConfirmVisible] = useAtom(confirmActionModalAtom);

  // Datacap issues every MID its own Token Key and API key; key actions need both IDs saved.
  const canManageKeys = (channel: Channel) =>
    Boolean(props.isGatewaySaved) &&
    Boolean(config(CHANNELS[channel].mid)) &&
    Boolean(config(CHANNELS[channel].tokenKey));

  const textField = (field: string, type: 'text' | 'password' = 'text') => (
    <InputField
      type={type}
      value={config(field) || ''}
      onValueChange={(value) =>
        handleChange(field as keyof Field, value.trim())
      }
      errorMessage={props.errors?.errors[field]}
    />
  );

  const send = (
    action: 'acquire_initial_key' | 'rotate_key' | 'set_key',
    channel: Channel,
    payload: Record<string, string> = {}
  ) => {
    if (isBusy) {
      return Promise.resolve(false);
    }

    toast.processing();
    setIsBusy(true);

    return request(
      'POST',
      endpoint(`/api/v1/company_gateways/:id/datacap/${action}`, {
        id: props.companyGateway.id,
      }),
      { channel, ...payload }
    )
      .then((response) => {
        toast.success(response.data.message);

        // The key lives in the gateway config; reload it so a later save doesn't restore the old key.
        $refetch(['company_gateways']);

        return true;
      })
      .catch((error: AxiosError<{ message: string }>) => {
        if (error.response?.status === 422) {
          toast.error(error.response.data.message);
        }

        return false;
      })
      .finally(() => setIsBusy(false));
  };

  const closeSetKeyModal = () => {
    setSetKeyChannel(null);
    setApiKey('');
  };

  const handleSetKey = () => {
    if (setKeyChannel && apiKey) {
      send('set_key', setKeyChannel, { api_key: apiKey }).then(
        (saved) => saved && closeSetKeyModal()
      );
    }
  };

  const keyRow = (channel: Channel) => (
    <Element
      leftSide={t(channel === 'ach' ? 'datacap_ach_api_key' : 'api_key')}
      leftSideHelp={
        canManageKeys(channel)
          ? t('datacap_api_key_help')
          : t('datacap_api_key_requires_ids')
      }
    >
      <div className="flex flex-wrap gap-2">
        <Button
          behavior="button"
          type="secondary"
          onClick={() => send('acquire_initial_key', channel)}
          disabled={isBusy || !canManageKeys(channel)}
          disableWithoutIcon
        >
          {t('acquire_initial_api_key')}
        </Button>

        <Button
          behavior="button"
          type="secondary"
          onClick={() => {
            setRotateChannel(channel);
            setIsRotateConfirmVisible(true);
          }}
          disabled={isBusy || !canManageKeys(channel)}
          disableWithoutIcon
        >
          {t('acquire_new_api_key')}
        </Button>

        <Button
          behavior="button"
          type="secondary"
          onClick={() => setSetKeyChannel(channel)}
          disabled={isBusy || !canManageKeys(channel)}
          disableWithoutIcon
        >
          {t('manually_set_api_key')}
        </Button>
      </div>
    </Element>
  );

  const divider = (
    <div className="px-4 sm:px-6 py-2">
      <Divider withoutPadding borderColor={colors.$20} />
    </div>
  );

  return (
    <>
      {!props.isGatewaySaved && (
        <Element>
          <p className="text-sm font-medium">
            {t('save_before_configuring_api_key')}
          </p>
        </Element>
      )}

      <Element
        leftSide={t('test_mode')}
        leftSideHelp={t('datacap_test_mode_help')}
      >
        <Toggle
          checked={Boolean(config('testMode'))}
          onChange={(value) => handleChange('testMode' as keyof Field, value)}
        />
      </Element>

      {divider}

      <Element leftSide={t('credit_card')} />

      <Element
        leftSide={t('datacap_merchant_id')}
        leftSideHelp={t('datacap_merchant_id_help')}
        required
      >
        {textField('ecommerceMid')}
      </Element>

      <Element
        leftSide={t('datacap_token_key')}
        leftSideHelp={t('datacap_token_key_help')}
        required
      >
        {textField('tokenKey', 'password')}
      </Element>

      {keyRow('credit')}

      {divider}

      <Element
        leftSide={`${t('ach')} (${t('optional')})`}
        leftSideHelp={t('datacap_ach_help')}
      />

      <Element
        leftSide={t('datacap_ach_merchant_id')}
        leftSideHelp={t('datacap_ach_merchant_id_help')}
      >
        {textField('achMid')}
      </Element>

      <Element
        leftSide={t('datacap_ach_token_key')}
        leftSideHelp={t('datacap_ach_token_key_help')}
      >
        {textField('achTokenKey', 'password')}
      </Element>

      {config('achMid') && keyRow('ach')}

      <ConfirmActionModal
        title={`${t('acquire_new_api_key')} (${t(CHANNELS[rotateChannel].label)})`}
        message={t('datacap_rotate_api_key_confirmation')}
        disabledButton={isBusy}
        onClick={() => {
          setIsRotateConfirmVisible(false);
          send('rotate_key', rotateChannel);
        }}
      />

      <Modal
        title={
          setKeyChannel
            ? `${t('manually_set_api_key')} (${t(CHANNELS[setKeyChannel].label)})`
            : ''
        }
        visible={setKeyChannel !== null}
        onClose={closeSetKeyModal}
      >
        <InputField
          type="password"
          label={t('api_key')}
          value={apiKey}
          onValueChange={(value) => setApiKey(value.trim())}
        />

        <p className="text-sm" style={{ color: colors.$17 }}>
          {t('datacap_manual_api_key_help')}
        </p>

        <Button
          behavior="button"
          onClick={handleSetKey}
          disabled={isBusy || !apiKey}
          disableWithoutIcon
        >
          {t('save')}
        </Button>
      </Modal>
    </>
  );
}
