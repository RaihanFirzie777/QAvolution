// src/components/TcSyncTags.tsx
// Phase 11 task 8.1: penanda sinkronisasi per TC ("Bentrok", "Tidak ada di halaman", "Berbeda dari halaman").
// Dipakai RunTestCaseDropdown (layar testing) dan TcDropdown (Detail project). Tanpa penanda: tidak merender apa pun.
import React from 'react';
import { View } from 'react-native';

import { useI18n } from '../i18n/I18nProvider';
import { TC_MARKER_LABEL_KEY, TC_MARKER_TONE, type TcSyncMarker } from '../utils/sharedSyncView';
import { Tag } from './ui';

export default function TcSyncTags({ markers }: { markers?: readonly TcSyncMarker[] }) {
  const { t } = useI18n();
  if (!markers || markers.length === 0) return null;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
      {markers.map((m) => (
        <Tag key={m} label={t(TC_MARKER_LABEL_KEY[m])} tone={TC_MARKER_TONE[m]} />
      ))}
    </View>
  );
}
