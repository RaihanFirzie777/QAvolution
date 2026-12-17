// Phase 10 Part 3 (revisi, task 11.5): daftar Defect_Group berstatus Draft atau Sebagian terkirim
// (Requirement 12.1 sampai 12.4). Kartu memuat judul, key SIT_Task, jumlah defect, jumlah sudah dibuat,
// dan tanggal dibuat. Ketuk kartu untuk lanjut di Defect_Wizard; hapus hanya bila belum ada tiket.
import React, { useMemo } from 'react';
import { Pressable, View } from 'react-native';
import { useI18n } from '../../i18n/I18nProvider';
import { makeStyles, useTheme } from '../../theme/ThemeProvider';
import { radius } from '../../theme/palette';
import { canDeleteGroup, draftGroups, groupStatus, hasJiraKey, type DefectGroup } from '../../utils/defectGroup';
import { SectionLabel, Tag, TextButton, Txt } from '../ui';
import { useConfirmDialog } from '../useConfirmDialog';

type Props = {
  groups: readonly DefectGroup[];
  onOpen: (groupId: string) => void;
  /** Dipanggil setelah user mengonfirmasi; pemanggil yang menjalankan deleteDefectGroup. */
  onDelete: (groupId: string) => void;
  disabled?: boolean;
};

/** Tanggal YYYY-MM-DD dari timestamp ISO, '-' bila tidak dikenali. */
function dateOnly(iso: string): string {
  return /^\d{4}-\d{2}-\d{2}/.test(iso) ? iso.slice(0, 10) : '-';
}

const useStyles = makeStyles((c) => ({
  card: {
    borderWidth: 1,
    borderColor: c.line,
    borderRadius: radius.md,
    backgroundColor: c.surface,
    padding: 12,
    gap: 6,
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  foot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
}));

export default function DefectDraftList({ groups, onOpen, onDelete, disabled }: Props) {
  const { t } = useI18n();
  const { c } = useTheme();
  const s = useStyles();
  const drafts = useMemo(() => draftGroups(groups), [groups]);
  const { confirm, dialog } = useConfirmDialog();

  if (drafts.length === 0) return null;

  const confirmDelete = (group: DefectGroup) => {
    confirm({
      title: t('defect.wiz.list.delete.title'),
      message: t('defect.wiz.list.delete.message', { title: group.title }),
      confirmLabel: t('defect.wiz.list.delete.confirm'),
      cancelLabel: t('defect.wiz.list.delete.cancel'),
      tone: 'danger',
      onConfirm: () => onDelete(group.id),
    });
  };

  return (
    <View style={{ gap: 8 }}>
      {dialog}
      <SectionLabel text={t('defect.wiz.list.title')} count={drafts.length} />
      {drafts.map((g) => {
        const status = groupStatus(g);
        const created = g.defects.filter(hasJiraKey).length;
        return (
          <Pressable
            key={g.id}
            onPress={() => onOpen(g.id)}
            disabled={disabled}
            accessibilityRole="button"
            accessibilityLabel={t('defect.wiz.list.open.a11y', { title: g.title })}
            accessibilityState={{ disabled: !!disabled }}
            style={({ pressed }) => [s.card, pressed && { backgroundColor: c.surface2 }, disabled && { opacity: 0.5 }]}
          >
            <View style={s.head}>
              <Txt variant="rowTitle" style={{ flex: 1 }} numberOfLines={2}>
                {g.title}
              </Txt>
              <Tag
                label={t(status === 'partial' ? 'defect.wiz.list.status.partial' : 'defect.wiz.list.status.draft')}
                tone={status === 'partial' ? 'warn' : 'neutral'}
              />
            </View>
            <Txt variant="meta" numberOfLines={1}>
              {g.sitTaskKey}
            </Txt>
            <View style={s.foot}>
              <Txt variant="meta" style={{ flex: 1 }} numberOfLines={2}>
                {t('defect.wiz.list.counts', { n: g.defects.length, m: created })}
                {' · '}
                {t('defect.wiz.list.createdAt', { date: dateOnly(g.createdAt) })}
              </Txt>
              {canDeleteGroup(g) ? (
                <TextButton
                  label={t('defect.wiz.list.delete')}
                  icon="trash-outline"
                  tone="danger"
                  disabled={disabled}
                  accessibilityLabel={t('defect.wiz.list.delete.a11y', { title: g.title })}
                  onPress={() => confirmDelete(g)}
                />
              ) : null}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}
