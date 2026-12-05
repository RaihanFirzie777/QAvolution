// src/components/EvidenceDeviceRows.tsx
// Evidence tersimpan satu test case, dikelompokkan per device, hanya tampil (Phase 9 Requirement 36).
// Tampilannya sama dengan baris device di Continue testing (RunTestCaseDropdown): label device,
// lalu thumbnail EvidenceThumb berderet. Tidak ada tombol Remove, Ubah perangkat, atau Tandai.
import React from 'react';
import { ScrollView, View } from 'react-native';

import { evidenceExists } from '../services/evidenceFiles';
import { useI18n } from '../i18n/I18nProvider';
import { makeStyles } from '../theme/ThemeProvider';
import type { EvidenceItem } from '../types/scenario';
import { evidenceRowsOf } from '../utils/evidenceDevices';
import EvidenceThumb from './EvidenceThumb';
import { Txt } from './ui';

type Props = {
  evidence: EvidenceItem[];
  /** Opsional. Bila ada, thumbnail bisa diketuk untuk dibuka di viewer. */
  onOpenEvidence?: (item: EvidenceItem) => void;
};

const useStyles = makeStyles(() => ({
  deviceRow: { gap: 4, marginTop: 6 },
  thumbRow: { flexDirection: 'row', alignItems: 'flex-start' },
}));

export default function EvidenceDeviceRows({ evidence, onOpenEvidence }: Props) {
  const { t } = useI18n();
  const s = useStyles();

  if (evidence.length === 0) {
    return <Txt variant="small">{t('cmp.tc.noEvidence')}</Txt>;
  }

  return (
    <View>
      {evidenceRowsOf(evidence).map((row) => (
        <View key={row.device} style={s.deviceRow}>
          <Txt variant="label">{row.device}</Txt>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View style={s.thumbRow}>
              {row.items.map((item) => (
                <EvidenceThumb
                  key={item.id}
                  item={item}
                  exists={evidenceExists}
                  onPress={onOpenEvidence ? () => onOpenEvidence(item) : undefined}
                />
              ))}
            </View>
          </ScrollView>
        </View>
      ))}
    </View>
  );
}
