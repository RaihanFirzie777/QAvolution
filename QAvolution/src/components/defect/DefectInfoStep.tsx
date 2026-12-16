// Phase 10 Part 3 (revisi) task 11.1: langkah Info Defect_Wizard.
// Requirement 3.1 sampai 3.8 dan 4.1 sampai 4.7. Judul defect, Link Jira Task SIT, dan sumber (Manual, File CSV,
// Link spreadsheet). "Lanjut" memvalidasi Task SIT lewat getIssue, membaca daftar defect dari sumber, lalu
// menyerahkan Defect_Group baru ke wizard lewat onCreate. Komponen ini tidak menyimpan ke store.
// Aturan murni ada di utils/defectWizard, utils/defectGroup, utils/defectImport, dan utils/csvParser.
import React, { useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Button, Card, Field, Input, Notice, Txt, type IconName } from '../ui';
import { useI18n } from '../../i18n/I18nProvider';
import type { CsvPickerPort } from '../../services/csvFilePicker';
import { fetchLinkText, pickCsvFile, readImportedDefects } from '../../services/defectSourceReader';
import { expoCsvPickerPort } from '../../services/expoAdapters';
import type { JiraFetchFn } from '../../services/jira';
import { createJiraClient, type JiraLoadPat } from '../../services/jiraClient';
import type { FetchLike } from '../../services/spreadsheetFetch';
import { useTheme } from '../../theme/ThemeProvider';
import { toIsoDate } from '../../utils/calendarGrid';
import type { DefectDraft } from '../../utils/defectDraft';
import { addBlankDefect, newGroup, type DefectGroup, type DefectGroupSource } from '../../utils/defectGroup';
import { defectImportMessageKey } from '../../utils/defectImportFlow';
import { canContinueInfo, decideSitLookup, DEFECT_TITLE_MAX, importToDefects } from '../../utils/defectWizard';
import { haptic } from '../../utils/haptics';
import { nextId } from '../../utils/ids';
import { jiraCredentials } from '../../utils/jiraCredentials';
import { parseJiraIssueKey } from '../../utils/jiraIssueLink';

export type DefectInfoCreated = { skipped: number; duplicates: number };

export type DefectInfoStepProps = {
  /** PN user login, untuk memuat PAT Jira tersimpan. */
  personalNumber: string;
  disabled?: boolean;
  /** true selama memilih berkas atau memproses "Lanjut". */
  onBusyChange?: (busy: boolean) => void;
  /** true bila judul, Link SIT, atau sumber sudah diisi (konfirmasi tutup, Req 11.4). */
  onDirtyChange?: (dirty: boolean) => void;
  /** Kelompok baru siap disimpan wizard. `skipped`: baris dilewati; `duplicates`: Defect ID ganda dibuang. */
  onCreate: (group: DefectGroup, info: DefectInfoCreated) => void;
  /** Hanya untuk tes: pengganti PAT, fetch Jira, pemilih CSV, fetch spreadsheet, dan tanggal hari ini. */
  loadPat?: JiraLoadPat;
  fetchFn?: JiraFetchFn;
  csvPort?: CsvPickerPort;
  spreadsheetFetch?: FetchLike;
  today?: string;
};

type BusyAction = 'pick' | 'continue';
type Phase = 'sit' | 'source' | null;
type CsvFile = { name: string | null; text: string };
type ReadResult = { ok: true; defects: DefectDraft[]; skipped: number; duplicates: number } | { ok: false; message: string };

const globalFetch: JiraFetchFn = (url, init) => fetch(url, init);

// Penghitung id kelompok untuk seluruh sesi, sehingga dua kelompok di milidetik yang sama tetap berbeda.
let groupCounter = 0;
function newGroupId(): string {
  const id = nextId('DG', { now: Date.now(), counter: groupCounter });
  groupCounter += 1;
  return id;
}

const SOURCES: ReadonlyArray<{ value: DefectGroupSource; icon: IconName }> = [
  { value: 'manual', icon: 'create-outline' },
  { value: 'csv', icon: 'document-text-outline' },
  { value: 'link', icon: 'link-outline' },
];

/**
 * Teks CSV menjadi Defect_Draft (Req 4.1 sampai 4.7). Baris bertanggal tidak valid tetap masuk dengan Detected
 * Date kosong (ditandai galat di Review, Req 4.3); `skipped` hanya menghitung baris tanpa Descriptions (Req 4.5).
 */
