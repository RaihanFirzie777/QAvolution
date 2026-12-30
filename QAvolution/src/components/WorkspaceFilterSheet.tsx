// src/components/WorkspaceFilterSheet.tsx
// Phase 12 Enhancement Filter (task 62.3, Requirement 63): sheet filter Workspace untuk Status dan Tanggal dibuat.
// Kerangka (Modal, backdrop, handle, header, area gulir, back sistem) ada di components/FilterSheetFrame.tsx; berkas
// ini hanya berisi isi sheet. Chip status, field tanggal Dari/Sampai, dan CalendarPicker dipindah dari
// screens/WorkspaceScreen.tsx dengan gaya yang sama. Kontrol hanya mengubah Draft_Workspace lokal; filter baru berlaku
// lewat Terapkan (draft diterapkan bila canApplyDraft benar) atau Reset (Draft_Kosong diterapkan), keduanya lalu
// menutup sheet. Rentang tanggal terbalik menampilkan galat dan menonaktifkan Terapkan. Ditutup lewat tombol tutup,
// backdrop, atau back sistem tanpa menerapkan draft: FilterSheetFrame hanya memasang isi saat terlihat, jadi draft
// selalu mulai dari filter yang diterapkan. Pencarian nama tetap di halaman Workspace dan bukan bagian draft.
import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useI18n } from '../i18n/I18nProvider';
import { makeStyles, useTheme } from '../theme/ThemeProvider';
import { radius } from '../theme/palette';
import { fromIsoDate, toIsoDate } from '../utils/calendarGrid';
import {
  EMPTY_WORKSPACE_FILTER_DRAFT,
  WORKSPACE_STATUS_OPTIONS,
  WORKSPACE_STATUS_TONE,
  canApplyDraft,
  type WorkspaceFilterDraft,
} from '../utils/workspaceFilterDraft';
import CalendarPicker from './CalendarPicker';
import FilterSheetFrame from './FilterSheetFrame';
import { Button, Chip, ErrorText, Txt } from './ui';

export type WorkspaceFilterSheetProps = {
  visible: boolean;
  onClose: () => void;
  /** Draft_Workspace dari filter yang diterapkan (draftOf(filter)). */
  applied: WorkspaceFilterDraft;
  onApply: (draft: WorkspaceFilterDraft) => void;
};

type DateField = 'dateFrom' | 'dateTo';

const useStyles = makeStyles((c) => ({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  dateRow: { flexDirection: 'row', gap: 8 },
  dateCell: { flex: 1, minWidth: 140, gap: 4 },
  dateWrap: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  dateBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 44,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: c.line,
    borderRadius: radius.md,
    backgroundColor: c.surface,
  },
  clearBtn: { width: 36, height: 44, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1 },
}));

/** dd/mm/yyyy of a YYYY-MM-DD string, or the empty text. */
function displayDate(iso: string | null, empty: string): string {
  if (iso === null || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return empty;
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
}

type BodyProps = Omit<WorkspaceFilterSheetProps, 'visible'>;

function SheetBody({ onClose, applied, onApply }: BodyProps) {
  const { t } = useI18n();
  const { c } = useTheme();
  const s = useStyles();
  const [draft, setDraft] = useState<WorkspaceFilterDraft>(applied);
  const [picking, setPicking] = useState<DateField | null>(null);

  const update = (patch: Partial<WorkspaceFilterDraft>) => setDraft((d) => ({ ...d, ...patch }));

  function renderDate(field: DateField, label: string) {
    const value = draft[field];
    const text = displayDate(value, t('ws.filter.pickDate'));
    return (
      <View style={s.dateCell}>
        <Txt variant="small">{label}</Txt>
        <View style={s.dateWrap}>
          <Pressable
            onPress={() => setPicking(field)}
            accessibilityRole="button"
            accessibilityLabel={`${label}: ${text}`}
            style={s.dateBtn}
          >
            <Ionicons name="calendar-outline" size={18} color={c.ink3} />
            <Txt variant="body" style={s.flex} numberOfLines={1} color={value !== null ? c.ink : c.ink3}>
              {text}
            </Txt>
          </Pressable>
          {value !== null ? (
            <Pressable
              onPress={() => update({ [field]: null })}
              hitSlop={4}
              accessibilityRole="button"
              accessibilityLabel={t('ws.filter.clearDate', { label })}
              style={s.clearBtn}
            >
              <Ionicons name="close-circle" size={20} color={c.ink3} />
            </Pressable>
          ) : null}
        </View>
      </View>
    );
  }

  const pickerValue = picking !== null && draft[picking] !== null ? fromIsoDate(draft[picking] as string) : null;
  const valid = canApplyDraft(draft);

  const applyAndClose = () => {
    if (!canApplyDraft(draft)) return; // rentang terbalik: sheet tetap terbuka, filter tidak diterapkan
    onApply(draft);
    onClose();
  };
  const resetAndClose = () => {
    onApply(EMPTY_WORKSPACE_FILTER_DRAFT);
    onClose();
  };

  return (
    <>
      <View style={{ gap: 4 }}>
        <Txt variant="small">{t('ws.filter.status')}</Txt>
        <View style={s.chips} accessibilityRole="radiogroup" accessibilityLabel={t('ws.filter.status')}>
          {WORKSPACE_STATUS_OPTIONS.map((key) => (
            <Chip
              key={key}
              label={key === 'all' ? t('ws.filter.all') : t(`ws.status.${key}`)}
              selected={draft.status === key}
              tone={key === 'all' ? 'brand' : WORKSPACE_STATUS_TONE[key]}
              onPress={() => update({ status: key })}
            />
          ))}
        </View>
      </View>

      <View style={{ gap: 4 }}>
        <Txt variant="small">{t('ws.filter.created')}</Txt>
        <View style={s.dateRow}>
          {renderDate('dateFrom', t('ws.filter.from'))}
          {renderDate('dateTo', t('ws.filter.to'))}
        </View>
      </View>

      {!valid ? <ErrorText text={t('ws.filter.dateInvalid')} /> : null}

      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Button label={t('ws.filter.apply')} onPress={applyAndClose} disabled={!valid} style={s.flex} />
        <Button label={t('ws.filter.reset')} variant="secondary" onPress={resetAndClose} style={s.flex} />
      </View>

      <CalendarPicker
        visible={picking !== null}
        value={pickerValue}
        title={picking === 'dateTo' ? t('ws.filter.to') : t('ws.filter.from')}
        onSelect={(d) => {
          if (picking !== null) update({ [picking]: toIsoDate(d) });
          setPicking(null);
        }}
        onClose={() => setPicking(null)}
      />
    </>
  );
}

export default function WorkspaceFilterSheet({ visible, ...rest }: WorkspaceFilterSheetProps) {
  const { t } = useI18n();
  return (
    <FilterSheetFrame
      visible={visible}
      title={t('ws.filter.sheetTitle')}
      closeA11y={t('ws.filter.close')}
      onClose={rest.onClose}
    >
      <SheetBody {...rest} />
    </FilterSheetFrame>
  );
}
