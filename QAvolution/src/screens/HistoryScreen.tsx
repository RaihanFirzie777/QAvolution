// src/screens/HistoryScreen.tsx
// History tab for Phase 7: the defect monitoring area, still "Segera Hadir" (Req 7.1, 7.2, 7.3).
// Scenario results moved to the Workspace tab (Req 1.6). Activity data stays in the store (Req 7.6).

import React from 'react';
import { View } from 'react-native';

import DefectPlaceholder from '../components/DefectPlaceholder';
import { AppBar, Screen } from '../components/ui';
import { useI18n } from '../i18n/I18nProvider';

export type HistoryScreenProps = {
  /** Back button of the tab AppBar (to Dashboard). Omitted: no button. */
  onBack?: () => void;
};

export default function HistoryScreen({ onBack }: HistoryScreenProps = {}) {
  const { t } = useI18n();
  return (
    <Screen>
      <AppBar title={t('hist.defect.title')} onBack={onBack} backLabel={t('common.back')} />
      <View style={{ flex: 1, padding: 16 }}>
        <DefectPlaceholder />
      </View>
    </Screen>
  );
}
