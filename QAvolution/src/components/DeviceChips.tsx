import React from 'react';
import { View } from 'react-native';
import { Chip } from './ui';
import { useI18n } from '../i18n/I18nProvider';
import { DEVICE_LABELS } from '../constants/config';

type Props = {
  /** Label perangkat yang dipilih, atau null bila belum ada. */
  selected: string | null;
  onSelect: (device: string) => void;
  /** Daftar label; default DEVICE_LABELS. */
  labels?: readonly string[];
  disabled?: boolean;
};

export default function DeviceChips({ selected, onSelect, labels = DEVICE_LABELS, disabled = false }: Props) {
  const { t } = useI18n();
  return (
    <View
      style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}
      accessibilityRole="radiogroup"
      accessibilityLabel={t('cmp.device.group')}
    >
      {labels.map((label) => (
        <Chip
          key={label}
          label={label}
          accessibilityLabel={t('cmp.device.a11y', { device: label })}
          selected={label === selected}
          disabled={disabled}
          onPress={() => onSelect(label)}
        />
      ))}
    </View>
  );
}
