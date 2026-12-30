// src/screens/DocTrasherScreen.tsx
// Phase 11 Part 2 task 22.2 (Requirement 14.1 sampai 14.6): Doc Trasher, hapus Test massal dalam Test Set.
// Alur: link epic -> cari Test Set (+ jumlah Test) -> pilih -> pilih mode -> ringkasan -> ketik HAPUS ->
// progres dengan Hentikan -> hasil dengan Ulangi yang gagal. Keputusan tampilan ada di utils/docTrasherView,
// penjalan penghapusan di utils/testSetCleanup. Dibuka dari FAB Workspace sebagai sub-layar tab Workspace; back sistem
// menutupnya lewat OverlayStack (lihat WorkspaceScreen). Izin hapus mengikuti izin Jira user: aksi tidak
// disembunyikan, penolakan ditampilkan sebagai pesan.

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import CoachTarget from '../components/coach/CoachTarget';
import { useCoachScroller } from '../components/coach/useCoachScroller';
import TypeConfirmDialog from '../components/TypeConfirmDialog';
import { COACH_SCREEN_STEPS } from '../constants/coachSteps';
import { useScreenTour } from '../hooks/useScreenTour';
import { screenScope } from '../utils/coachmark';
import { AppBar, Button, Card, Content, Field, Input, Notice, ProgressBar, Screen, Stats, TextButton, Txt } from '../components/ui';
import { useI18n } from '../i18n/I18nProvider';
import { useBackClosable } from '../navigation/OverlayStack';
import type { JiraFetchFn } from '../services/jira';
import { createJiraClient, type JiraLoadPat } from '../services/jiraClient';
import { useTheme } from '../theme/ThemeProvider';
import {
  CONFIRM_WORD,
  COUNT_CONCURRENCY,
  RESULT_LIST_LIMIT,
  allSelected,
  canSearch,
  canStartDelete,
  epicState,
  isAuthFailure,
  isDeleteConfirmed,
  mapLimit,
  mergeSummaries,
  planTotals,
  progressPercent,
  resultView,
  selectAllKeys,
  toggleSelected,
  type TestSetRow,
  type TrasherPhase,
} from '../utils/docTrasherView';
import { haptic } from '../utils/haptics';
import { jiraCredentials } from '../utils/jiraCredentials';
import { setOperationBusy } from '../utils/operationBusy';
import {
  createCancelToken,
  runCleanup,
  type CleanupMode,
  type CleanupProgress,
  type CleanupSummary,
} from '../utils/testSetCleanup';
import type { Session } from '../utils/tokenStorage';

export type DocTrasherScreenProps = {
  /** Sesi login: PN dipakai untuk memuat PAT Jira tersimpan. */
  session: Session;
  /** Tombol kembali AppBar; menutup layar. Saat penghapusan berjalan, kembali meminta Hentikan lebih dulu. */
  onBack: () => void;
  /** Hanya untuk tes: pengganti PAT dan fetch produksi. */
  loadPat?: JiraLoadPat;
  fetchFn?: JiraFetchFn;
};

/** Nama penanda operationBusy selama penghapusan berjalan (menahan kedaluwarsa sesi). */
export const DOC_TRASHER_BUSY_NAME = 'docTrasher';

const globalFetch: JiraFetchFn = (url, init) => fetch(url, init);

/** Pilihan mode hapus (Requirement 14.3): Test saja, atau Test lalu Test Set. */
const MODE_OPTIONS: ReadonlyArray<{ value: CleanupMode; labelKey: string; hintKey: string }> = [
  { value: 'testsOnly', labelKey: 'trasher.mode.testsOnly', hintKey: 'trasher.mode.testsOnly.hint' },
  { value: 'testsAndSet', labelKey: 'trasher.mode.testsAndSet', hintKey: 'trasher.mode.testsAndSet.hint' },
];