function readDefects(text: string, today: string, now: string): ReadResult {
  const read = readImportedDefects(text);
  if (!read.ok) return { ok: false, message: read.message };
  const out = importToDefects(read.drafts, today, now);
  return {
    ok: true,
    defects: out.defects,
    skipped: read.skipped,
    duplicates: out.duplicates,
  };
}

export default function DefectInfoStep({
  personalNumber,
  disabled = false,
  onBusyChange,
  onDirtyChange,
  onCreate,
  loadPat,
  fetchFn,
  csvPort,
  spreadsheetFetch,
  today: todayProp,
}: DefectInfoStepProps) {
  const { t, tm } = useI18n();
  const { c } = useTheme();

  const [title, setTitle] = useState('');
  const [sitInput, setSitInput] = useState('');
  const [source, setSource] = useState<DefectGroupSource | null>(null);
  const [csvFile, setCsvFile] = useState<CsvFile | null>(null);
  const [link, setLink] = useState('');
  const [busyAction, setBusyAction] = useState<BusyAction | null>(null);
  const [phase, setPhase] = useState<Phase>(null);
  const [sitError, setSitError] = useState<string | null>(null);
  const [sitFound, setSitFound] = useState<{ key: string; title: string } | null>(null);
  const [sourceError, setSourceError] = useState<string | null>(null);
  const busyRef = useRef(false);
  const mountedRef = useRef(true);

  const busy = busyAction !== null;
  const locked = disabled || busy;
  const sourceReady = source === 'csv' ? csvFile !== null : source === 'link' ? link.trim() !== '' : true;
  const canContinue =
    source !== null && !locked && canContinueInfo({ title, sitInput, source, sourceReady });
  const dirty = title.trim() !== '' || sitInput.trim() !== '' || source !== null;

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
    if (busyRef.current || disabled) return false;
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

  const chooseSource = (value: DefectGroupSource) => {
    if (locked) return;
    setSource(value);
    setSourceError(null);
  };

  /** Membuka pemilih CSV dan membaca teksnya saat itu juga (Req 3.4). XLSX ditolak dengan pesan pemilih. */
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

  /** Teks CSV dari berkas terpilih atau dari link spreadsheet (diambil sekarang, Req 3.5). */
  const sourceText = async (): Promise<{ ok: true; text: string } | { ok: false; message: string }> => {
    if (source === 'csv') {
      return csvFile === null ? { ok: false, message: t('defect.wiz.info.csv.none') } : { ok: true, text: csvFile.text };
    }
    return fetchLinkText(link, spreadsheetFetch);
  };

  const handleContinue = async () => {
    if (source === null || !canContinueInfo({ title, sitInput, source, sourceReady })) return;
    if (!begin('continue')) return;
    setSitError(null);
    setSourceError(null);
    setSitFound(null);
    try {
      // (1) Task SIT lewat PAT tersimpan + getIssue (Req 3.3).
      setPhase('sit');
      const key = parseJiraIssueKey(sitInput);
      if (key === null) {
        haptic.error();
        setSitError(t('defect.sit.invalid'));
        return;
      }
      const load = loadPat ?? (() => jiraCredentials.load(personalNumber));
      if ((await load()) === null) {
        haptic.error();
        if (mountedRef.current) setSitError(t('defect.pat.missing'));
        return;
      }
      const result = await createJiraClient(load, fetchFn ?? globalFetch).getIssue(key);
      const decision = decideSitLookup(result, key);
      if (!mountedRef.current) return;
      if (!decision.ok) {
        haptic.error();
        setSitError(t(decision.errorKey));
        return;
      }
      setSitFound({ key: decision.key, title: decision.title });

      // (2) dan (3) Daftar defect dari sumber.
      const now = new Date().toISOString();
      const today = todayProp ?? toIsoDate(new Date());
      let defects: DefectDraft[] = [];
      let skipped = 0;
      let duplicates = 0;
      if (source !== 'manual') {
        setPhase('source');
        const text = await sourceText();
        if (!mountedRef.current) return;
        if (!text.ok) {
          haptic.error();
          setSourceError(text.message);
          return;
        }
        const read = readDefects(text.text, today, now);
        if (!read.ok) {
          haptic.error();
          setSourceError(read.message);
          return;
        }
        if (read.defects.length === 0) {
          haptic.error();
          setSourceError(t('defect.wiz.info.noDefects'));
          return;
        }
        defects = read.defects;
        skipped = read.skipped;
        duplicates = read.duplicates;
      }

      // (4) Kelompok baru. Manual: kelompok kosong lalu satu defect kosong (Req 3.6).
      let group = newGroup({
        id: newGroupId(),
        title,
        sitTaskKey: decision.key,
        sitTaskTitle: decision.title,
        source,
        defects,
        now,
      });
      if (source === 'manual') group = addBlankDefect(group, today, now);
      haptic.success();
      onCreate(group, { skipped, duplicates });
    } catch {
      haptic.error();
      if (mountedRef.current) setSourceError(t('defect.error.generic'));
    } finally {
      end();
    }
  };

  const sourceCard = (value: DefectGroupSource, icon: IconName) => {
    const on = source === value;
    const label = t(`defect.wiz.info.source.${value}`);
    return (
      <Pressable
        key={value}
        onPress={() => chooseSource(value)}
        disabled={locked}
        accessibilityRole="radio"
        accessibilityLabel={label}
        accessibilityState={{ selected: on, checked: on, disabled: locked }}
        style={({ pressed }) => [{ opacity: locked ? 0.5 : pressed ? 0.85 : 1 }]}
      >
        <Card selected={on} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Ionicons name={icon} size={22} color={on ? c.brand : c.ink2} />
          <View style={{ flex: 1, gap: 2 }}>
            <Txt variant="rowTitle">{label}</Txt>
            <Txt variant="small">{t(`defect.wiz.info.source.${value}.desc`)}</Txt>
          </View>
          <Ionicons name={on ? 'radio-button-on' : 'radio-button-off'} size={20} color={on ? c.brand : c.ink3} />
        </Card>
      </Pressable>
    );
  };

  const continueLabel =
    phase === 'sit'
      ? t('defect.sit.checking')
      : phase === 'source'
        ? source === 'link'
          ? t('defect.import.fetching')
          : t('defect.wiz.info.reading')
        : undefined;

  return (
    <View style={{ gap: 12 }}>
      <Card style={{ gap: 16 }}>
        <Field
          label={t('defect.wiz.info.title.label')}
          hint={t('defect.wiz.info.title.count', { n: title.length, max: DEFECT_TITLE_MAX })}
        >
          <Input
            value={title}
            onChangeText={setTitle}
            placeholder={t('defect.wiz.info.title.placeholder')}
            maxLength={DEFECT_TITLE_MAX}
            editable={!locked}
            accessibilityLabel={t('defect.wiz.info.title.label')}
          />
        </Field>

        <Field label={t('defect.sit.label')} error={sitError}>
          <Input
            value={sitInput}
            onChangeText={(v) => {
              setSitInput(v);
              setSitError(null);
              setSitFound(null);
            }}
            placeholder={t('defect.sit.placeholder')}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            editable={!locked}
            invalid={sitError !== null}
            accessibilityLabel={t('defect.sit.label')}
          />
        </Field>
        {sitFound !== null ? (
          <Notice
            tone="ok"
            icon="checkmark-circle"
            text={t('defect.wiz.info.sitFound', { key: sitFound.key, title: sitFound.title })}
          />
        ) : null}
      </Card>

      <Field label={t('defect.wiz.info.source.label')}>
        <View accessibilityRole="radiogroup" style={{ gap: 8 }}>
          {SOURCES.map((s) => sourceCard(s.value, s.icon))}
        </View>
      </Field>

      {source === 'csv' ? (
        <View style={{ gap: 8 }}>
          {csvFile !== null ? (
            <Txt variant="small">
              {csvFile.name !== null
                ? t('defect.wiz.info.csv.picked', { name: csvFile.name })
                : t('defect.wiz.info.csv.pickedNoName')}
            </Txt>
          ) : null}
          <Button
            label={csvFile !== null ? t('defect.wiz.info.csv.change') : t('defect.import.pickFile')}
            icon="document-text-outline"
            variant="secondary"
            loading={busyAction === 'pick'}
            loadingLabel={t('defect.wiz.info.reading')}
            disabled={locked}
            onPress={() => void pickFile()}
          />
        </View>
      ) : null}

      {source === 'link' ? (
        <Field label={t('defect.wiz.info.link.label')} hint={t('defect.wiz.info.link.hint')}>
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
            editable={!locked}
            accessibilityLabel={t('defect.wiz.info.link.label')}
          />
        </Field>
      ) : null}

      {sourceError !== null ? <Notice text={messageText(sourceError)} tone="danger" icon="alert-circle-outline" /> : null}

      {!canContinue && !busy ? <Txt variant="meta">{t('defect.wiz.info.hint')}</Txt> : null}
      <Button
        label={t('defect.wiz.info.continue')}
        onPress={() => void handleContinue()}
        disabled={!canContinue}
        loading={busyAction === 'continue'}
        loadingLabel={continueLabel}
      />
    </View>
  );
}
