// src/components/DefectPlaceholder.tsx
// Placeholder for the upcoming defect monitoring area (Phase 7, Req 7.1, 7.2, 7.5).
// Read-only: no Pressable or other touchable controls.

import React from 'react';

import { EmptyState } from './ui';
import { useI18n } from '../i18n/I18nProvider';

export default function DefectPlaceholder() {
  const { t } = useI18n();
  return <EmptyState title={t('cmp.defect.title')} body={t('cmp.defect.body')} />;
}
