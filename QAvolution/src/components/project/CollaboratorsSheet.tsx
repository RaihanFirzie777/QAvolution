// src/components/project/CollaboratorsSheet.tsx
// Phase 13 Part 2 (Requirement 83.4): sheet Collaborators dari chip 👥 di Detail Project. Untuk Pembuat: kartu kode
// share saat ini dengan tombol Copy (salin link berkode) dan New (buat kode baru dengan konfirmasi). Lalu label daftar
// anggota dan isi CollaboratorList. Warna dari tema.

import Ionicons from '@expo/vector-icons/Ionicons';
import React from 'react';
import { Pressable, View } from 'react-native';

import { useI18n } from '../../i18n/I18nProvider';
import { radius } from '../../theme/palette';
import { makeStyles, useTheme } from '../../theme/ThemeProvider';
import CollaboratorList from '../CollaboratorList';
import FilterSheetFrame from '../FilterSheetFrame';
import { Txt } from '../ui';

export type CollaboratorsSheetProps = {
  visible: boolean;
  onClose: () => void;
  projectId: string;
  count: number;
  /** Alat kode share, hanya untuk Pembuat. */
  shareTools: { code: string | null; onCopy: () => void; onRotate: () => void; busy: boolean } | null;
};

const useStyles = makeStyles((c) => ({
  codeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 14,
    borderWidth: 1,
    borderColor: c.line,
    borderRadius: radius.xl,
    backgroundColor: c.surface2,
  },
  codeText: { flex: 1, gap: 2 },
  codeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 44,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: c.line,
    borderRadius: radius.md,
    backgroundColor: c.surface,
  },
  pressed: { backgroundColor: c.surface2 },
  disabled: { opacity: 0.5 },
  members: { marginTop: 6 },
}));

function CodeButton({ icon, label, onPress, disabled }: { icon: 'copy-outline' | 'refresh-outline'; label: string; onPress: () => void; disabled: boolean }) {
  const { c } = useTheme();
  const s = useStyles();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [s.codeBtn, pressed && !disabled ? s.pressed : null, disabled ? s.disabled : null]}
    >
      <Ionicons name={icon} size={16} color={c.ink} />
      <Txt variant="rowTitle">{label}</Txt>
    </Pressable>
  );
}

export default function CollaboratorsSheet({ visible, onClose, projectId, count, shareTools }: CollaboratorsSheetProps) {
  const { t } = useI18n();
  const { c } = useTheme();
  const s = useStyles();
  return (
    <FilterSheetFrame
      visible={visible}
      title={t('collab.header', { n: count })}
      closeA11y={t('pd.actions.close')}
      onClose={onClose}
      hideClose
    >
      {shareTools ? (
        <View style={s.codeCard}>
          <View style={s.codeText}>
            <Txt variant="sub">{t('pd.collab.code')}</Txt>
            <Txt variant="h2" color={c.brand} selectable>
              {shareTools.code ?? '–'}
            </Txt>
          </View>
          <CodeButton icon="copy-outline" label={t('pd.collab.copy')} onPress={shareTools.onCopy} disabled={shareTools.busy} />
          <CodeButton icon="refresh-outline" label={t('pd.collab.new')} onPress={shareTools.onRotate} disabled={shareTools.busy} />
        </View>
      ) : null}
      <Txt variant="label" style={s.members}>
        {t('pd.collab.members')}
      </Txt>
      <CollaboratorList projectId={projectId} />
    </FilterSheetFrame>
  );
}
