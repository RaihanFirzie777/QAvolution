// Phase 10 Part 3 (task 31.1, 46.1): sheet filter Defect Tracker (Requirement 32, 33, 26.5 sampai 26.7, 45).
// Phase 12 (task 54.1): Project dan key Jira Task di awal sheet (Requirement 52.1 sampai 52.3, 52.7).
// Isi: Project, key Jira Task, Created date From/To, Priority, Status, Demand, Assignee (PN).
// Phase 12 Enhancement Filter (task 60.1): kerangka bottom sheet (Modal, backdrop, handle, header, area gulir,
// penutupan lewat back sistem) pindah ke components/FilterSheetFrame.tsx; berkas ini hanya berisi isi sheet.
// Kontrol hanya mengubah draft lokal; filter baru berlaku lewat
// Apply (validateFilters lalu onApply(normalizeDraft(draft))) atau Reset (onApply(defaultFilters())), keduanya
// lalu menutup sheet. Key Jira Task tidak valid saat Apply: galat di bawah field dan sheet tetap terbuka. Ditutup lewat tombol
// tutup, ketukan di luar, atau back sistem tanpa menerapkan draft: FilterSheetFrame hanya memasang isi saat terlihat,
// jadi draft selalu mulai dari filter yang diterapkan. Logika murni ada di utils/defectFilterPanel.ts.
// Phase 12 Enhancement 2 (task 67.7): saran key Jira Task (Requirement 67.13 sampai 67.22). Saat teks key cocok
// Pola_Saran, Saran_Lokal (Jira Task project Produk_Aktif, projectOptions) tampil di bawah field pada render yang
// sama; bila kurang dari Batas_Saran dan prop pickIssues ada, issue picker Jira dipanggil sesudah Jeda_Saran
// (SUGGEST_DELAY_MS) untuk melengkapinya. Token permintaan membuang respons usang; teks berubah, saran dipilih,
// atau isi sheet dilepas membatalkan jeda yang menunggu. Picker gagal: hanya Saran_Lokal, tanpa pesan galat.
// Memilih saran mengisi field, menghapus galat key, dan menyembunyikan daftar; validasi key tetap hanya saat Apply.
// Logika saran murni ada di utils/taskKeySuggest.ts.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useI18n } from '../../i18n/I18nProvider';
import { makeStyles, useTheme } from '../../theme/ThemeProvider';
import type { ClientResult } from '../../services/confluence';
import type { JiraPickedIssue, JiraPickInput } from '../../services/jiraClient';
import { radius } from '../../theme/palette';
import { fromIsoDate, toIsoDate } from '../../utils/calendarGrid';
import { DEMAND_FILTER_OPTIONS, priorityChoices } from '../../utils/defectChoices';
import { defaultFilters, isAssigneeValid, validateFilters, type DefectFilters } from '../../utils/defectFilters';
import {
  ANY_OPTION,
  assigneeFromInput,
  canApply,
  fromSelectValue,
  nameOptions,
  normalizeDraft,
  taskKeyFromInput,
  toSelectValue,
  validationMessageKey,
} from '../../utils/defectFilterPanel';
import type { ProjectTaskOption } from '../../utils/defectScope';
import {
  localSuggestions,
  mergeSuggestions,
  needsRemote,
  shouldSuggest,
  SUGGEST_DELAY_MS,
  type TaskKeySuggestion,
} from '../../utils/taskKeySuggest';
import CalendarPicker from '../CalendarPicker';
import FilterSheetFrame from '../FilterSheetFrame';
import { Button, ErrorText, Input, Txt } from '../ui';
import SelectField from './SelectField';
import TaskKeySuggestions from './TaskKeySuggestions';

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
  /** Project Produk_Aktif yang punya Jira_Task (projectTaskOptions), urutan akses terakhir. */
  projectOptions: readonly ProjectTaskOption[];
  /** Issue picker Jira (Klien_Jira.pickIssues). Tidak diisi: hanya Saran_Lokal. */
  pickIssues?: (input: JiraPickInput) => Promise<ClientResult<JiraPickedIssue[]>>;
};

type DateField = 'dateFrom' | 'dateTo';

/** Batas ketik Assignee: 12 digit PN ditambah ruang untuk spasi tempel; validasi tetap di isAssigneeValid. */
const ASSIGNEE_MAX_INPUT = 16;
/** Batas ketik key Jira Task: cukup untuk link /browse/ yang ditempel; validasi tetap di validateFilters. */
const TASK_KEY_MAX_INPUT = 300;

