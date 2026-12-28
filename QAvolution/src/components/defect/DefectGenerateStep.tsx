// Phase 10 (task 36.1, Requirement 38.2, 38.3, 38.5, 38.7): halaman "Generate Defect Ticket".
// Field Jira Task Link, sumber (File CSV atau Link Spreadsheet Google), dan tombol Import. Import memvalidasi
// Jira Task (getIssue + decideSitLookup), membaca sumber (services/defectSourceReader, dipakai bersama
// DefectInfoStep), memetakan baris menjadi draft (utils/ticketDraftImport), lalu memanggil onImported hanya bila
// ada minimal satu draft. Galat tampil di halaman ini dan tidak berpindah halaman. Tanpa store.
// Phase 12 (task 55.5, Requirement 55): Pilihan_Jira_Task di atas field Jira Task Link hanya mengisi field.
import React, { useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Button, Card, Field, Input, Notice, Txt, type IconName } from '../ui';
import JiraTaskPicker from './JiraTaskPicker';
import { useI18n } from '../../i18n/I18nProvider';
import type { CsvPickerPort } from '../../services/csvFilePicker';
import { fetchLinkText, pickCsvFile, readImportedDefects } from '../../services/defectSourceReader';
import { expoCsvPickerPort } from '../../services/expoAdapters';
import type { JiraFetchFn } from '../../services/jira';
import { createJiraClient, type JiraClient, type JiraLoadPat } from '../../services/jiraClient';
import type { FetchLike } from '../../services/spreadsheetFetch';
import { useTheme } from '../../theme/ThemeProvider';
import { defectImportMessageKey } from '../../utils/defectImportFlow';
import type { ProjectTaskOption } from '../../utils/defectScope';
import { decideSitLookup } from '../../utils/defectWizard';
import { haptic } from '../../utils/haptics';
import { nextId } from '../../utils/ids';
import { jiraCredentials } from '../../utils/jiraCredentials';
import { parseJiraIssueKey } from '../../utils/jiraIssueLink';
import type { TicketDraftItem } from '../../utils/ticketDraft';
import { importedToDrafts } from '../../utils/ticketDraftImport';

export type GenerateSource = 'csv' | 'link';

export type DefectGenerateStepProps = {
  /** PN user login, untuk memuat PAT Jira tersimpan. */
  personalNumber: string;
  /** Klien Jira (null bila PAT belum ada; Import lalu menampilkan galat PAT). */
  client: Pick<JiraClient, 'getIssue'> | null;
  /** Nama Priority Jira untuk mencocokkan Priority draft; kosong berarti label pemetaan dipakai apa adanya. */
  priorityNames: string[];
  /** Pilihan_Jira_Task (Req 55): project Produk_Aktif yang punya Jira_Task; kosong berarti picker disembunyikan. */
  taskOptions?: readonly ProjectTaskOption[];
  /** true selama config Jira (Priority) masih dimuat: Import menunggu agar Priority draft tepat. */
  waitingConfig?: boolean;
  /** true selama memilih berkas atau Import berjalan. */
  onBusyChange?: (busy: boolean) => void;
  /** true bila Jira Task Link atau sumber sudah diisi (konfirmasi tutup oleh pemanggil). */
  onDirtyChange?: (dirty: boolean) => void;
  /** Dipanggil hanya bila Jira Task valid dan ada minimal satu draft. `skipped`: baris tanpa Descriptions. */
  onImported: (task: { key: string; title: string; input: string }, drafts: TicketDraftItem[], skipped: number) => void;
  onCancel: () => void;
  /** Hanya untuk tes: pengganti PAT, fetch Jira, pemilih CSV, dan fetch spreadsheet. */
  loadPat?: JiraLoadPat;
  fetchFn?: JiraFetchFn;
  csvPort?: CsvPickerPort;
  spreadsheetFetch?: FetchLike;
};

type BusyAction = 'pick' | 'import';
type Phase = 'task' | 'source' | null;
type CsvFile = { name: string | null; text: string };

const globalFetch: JiraFetchFn = (url, init) => fetch(url, init);

const NO_TASK_OPTIONS: readonly ProjectTaskOption[] = [];

// Penghitung id draft untuk seluruh sesi, sehingga dua draft di milidetik yang sama tetap berbeda.
let draftCounter = 0;
function newDraftId(): string {
  const id = nextId('TD', { now: Date.now(), counter: draftCounter });
  draftCounter += 1;
  return id;
}

const SOURCES: ReadonlyArray<{ value: GenerateSource; icon: IconName }> = [
  { value: 'csv', icon: 'document-text-outline' },
  { value: 'link', icon: 'link-outline' },
];

