// Phase 10 Part 3 (task 31.1, 46.1): sheet filter Defect Tracker (Requirement 32, 33, 26.5 sampai 26.7, 45).
// Isi: Created date From/To, Priority, Status, Demand, Assignee (PN). Tanpa dropdown Jira Task.
// Bottom sheet dalam Modal transparan edge-to-edge. Kontrol hanya mengubah draft lokal; filter baru berlaku lewat
// Apply (onApply(draft)) atau Reset (onApply(defaultFilters())), keduanya lalu menutup sheet. Ditutup lewat tombol
// tutup, ketukan di luar, atau back sistem tanpa menerapkan draft: isi sheet hanya dipasang saat terlihat, jadi
// draft selalu mulai dari filter yang diterapkan. Logika murni ada di utils/defectFilterPanel.ts.
import React, { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useI18n } from '../../i18n/I18nProvider';
import { useBackClosable } from '../../navigation/OverlayStack';
import { makeStyles, useTheme } from '../../theme/ThemeProvider';
import { radius } from '../../theme/palette';
import { fromIsoDate, toIsoDate } from '../../utils/calendarGrid';
import { DEMAND_FILTER_OPTIONS, priorityChoices } from '../../utils/defectChoices';
import { defaultFilters, isAssigneeValid, type DefectFilters } from '../../utils/defectFilters';
import {
  assigneeFromInput,
  canApply,
  fromSelectValue,
  nameOptions,
  toSelectValue,
  validationMessageKey,
} from '../../utils/defectFilterPanel';
import CalendarPicker from '../CalendarPicker';
import { Button, ErrorText, Input, Txt } from '../ui';
import SelectField from './SelectField';

export type DefectFilterSheetProps = {
  visible: boolean;
  onClose: () => void;
  applied: DefectFilters;
  onApply: (filters: DefectFilters) => void;
  /** Nama Priority dari Jira. Kosong: hanya "Semua". */
  priorityOptions: string[];
  statusOptions: string[];
  /** True bila field Demand tidak ditemukan di Jira: dropdown Demand nonaktif dengan catatan. */
  demandDisabled?: boolean;
};

type DateField = 'dateFrom' | 'dateTo';

const SHEET_MAX_RATIO = 0.85;
/** Batas ketik Assignee: 12 digit PN ditambah ruang untuk spasi tempel; validasi tetap di isAssigneeValid. */
const ASSIGNEE_MAX_INPUT = 16;