const useStyles = makeStyles((c) => ({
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

type BodyProps = Omit<DefectFilterSheetProps, 'visible'>;

function SheetContent({
  onClose,
  applied,
  onApply,
  priorityOptions,
  statusOptions,
  demandDisabled = false,
  projectOptions,
  pickIssues,
}: BodyProps) {
  const { t } = useI18n();
  const { c } = useTheme();
  const s = useStyles();
  const [draft, setDraft] = useState<DefectFilters>(applied);
  const [picking, setPicking] = useState<DateField | null>(null);
  // Galat key Jira Task hanya muncul sesudah Apply ditekan dengan key tidak valid; hilang saat teks diubah.
  const [taskKeyError, setTaskKeyError] = useState(false);

  // Project: "Semua (bawaan)" lalu `<judul> · <key>` untuk tiap project yang punya Jira_Task.
  const projectItems = useMemo(
    () => [
      { value: ANY_OPTION, label: t('defect.filter.project.all') },
      ...projectOptions.map((o) => ({ value: o.projectId, label: `${o.projectTitle} · ${o.taskKey}` })),
    ],
    [projectOptions, t],
  );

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

  // Key Jira Task diperiksa saat Apply (galat di field), jadi tidak menonaktifkan Apply dan tidak tampil di bawah.
  // validateFilters memeriksa key paling akhir: alasan 'taskKey' berarti field lain sudah valid.
  const validationKey = validationMessageKey(draft);
  const onlyTaskKeyInvalid = validationKey === 'defect.filter.taskKey.invalid';
  const errorKey = onlyTaskKeyInvalid ? null : validationKey;
  const applyEnabled = canApply(draft) || onlyTaskKeyInvalid;

  const update = (patch: Partial<DefectFilters>) => setDraft((d) => ({ ...d, ...patch }));

  // Saran key Jira Task (Requirement 67.13 sampai 67.19, 67.22).
  // Teks yang sedang disarankan (sudah di-trim); null = Daftar_Saran tersembunyi.
  const [suggestFor, setSuggestFor] = useState<string | null>(null);
  const [remote, setRemote] = useState<{ input: string; items: TaskKeySuggestion[] }>({ input: '', items: [] });
  const suggestToken = useRef(0);
  const suggestTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cancelSuggest = () => {
    if (suggestTimer.current !== null) {
      clearTimeout(suggestTimer.current);
      suggestTimer.current = null;
    }
    suggestToken.current += 1;
  };
  useEffect(() => cancelSuggest, []); // sheet ditutup: isi dilepas FilterSheetFrame

  const scheduleSuggest = (text: string) => {
    cancelSuggest();
    const mine = suggestToken.current;
    if (!shouldSuggest(text)) {
      setSuggestFor(null);
      return;
    }
    const query = text.trim();
    setSuggestFor(query);
    if (pickIssues === undefined || !needsRemote(query, localSuggestions(projectOptions, query))) return;
    suggestTimer.current = setTimeout(() => {
      suggestTimer.current = null;
      Promise.resolve()
        .then(() => pickIssues({ query }))
        .then(
          (r) => {
            if (mine !== suggestToken.current) return; // respons usang
            setRemote({ input: query, items: r.ok ? r.value : [] });
          },
          () => {
            if (mine === suggestToken.current) setRemote({ input: query, items: [] });
          },
        );
    }, SUGGEST_DELAY_MS);
  };

  const suggestions =
    suggestFor === null
      ? []
      : mergeSuggestions(localSuggestions(projectOptions, suggestFor), remote.input === suggestFor ? remote.items : []);

  const pickSuggestion = (key: string) => {
    cancelSuggest();
    setTaskKeyError(false);
    update({ taskKey: key });
    setSuggestFor(null);
  };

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
    const v = validateFilters(draft);
    if (!v.ok) {
      if (v.reason === 'taskKey') setTaskKeyError(true);
      return; // sheet tetap terbuka, filter tidak diterapkan (Requirement 52.3)
    }
    onApply(normalizeDraft(draft));
    onClose();
  };
  const resetAndClose = () => {
    onApply(defaultFilters());
    onClose();
  };

  return (
    <>
      <View style={{ gap: 4 }}>
        <Txt variant="small">{t('defect.filter.project')}</Txt>
        <SelectField
          label={t('defect.filter.project')}
          value={toSelectValue(draft.projectId)}
          options={projectItems}
          onChange={(v) => update({ projectId: fromSelectValue(v) })}
        />
      </View>

      <View style={{ gap: 4 }}>
        <Txt variant="small">{t('defect.filter.taskKey')}</Txt>
        <Input
          value={draft.taskKey ?? ''}
          onChangeText={(text) => {
            setTaskKeyError(false);
            update({ taskKey: taskKeyFromInput(text) });
            scheduleSuggest(text);
          }}
          placeholder={t('defect.filter.taskKey.ph')}
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={TASK_KEY_MAX_INPUT}
          invalid={taskKeyError}
          accessibilityLabel={t('defect.filter.taskKey')}
        />
        <TaskKeySuggestions items={suggestions} onPick={pickSuggestion} />
        {taskKeyError ? <ErrorText text={t('defect.filter.taskKey.invalid')} /> : null}
        <Txt variant="small" color={c.ink3}>
          {t('defect.filter.taskKey.hint')}
        </Txt>
      </View>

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
    </>
  );
}

export default function DefectFilterSheet({ visible, ...rest }: DefectFilterSheetProps) {
  const { t } = useI18n();
  return (
    <FilterSheetFrame
      visible={visible}
      title={t('defect.filter.sheetTitle')}
      closeA11y={t('defect.filter.close')}
      onClose={rest.onClose}
    >
      <SheetContent {...rest} />
    </FilterSheetFrame>
  );
}
