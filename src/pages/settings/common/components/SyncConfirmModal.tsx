/**
 * Invoice Ninja (https://invoiceninja.com).
 *
 * @link https://github.com/invoiceninja/invoiceninja source repository
 *
 * @copyright Copyright (c) 2022. Invoice Ninja LLC (https://invoiceninja.com)
 *
 * @license https://www.elastic.co/licensing/elastic-license
 */

import { Dispatch, SetStateAction, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useColorScheme } from '$app/common/colors';
import { Button } from '$app/components/forms';
import Toggle from '$app/components/forms/Toggle';
import { Modal } from '$app/components/Modal';

interface SyncConfirmModalProps {
  visible: boolean;
  setVisible: Dispatch<SetStateAction<boolean>>;
  title: string;
  label: string;
  helpText: string;
  onConfirm: (enabled: boolean) => void;
}

export function SyncConfirmModal({
  visible,
  setVisible,
  title,
  label,
  helpText,
  onConfirm,
}: SyncConfirmModalProps) {
  const [t] = useTranslation();
  const colors = useColorScheme();

  const [enabled, setEnabled] = useState<boolean>(false);

  const handleOnClose = () => {
    setEnabled(false);
    setVisible(false);
  };

  return (
    <Modal title={title} visible={visible} onClose={handleOnClose}>
      <div className="flex flex-col space-y-4">
        <div className="flex flex-col space-y-2">
          <div className="flex items-center justify-between gap-4">
            <span className="text-sm font-medium" style={{ color: colors.$22 }}>
              {label}
            </span>

            <Toggle checked={enabled} onChange={(value) => setEnabled(value)} />
          </div>

          <span className="text-sm" style={{ color: colors.$22 }}>
            {helpText}
          </span>
        </div>

        <Button
          behavior="button"
          onClick={() => {
            onConfirm(enabled);
            handleOnClose();
          }}
        >
          {t('confirm')}
        </Button>
      </div>
    </Modal>
  );
}