export default function DefectGenerateStep({
  personalNumber,
  client,
  priorityNames,
  taskOptions = NO_TASK_OPTIONS,
  waitingConfig = false,
  onBusyChange,
  onDirtyChange,
  onImported,
  onCancel,
  loadPat,
  fetchFn,
  csvPort,
  spreadsheetFetch,
}: DefectGenerateStepProps) {
  const { t, tm } = useI18n();
  const { c } = useTheme();

  const [taskInput, setTaskInput] = useState('');
  const [source, setSource] = useState<GenerateSource | null>(null);
  const [csvFile, setCsvFile] = useState<CsvFile | null>(null);
  const [link, setLink] = useState('');
  const [busyAction, setBusyAction] = useState<BusyAction | null>(null);
  const [phase, setPhase] = useState<Phase>(null);
  const [taskError, setTaskError] = useState<string | null>(null);
  const [sourceError, setSourceError] = useState<string | null>(null);
  const busyRef = useRef(false);
  const mountedRef = useRef(true);

  const busy = busyAction !== null;
  const sourceReady = source === 'csv' ? csvFile !== null : source === 'link' ? link.trim() !== '' : false;
  const taskReady = parseJiraIssueKey(taskInput) !== null;
  const canImport = !busy && !waitingConfig && taskReady && source !== null && sourceReady;
  const dirty = taskInput.trim() !== '' || source !== null;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    onBusyChange?.(busy);
  }, [busy, onBusyChange]);

  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);

  const messageText = (message: string) => {
    const key = defectImportMessageKey(message);
    return key !== null ? t(key) : tm(message);
  };

  const begin = (action: BusyAction): boolean => {
    if (busyRef.current) return false;
    busyRef.current = true;
    setBusyAction(action);
    return true;
  };

  const end = () => {
    busyRef.current = false;
    if (mountedRef.current) {
      setBusyAction(null);
      setPhase(null);
    }
  };

  /** Pilihan_Jira_Task: hanya mengisi field dan menghapus galatnya; getIssue tetap dijalankan saat Import (Req 55.4). */
  const pickTask = (key: string) => {
    if (busy) return;
    setTaskInput(key);
    setTaskError(null);
  };

  const chooseSource = (value: GenerateSource) => {
    if (busy) return;
    setSource(value);
    setSourceError(null);
  };

  /** Membuka pemilih CSV dan membaca teksnya saat itu juga. XLSX ditolak dengan pesan pemilih. */
  const pickFile = async () => {
    if (!begin('pick')) return;
    setSourceError(null);
    try {
      const picked = await pickCsvFile(csvPort ?? expoCsvPickerPort);
      if (!mountedRef.current || picked.kind === 'cancelled') return;
      if (picked.kind === 'failed') {
        haptic.error();
        setCsvFile(null);
        setSourceError(picked.message);
        return;
      }
      setCsvFile({ name: picked.name, text: picked.text });
    } catch {
      haptic.error();
      if (mountedRef.current) setSourceError(t('defect.error.generic'));
    } finally {
      end();
    }
  };

  const fail = (setter: (message: string) => void, message: string) => {
    haptic.error();
    if (mountedRef.current) setter(message);
  };

  const handleImport = async () => {
    if (!canImport || source === null) return;
    if (!begin('import')) return;
    setTaskError(null);
    setSourceError(null);
    try {
      // (a) Jira Task lewat PAT tersimpan + getIssue.
      setPhase('task');
      const key = parseJiraIssueKey(taskInput);
      if (key === null) {
        fail(setTaskError, t('defect.sit.invalid'));
        return;
      }
      const load = loadPat ?? (() => jiraCredentials.load(personalNumber));
      const pat = await load();
      if (pat === null || pat.trim() === '') {
        fail(setTaskError, t('defect.pat.missing'));
        return;
      }
      const jira = client ?? createJiraClient(load, fetchFn ?? globalFetch);
      const decision = decideSitLookup(await jira.getIssue(key), key);
      if (!mountedRef.current) return;
      if (!decision.ok) {
        fail(setTaskError, t(decision.errorKey));
        return;
      }

      // (b) Baca sumber: CSV sudah terbaca saat dipilih, link diambil sekarang.
      setPhase('source');
      let text: string;
      if (source === 'csv') {
        if (csvFile === null) {
          fail(setSourceError, t('defect.draft.generate.file.none'));
          return;
        }
        text = csvFile.text;
      } else {
        const fetched = await fetchLinkText(link, spreadsheetFetch);
        if (!mountedRef.current) return;
        if (!fetched.ok) {
          fail(setSourceError, fetched.message);
          return;
        }
        text = fetched.text;
      }
      const read = readImportedDefects(text);
      if (!read.ok) {
        fail(setSourceError, read.message);
        return;
      }

      // (c) Draft; berpindah halaman hanya bila ada minimal satu.
      const { drafts } = importedToDrafts(read.drafts, { priorityNames, idFactory: newDraftId });
      if (drafts.length === 0) {
        fail(setSourceError, t('defect.draft.generate.noDrafts'));
        return;
      }
      haptic.success();
      onImported({ key: decision.key, title: decision.title, input: taskInput }, drafts, read.skipped);
    } catch {
      fail(setSourceError, t('defect.error.generic'));
    } finally {
      end();
    }
  };

  const sourceCard = (value: GenerateSource, icon: IconName) => {
    const on = source === value;
    const label = t(`defect.draft.generate.source.${value}`);
    return (
      <Pressable
        key={value}
        onPress={() => chooseSource(value)}
        disabled={busy}
        accessibilityRole="radio"
        accessibilityLabel={label}
        accessibilityState={{ selected: on, checked: on, disabled: busy }}
        style={({ pressed }) => [{ opacity: busy ? 0.5 : pressed ? 0.85 : 1 }]}
      >
        <Card selected={on} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Ionicons name={icon} size={22} color={on ? c.brand : c.ink2} />
          <View style={{ flex: 1, gap: 2 }}>
            <Txt variant="rowTitle">{label}</Txt>
            <Txt variant="small">{t(`defect.draft.generate.source.${value}.desc`)}</Txt>
          </View>
          <Ionicons name={on ? 'radio-button-on' : 'radio-button-off'} size={20} color={on ? c.brand : c.ink3} />
        </Card>
      </Pressable>
    );
  };

  const importLabel =
    phase === 'task'
      ? t('defect.sit.checking')
      : phase === 'source' && source === 'link'
        ? t('defect.import.fetching')
        : t('defect.draft.generate.importing');

  return (
    <View style={{ gap: 16 }}>
      <Card style={{ gap: 12 }}>
        <JiraTaskPicker options={taskOptions} disabled={busy} onPick={pickTask} />
        <Field label={t('defect.ticket.sit.label')} error={taskError}>
          <Input
            value={taskInput}
            onChangeText={(v) => {
              setTaskInput(v);
              setTaskError(null);
            }}
            placeholder={t('defect.ticket.sit.placeholder')}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            editable={!busy}
            invalid={taskError !== null}
            accessibilityLabel={t('defect.ticket.sit.label')}
          />
        </Field>
      </Card>

      <Field label={t('defect.draft.generate.source.label')}>
        <View accessibilityRole="radiogroup" style={{ gap: 8 }}>
          {SOURCES.map((s) => sourceCard(s.value, s.icon))}
        </View>
      </Field>

      {source === 'csv' ? (
        <View style={{ gap: 8 }}>
          {csvFile !== null ? (
            <Txt variant="small">
              {csvFile.name !== null
                ? t('defect.draft.generate.file.picked', { name: csvFile.name })
                : t('defect.draft.generate.file.pickedNoName')}
            </Txt>
          ) : null}
          <Button
            label={csvFile !== null ? t('defect.draft.generate.file.change') : t('defect.import.pickFile')}
            icon="document-text-outline"
            variant="secondary"
            loading={busyAction === 'pick'}
            loadingLabel={t('defect.draft.generate.file.reading')}
            disabled={busy}
            onPress={() => void pickFile()}
          />
        </View>
      ) : null}

      {source === 'link' ? (
        <Field label={t('defect.draft.generate.source.link')} hint={t('defect.draft.generate.link.hint')}>
          <Input
            value={link}
            onChangeText={(v) => {
              setLink(v);
              setSourceError(null);
            }}
            placeholder={t('defect.import.link.placeholder')}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            editable={!busy}
            accessibilityLabel={t('defect.draft.generate.source.link')}
          />
        </Field>
      ) : null}

      {sourceError !== null ? <Notice text={messageText(sourceError)} tone="danger" icon="alert-circle-outline" /> : null}

      {!canImport && !busy ? <Txt variant="meta">{t('defect.draft.generate.hint')}</Txt> : null}
      <Button
        label={t('defect.draft.generate.import')}
        onPress={() => void handleImport()}
        disabled={!canImport}
        loading={busyAction === 'import'}
        loadingLabel={importLabel}
      />
      <Button label={t('defect.draft.cancel')} variant="secondary" disabled={busy} onPress={onCancel} />
    </View>
  );
}