export default function DocTrasherScreen({ session, onBack, loadPat, fetchFn }: DocTrasherScreenProps) {
  const { t } = useI18n();
  const { c } = useTheme();
  const pn = session.personalNumber;

  const load = useMemo<JiraLoadPat>(() => loadPat ?? (() => jiraCredentials.load(pn)), [loadPat, pn]);
  const client = useMemo(() => createJiraClient(load, fetchFn ?? globalFetch), [load, fetchFn]);

  // PAT Jira tersimpan? null = masih dibaca (Requirement 14.1). Tanpa PAT, Jira tidak dipanggil.
  const [patSaved, setPatSaved] = useState<boolean | null>(null);
  useEffect(() => {
    let active = true;
    setPatSaved(null);
    Promise.resolve()
      .then(() => load())
      .then(
        (pat) => {
          if (active) setPatSaved(typeof pat === 'string' && pat.trim() !== '');
        },
        () => {
          if (active) setPatSaved(false);
        },
      );
    return () => {
      active = false;
    };
  }, [load]);

  // Tur mini saat pertama kali dibuka (Requirement 17.2), setelah status PAT terbaca agar tata letak sudah stabil.
  const coachScroll = useCoachScroller(screenScope('trasher'));
  useScreenTour('trasher', COACH_SCREEN_STEPS.trasher, patSaved !== null, 1);

  const [epicLink, setEpicLink] = useState('');
  const epic = useMemo(() => epicState(epicLink), [epicLink]);
  const [phase, setPhase] = useState<TrasherPhase>('form');
  const [rows, setRows] = useState<TestSetRow[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [mode, setMode] = useState<CleanupMode>('testsOnly');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmText, setConfirmText] = useState('');
  const [progress, setProgress] = useState<CleanupProgress>({ done: 0, total: 0, current: null });
  const [summary, setSummary] = useState<CleanupSummary | null>(null);
  const [stopping, setStopping] = useState(false);

  const mountedRef = useRef(true);
  const searchSeqRef = useRef(0);
  const runningRef = useRef(false);
  const cancelRef = useRef<ReturnType<typeof createCancelToken> | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      searchSeqRef.current += 1;
      // Layar ditutup: hentikan pengambilan item baru.
      cancelRef.current?.cancel();
    };
  }, []);

  // Selama berjalan, sesi tidak boleh habis.
  const running = phase === 'running';
  useEffect(() => {
    if (!running) return;
    setOperationBusy(DOC_TRASHER_BUSY_NAME, true);
    return () => setOperationBusy(DOC_TRASHER_BUSY_NAME, false);
  }, [running]);

  function requestStop() {
    if (!runningRef.current) return;
    cancelRef.current?.cancel();
    setStopping(true);
  }

  // Back sistem saat berjalan meminta Hentikan, bukan menutup layar (item berjalan selesai dulu).
  useBackClosable(running && !stopping, requestStop);

  function handleBack() {
    if (running) {
      requestStop();
      return;
    }
    onBack();
  }

  const formBusy = phase !== 'form' || searching;
  const counting = rows !== null && rows.some((r) => r.count === undefined);

  function authOrMessage(error: Parameters<typeof isAuthFailure>[0], message: string): string {
    return isAuthFailure(error) ? t('trasher.auth') : t('trasher.search.error', { message });
  }

  async function search() {
    if (!epic.ok || !canSearch({ patSaved, epicOk: epic.ok, busy: formBusy })) return;
    const seq = (searchSeqRef.current += 1);
    const alive = () => mountedRef.current && searchSeqRef.current === seq;
    setSearching(true);
    setSearchError(null);
    setRows(null);
    setSelected([]);
    setSummary(null);
    const found = await client.searchTestSetsByEpic(epic.key);
    if (!alive()) return;
    setSearching(false);
    if (!found.ok) {
      haptic.error();
      setSearchError(authOrMessage(found.error, found.message));
      return;
    }
    setRows(found.value.map((i) => ({ key: i.key, summary: i.summary, count: undefined })));
    if (found.value.length === 0) return;
    // Jumlah Test dibaca per Test Set dengan konkurensi kecil; kegagalan satu Test Set tidak menghentikan sisanya.
    await mapLimit(found.value, COUNT_CONCURRENCY, async (item) => {
      const counted = await client.countTestsInTestSet(item.key);
      if (!alive()) return;
      setRows((prev) =>
        prev === null ? prev : prev.map((r) => (r.key === item.key ? { ...r, count: counted.ok ? counted.value : null } : r)),
      );
      if (!counted.ok && isAuthFailure(counted.error)) setSearchError(t('trasher.auth'));
    });
  }

  async function execute(keys: string[], previous: CleanupSummary | null) {
    if (runningRef.current || keys.length === 0) return;
    runningRef.current = true;
    const token = createCancelToken();
    cancelRef.current = token;
    setStopping(false);
    setProgress({ done: 0, total: 0, current: null });
    setPhase('running');
    try {
      const result = await runCleanup({
        client,
        testSetKeys: keys,
        mode: previous?.mode ?? mode,
        signal: token,
        onProgress: (p) => {
          if (mountedRef.current) setProgress(p);
        },
      });
      if (mountedRef.current) setSummary(previous ? mergeSummaries(previous, result) : result);
    } finally {
      runningRef.current = false;
      cancelRef.current = null;
      if (mountedRef.current) {
        setStopping(false);
        setPhase('done');
      }
    }
  }

  function openConfirm() {
    if (!canStartDelete({ phase, rows, selected })) return;
    setConfirmText('');
    setConfirmOpen(true);
  }

  function confirmDelete() {
    if (!isDeleteConfirmed(confirmText)) return;
    setConfirmOpen(false);
    setConfirmText('');
    void execute(selected, null);
  }

  function retryFailed() {
    if (summary === null) return;
    const keys = resultView(summary).remaining;
    void execute(keys, summary);
  }

  function changeEpic(text: string) {
    setEpicLink(text);
    // Hasil pencarian lama tidak berlaku untuk link baru.
    searchSeqRef.current += 1;
    setSearching(false);
    setRows(null);
    setSelected([]);
    setSearchError(null);
  }

  const totals = rows !== null ? planTotals(rows, selected, mode) : null;
  const startEnabled = canStartDelete({ phase, rows, selected });
  const view = summary !== null ? resultView(summary) : null;
  const percent = progressPercent(progress.done, progress.total);
  const searchEnabled = canSearch({ patSaved, epicOk: epic.ok, busy: formBusy });

  return (
    <Screen>
      <AppBar title={t('trasher.title')} onBack={handleBack} backLabel={t('common.back')} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Content {...coachScroll}>
          <CoachTarget id="trasher.intro">
            <Notice tone="warn" icon="warning-outline" text={t('trasher.intro')} />
          </CoachTarget>

          <Card>
            <CoachTarget id="trasher.epic">
              <Field
                label={t('trasher.epic.label')}
                error={epic.message}
                hint={t('trasher.epic.hint')}
              >
                <Input
                  value={epicLink}
                  onChangeText={changeEpic}
                  placeholder={t('trasher.epic.placeholder')}
                  invalid={epic.message !== null}
                  editable={!formBusy}
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="url"
                  accessibilityLabel={t('trasher.epic.label')}
                  returnKeyType="search"
                  onSubmitEditing={() => void search()}
                />
              </Field>
            </CoachTarget>
            {patSaved === null ? <Txt variant="small">{t('trasher.pat.checking')}</Txt> : null}
            {patSaved === false ? <Notice tone="warn" icon="key-outline" text={t('trasher.pat.missing')} /> : null}
            <CoachTarget id="trasher.search">
              <Button
                icon="search-outline"
                label={t('trasher.search.button')}
                loading={searching}
                loadingLabel={t('trasher.search.loading')}
                disabled={!searchEnabled}
                onPress={() => void search()}
              />
            </CoachTarget>
            {searchError !== null ? <Notice tone="danger" icon="alert-circle-outline" text={searchError} /> : null}
          </Card>

          {rows !== null && rows.length === 0 && !searching ? <Notice tone="neutral" text={t('trasher.search.empty')} /> : null}

          {rows !== null && rows.length > 0 ? (
            <Card>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <Txt variant="title" style={{ flex: 1 }}>
                  {t('trasher.list.title', { n: rows.length })}
                </Txt>
                <TextButton
                  label={allSelected(rows, selected) ? t('trasher.list.selectNone') : t('trasher.list.selectAll')}
                  disabled={phase !== 'form'}
                  onPress={() => setSelected(allSelected(rows, selected) ? [] : selectAllKeys(rows))}
                />
              </View>
              {counting ? <Txt variant="small">{t('trasher.search.counting')}</Txt> : null}
              {rows.map((row) => {
                const on = selected.includes(row.key);
                const countText =
                  row.count === undefined
                    ? t('trasher.list.testCounting')
                    : row.count === null
                      ? t('trasher.list.testUnknown')
                      : t('trasher.list.testCount', { n: row.count });
                return (
                  <Pressable
                    key={row.key}
                    onPress={() => setSelected((prev) => toggleSelected(prev, row.key))}
                    disabled={phase !== 'form'}
                    accessibilityRole="checkbox"
                    accessibilityLabel={t('trasher.list.item.a11y', { key: row.key, summary: row.summary, count: countText })}
                    accessibilityState={{ checked: on, disabled: phase !== 'form' }}
                    style={({ pressed }) => [
                      {
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 12,
                        padding: 12,
                        borderRadius: 10,
                        borderWidth: on ? 1.5 : 1,
                        borderColor: on ? c.brand : c.line,
                        backgroundColor: on ? c.brandTint : c.surface,
                      },
                      (pressed || phase !== 'form') && { opacity: 0.7 },
                    ]}
                  >
                    <Ionicons name={on ? 'checkbox' : 'square-outline'} size={22} color={on ? c.brand : c.ink3} />
                    <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                      <Txt variant="id">{row.key}</Txt>
                      <Txt variant="rowTitle" numberOfLines={2}>
                        {row.summary}
                      </Txt>
                      <Txt variant="small">{countText}</Txt>
                    </View>
                  </Pressable>
                );
              })}
            </Card>
          ) : null}

          {rows !== null && rows.length > 0 ? (
            <Card>
              <Txt variant="title">{t('trasher.mode.title')}</Txt>
              {MODE_OPTIONS.map(({ value: m, labelKey, hintKey }) => {
                const on = mode === m;
                return (
                  <Pressable
                    key={m}
                    onPress={() => setMode(m)}
                    disabled={phase !== 'form'}
                    accessibilityRole="radio"
                    accessibilityLabel={t(labelKey)}
                    accessibilityState={{ selected: on, checked: on, disabled: phase !== 'form' }}
                    style={({ pressed }) => [
                      { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingVertical: 4 },
                      (pressed || phase !== 'form') && { opacity: 0.7 },
                    ]}
                  >
                    <Ionicons name={on ? 'radio-button-on' : 'radio-button-off'} size={22} color={on ? c.brand : c.ink3} />
                    <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                      <Txt variant="rowTitle">{t(labelKey)}</Txt>
                      <Txt variant="small">{t(hintKey)}</Txt>
                    </View>
                  </Pressable>
                );
              })}
            </Card>
          ) : null}

          {rows !== null && rows.length > 0 && totals !== null && phase === 'form' ? (
            <Card>
              {totals.selected === 0 ? (
                <Txt variant="sub">{t('trasher.summary.none')}</Txt>
              ) : (
                <>
                  <Txt variant="rowTitle" color={c.danger}>
                    {mode === 'testsAndSet'
                      ? t('trasher.summary.testsAndSet', { tests: totals.tests, sets: totals.testSets })
                      : t('trasher.summary.testsOnly', { tests: totals.tests })}
                  </Txt>
                  {totals.unknown > 0 ? <Txt variant="small">{t('trasher.summary.unknown', { n: totals.unknown })}</Txt> : null}
                </>
              )}
              <Button
                variant="danger"
                icon="trash-outline"
                label={t('trasher.delete.button')}
                disabled={!startEnabled}
                onPress={openConfirm}
              />
            </Card>
          ) : null}

          {phase === 'running' ? (
            <Card>
              <Txt variant="title">{t('trasher.running.title')}</Txt>
              {progress.total === 0 ? (
                <Txt variant="sub">{t('trasher.running.preparing')}</Txt>
              ) : (
                <>
                  <ProgressBar value={percent} />
                  <Txt variant="sub">{t('trasher.running.progress', { done: progress.done, total: progress.total })}</Txt>
                  {progress.current ? <Txt variant="meta">{t('trasher.running.current', { key: progress.current })}</Txt> : null}
                </>
              )}
              {stopping ? <Txt variant="small">{t('trasher.running.stopHint')}</Txt> : null}
              <Button
                variant="secondary"
                icon="stop-circle-outline"
                label={t('trasher.running.stop')}
                loading={stopping}
                loadingLabel={t('trasher.running.stopping')}
                onPress={requestStop}
              />
            </Card>
          ) : null}

          {phase === 'done' && view !== null ? (
            <Card>
              <Txt variant="title">{t('trasher.result.title')}</Txt>
              {view.stopped === 'cancelled' ? <Notice tone="warn" icon="hand-left-outline" text={t('trasher.result.stopped.cancelled')} /> : null}
              {view.stopped === 'auth' ? (
                <Notice
                  tone="danger"
                  icon="lock-closed-outline"
                  text={summary?.message ? `${t('trasher.result.stopped.auth')} ${summary.message}` : t('trasher.result.stopped.auth')}
                />
              ) : null}
              {view.allDone ? <Notice tone="ok" icon="checkmark-circle-outline" text={t('trasher.result.allDone')} /> : null}
              <Stats
                flush={false}
                items={[
                  { label: t('trasher.result.deleted'), value: view.deleted, tone: 'ok', wrap: true },
                  { label: t('trasher.result.notFound'), value: view.notFound, wrap: true },
                  { label: t('trasher.result.failed'), value: view.failed, tone: view.failed > 0 ? 'danger' : 'neutral', wrap: true },
                ]}
              />
              {summary?.mode === 'testsAndSet' ? (
                <Stats
                  flush={false}
                  items={[
                    { label: t('trasher.result.setsDeleted'), value: view.setsDeleted, tone: 'ok', wrap: true },
                    { label: t('trasher.result.setsSkipped'), value: view.setsSkipped, tone: view.setsSkipped > 0 ? 'warn' : 'neutral', wrap: true },
                  ]}
                />
              ) : null}
              {view.failures.length > 0 ? (
                <View style={{ gap: 4 }}>
                  <Txt variant="label">{t('trasher.result.failures')}</Txt>
                  {view.failures.slice(0, RESULT_LIST_LIMIT).map((f) => (
                    <Txt key={f.key} variant="small">
                      {t('trasher.result.failureItem', { key: f.key, message: f.message })}
                    </Txt>
                  ))}
                  {view.failures.length > RESULT_LIST_LIMIT ? (
                    <Txt variant="small">{t('trasher.result.more', { n: view.failures.length - RESULT_LIST_LIMIT })}</Txt>
                  ) : null}
                </View>
              ) : null}
              {view.setReasons.length > 0 ? (
                <View style={{ gap: 4 }}>
                  {view.setReasons.slice(0, RESULT_LIST_LIMIT).map((r) => (
                    <Txt key={r.key} variant="small">
                      {t('trasher.result.failureItem', { key: r.key, message: r.reason })}
                    </Txt>
                  ))}
                </View>
              ) : null}
              {view.canRetry ? (
                <Button variant="secondary" icon="refresh-outline" label={t('trasher.result.retry')} onPress={retryFailed} />
              ) : null}
              <Button label={t('trasher.result.done')} onPress={onBack} />
            </Card>
          ) : null}
        </Content>
      </KeyboardAvoidingView>

      <TypeConfirmDialog
        visible={confirmOpen}
        title={t('trasher.confirm.title')}
        message={
          totals === null
            ? ''
            : mode === 'testsAndSet'
              ? t('trasher.summary.testsAndSet', { tests: totals.tests, sets: totals.testSets })
              : t('trasher.summary.testsOnly', { tests: totals.tests })
        }
        prompt={t('trasher.confirm.prompt', { word: CONFIRM_WORD })}
        placeholder={t('trasher.confirm.placeholder')}
        inputAccessibilityLabel={t('trasher.confirm.input.a11y', { word: CONFIRM_WORD })}
        value={confirmText}
        onChangeText={setConfirmText}
        matches={isDeleteConfirmed(confirmText)}
        confirmLabel={t('trasher.confirm.ok')}
        cancelLabel={t('trasher.confirm.cancel')}
        onConfirm={confirmDelete}
        onCancel={() => {
          setConfirmOpen(false);
          setConfirmText('');
        }}
      />
    </Screen>
  );
}
