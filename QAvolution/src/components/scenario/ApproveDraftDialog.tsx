// src/components/scenario/ApproveDraftDialog.tsx
// Phase 13 Draft Redesign (Requirement 94.2): pop-up tengah "Approve Draft & Mulai Testing?". Kotak ringkasan
// (Project, Product, Total), teks penjelasan dengan status "In Progress" tebal, lalu Batal dan Approve & Start.
// Presentasional: proses approve dijalankan pemanggil setelah pop-up ditutup. Back sistem sama dengan Batal.

import React from 'react';
import { Modal, View } from 'react-native';

import { useI18n } from '../../i18n/I18nProvider';
import { useBackClosable } from '../../navigation/OverlayStack';
import { radius } from '../../theme/palette';
import { makeStyles, useTheme } from '../../theme/ThemeProvider';
import { Button, Txt } from '../ui';

export type ApproveDraftDialogProps = {
  visible: boolean;
  projectTitle: string;
  productName: string;
  testCaseCount: number;
  onCancel: () => void;
  onConfirm: () => void;
};

const useStyles = makeStyles((c) => ({
  overlay: { flex: 1, justifyContent: 'center', padding: 20, backgroundColor: c.overlay },
  card: { backgroundColor: c.surface, borderRadius: radius.xl, padding: 20, gap: 16 },
  summary: {
    backgroundColor: c.surface2,
    borderColor: c.line,
    borderWidth: 1,
    borderRadius: radius.lg,
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 6,
  },
  row: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 },
  value: { flexShrink: 1, textAlign: 'right', fontWeight: '700' },
  btnRow: { flexDirection: 'row', gap: 12 },
  flex: { flex: 1, minHeight: 52 },
}));

function SummaryRow({ label, value }: { label: string; value: string }) {
  const { c } = useTheme();
  const s = useStyles();
  return (
    <View style={s.row}>
      <Txt variant="body" color={c.ink2}>
        {label}
      </Txt>
      <Txt variant="body" color={c.ink} style={s.value}>
        {value}
      </Txt>
    </View>
  );
}

export default function ApproveDraftDialog({
  visible,
  projectTitle,
  productName,
  testCaseCount,
  onCancel,
  onConfirm,
}: ApproveDraftDialogProps) {
  const { t } = useI18n();
  const { c } = useTheme();
  const s = useStyles();
  useBackClosable(visible, onCancel);
  // Teks dipecah pada {status} agar label status bisa ditebalkan tanpa merakit kalimat di kode.
  const [before, after = ''] = t('sc.approve.message').split('{status}');

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={onCancel}>
      <View style={s.overlay}>
        <View style={s.card} accessibilityViewIsModal>
          <Txt variant="title" accessibilityRole="header">
            {t('sc.approve.title')}
          </Txt>
          <View style={s.summary}>
            <SummaryRow label={t('sc.approve.project')} value={projectTitle.trim()} />
            <SummaryRow label={t('sc.approve.product')} value={productName} />
            <SummaryRow label={t('sc.approve.total')} value={t('sc.approve.totalValue', { n: testCaseCount })} />
          </View>
          <Txt variant="body" color={c.ink2}>
            {before}
            <Txt variant="body" color={c.ink} style={{ fontWeight: '700' }}>
              {t('sc.approve.status')}
            </Txt>
            {after}
          </Txt>
          <View style={s.btnRow}>
            <Button label={t('common.cancel')} variant="secondary" onPress={onCancel} style={s.flex} />
            <Button label={t('sc.approve.start')} onPress={onConfirm} style={s.flex} />
          </View>
        </View>
      </View>
    </Modal>
  );
}
