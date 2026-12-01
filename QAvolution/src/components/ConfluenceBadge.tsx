import React from 'react';
import { View } from 'react-native';
import { StatusDot, type Tone } from './ui';
import { useI18n } from '../i18n/I18nProvider';
import type { ConfluenceStatus } from '../types/confluence';

export const CONFLUENCE_TONE: Record<ConfluenceStatus, Tone> = {
  sent: 'ok',
  partial: 'warn',
  failed: 'danger',
  not_sent: 'neutral',
};

type Props = { status: ConfluenceStatus };

export default function ConfluenceBadge({ status }: Props) {
  const { t } = useI18n();
  const label = t(`cmp.conf.${status}`);
  return (
    <View accessible accessibilityRole="text" accessibilityLabel={t('cmp.conf.a11y', { label })}>
      <StatusDot label={`Confluence · ${label}`} tone={CONFLUENCE_TONE[status]} />
    </View>
  );
}