const useStyles = makeStyles((c) => ({
  root: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet: {
    backgroundColor: c.surface,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    overflow: 'hidden',
  },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: c.line, marginTop: 8 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 16, paddingRight: 8, paddingVertical: 4 },
  closeBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  body: { paddingHorizontal: 16, paddingTop: 4, gap: 10 },
  row: { flexDirection: 'row', gap: 8, alignItems: 'flex-end' },
  wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cell: { flex: 1, minWidth: 140, gap: 4 },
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

function displayDate(iso: string | null, empty: string): string {
  if (iso === null || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso ?? empty;
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
}

/** Mendaftarkan sheet di tumpukan overlay selama terlihat: back sistem menutupnya. */
function BackGuard({ onBack }: { onBack: () => void }) {
  useBackClosable(true, onBack);
  return null;
}

type BodyProps = Omit<DefectFilterSheetProps, 'visible'>;

function SheetContent({
  onClose,
  applied,
  onApply,
  priorityOptions,
  statusOptions,
  demandDisabled = false,
}: BodyProps) {
  const { t } = useI18n();
  const { c } = useTheme();
  const s = useStyles();
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const [draft, setDraft] = useState<DefectFilters>(applied);
  const [picking, setPicking] = useState<DateField | null>(null);

  // Priority: sumber yang sama dengan form tiket (daftar Jira, cadangan label), "Semua" di depan.
  const priorityItems = useMemo(
    () => nameOptions(priorityChoices(priorityOptions), draft.priority, t('defect.filter.all')),
    [priorityOptions, draft.priority, t],
  );
  const demandItems = useMemo(
    () => nameOptions(DEMAND_FILTER_OPTIONS, draft.demand, t('defect.filter.all')),
    [draft.demand, t],
  );
  const statusChoices = useMemo(
    () => nameOptions(statusOptions, draft.status, t('defect.filter.all')),
    [statusOptions, draft.status, t],
  );

  const errorKey = validationMessageKey(draft);
  const applyEnabled = canApply(draft);

  const update = (patch: Partial<DefectFilters>) => setDraft((d) => ({ ...d, ...patch }));

  function renderDate(field: DateField, label: string) {
    const value = draft[field];
    return (
      <View style={s.cell}>
        <Txt variant="small">{label}</Txt>
        <View style={s.dateWrap}>
          <Pressable
            onPress={() => setPicking(field)}
            accessibilityRole="button"
            accessibilityLabel={`${label}: ${displayDate(value, t('defect.filter.pickDate'))}`}
            style={s.dateBtn}
          >
            <Ionicons name="calendar-outline" size={18} color={c.ink3} />
            <Txt variant="body" style={s.flex} numberOfLines={1} color={value !== null ? c.ink : c.ink3}>
              {displayDate(value, t('defect.filter.pickDate'))}
            </Txt>
          </Pressable>
          {value !== null ? (
            <Pressable
              onPress={() => update({ [field]: null })}
              hitSlop={4}
              accessibilityRole="button"
              accessibilityLabel={t('defect.filter.clearDate', { label })}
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
  const minDate = picking === 'dateTo' && draft.dateFrom !== null ? fromIsoDate(draft.dateFrom) : null;
  const maxDate = picking === 'dateFrom' && draft.dateTo !== null ? fromIsoDate(draft.dateTo) : null;

  const applyAndClose = () => {
    onApply(draft);
    onClose();
  };
  const resetAndClose = () => {
    onApply(defaultFilters());
    onClose();
  };

  return (
    <View style={s.root}>
      <BackGuard onBack={onClose} />
      <Pressable
        style={s.backdrop}
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel={t('defect.filter.close')}
      />
      <View style={[s.sheet, { maxHeight: windowHeight * SHEET_MAX_RATIO, paddingBottom: insets.bottom }]}>
        <View style={s.handle} />
        <View style={s.header}>
          <Txt variant="title">{t('defect.filter.sheetTitle')}</Txt>
          <Pressable
            onPress={onClose}
            hitSlop={4}
            accessibilityRole="button"
            accessibilityLabel={t('defect.filter.close')}
            style={s.closeBtn}
          >
            <Ionicons name="close" size={22} color={c.ink2} />
          </Pressable>
        </View>
        <ScrollView
          style={{ flexGrow: 0 }}
          contentContainerStyle={[s.body, { paddingBottom: 16 }]}
          keyboardShouldPersistTaps="handled"
        >
          <View style={{ gap: 4 }}>
            <Txt variant="small">{t('defect.filter.created')}</Txt>
            <View style={s.row}>
              {renderDate('dateFrom', t('defect.filter.from'))}
              {renderDate('dateTo', t('defect.filter.to'))}
            </View>
          </View>

          <View style={s.wrapRow}>
            <View style={s.cell}>
              <Txt variant="small">{t('defect.filter.priority')}</Txt>
              <SelectField
                label={t('defect.filter.priority')}
                value={toSelectValue(draft.priority)}
                options={priorityItems}
                onChange={(v) => update({ priority: fromSelectValue(v) })}
              />
            </View>
            <View style={s.cell}>
              <Txt variant="small">{t('defect.filter.status')}</Txt>
              <SelectField
                label={t('defect.filter.status')}
                value={toSelectValue(draft.status)}
                options={statusChoices}
                onChange={(v) => update({ status: fromSelectValue(v) })}
              />
            </View>
          </View>

          <View style={{ gap: 4 }}>
            <Txt variant="small">{t('defect.filter.demand')}</Txt>
            <SelectField
              label={t('defect.filter.demand')}
              value={toSelectValue(draft.demand)}
              options={demandItems}
              onChange={(v) => update({ demand: fromSelectValue(v) })}
              disabled={demandDisabled}
              note={demandDisabled ? t('defect.ticket.field.notFound') : undefined}
            />
          </View>

          <View style={{ gap: 4 }}>
            <Txt variant="small">{t('defect.filter.assignee')}</Txt>
            <Input
              value={draft.assignee ?? ''}
              onChangeText={(text) => update({ assignee: assigneeFromInput(text) })}
              placeholder={t('defect.filter.assigneePlaceholder')}
              keyboardType="number-pad"
              autoCapitalize="none"
              autoCorrect={false}
              maxLength={ASSIGNEE_MAX_INPUT}
              invalid={!isAssigneeValid(draft.assignee)}
              accessibilityLabel={t('defect.filter.assignee')}
            />
          </View>

          {errorKey !== null ? <ErrorText text={t(errorKey)} /> : null}

          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button label={t('defect.filter.apply')} onPress={applyAndClose} disabled={!applyEnabled} style={s.flex} />
            <Button label={t('defect.filter.reset')} variant="secondary" onPress={resetAndClose} style={s.flex} />
          </View>
        </ScrollView>
      </View>

      <CalendarPicker
        visible={picking !== null}
        value={pickerValue}
        minDate={minDate}
        maxDate={maxDate}
        title={picking === 'dateTo' ? t('defect.filter.to') : t('defect.filter.from')}
        onSelect={(d) => {
          if (picking !== null) update({ [picking]: toIsoDate(d) });
          setPicking(null);
        }}
        onClose={() => setPicking(null)}
      />
    </View>
  );
}

export default function DefectFilterSheet({ visible, ...rest }: DefectFilterSheetProps) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={rest.onClose}
    >
      {visible ? (
        <SafeAreaProvider>
          <SheetContent {...rest} />
        </SafeAreaProvider>
      ) : null}
    </Modal>
  );
}
