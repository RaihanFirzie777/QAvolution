// Phase 10 Part 3 (revisi) task 11.2: langkah Review Defect_Wizard, satu defect per layar.
// Requirement 4.3, 5.1 sampai 5.8, 12.5. Komponen terkontrol: setiap perubahan langsung memanggil
// onChange(next), dan wizard menyimpannya lewat saveDefectGroup (simpan otomatis, Req 5.6).
// Aturan murni ada di utils/defectGroup dan utils/defectReview.
import React, { useEffect, useRef, useState } from 'react';
import { Image, Linking, Pressable, ScrollView, View } from 'react-native';
import CalendarPicker from '../CalendarPicker';
import { useConfirmDialog } from '../useConfirmDialog';
import { Button, Card, Chip, ErrorText, Field, Input, Notice, Tag, TextButton, Txt, type Tone } from '../ui';
import { useI18n } from '../../i18n/I18nProvider';
import { expoPickerPort } from '../../services/expoAdapters';
import type { JiraFetchFn } from '../../services/jira';
import { createJiraClient, type JiraLoadPat } from '../../services/jiraClient';
import { pickMedia } from '../../services/mediaPicker';
import { useTheme } from '../../theme/ThemeProvider';
import { fromIsoDate, toIsoDate } from '../../utils/calendarGrid';
import { computeAging, computeDuration, SEVERITIES, type DefectDraft } from '../../utils/defectDraft';
import {
  addBlankDefect,
  canProceedToSend,
  defectReadiness,
  hasJiraKey,
  pendingDefects,
  removeDefectFromGroup,
  updateDefectInGroup,
  type DefectGroup,
  type DefectReadiness,
} from '../../utils/defectGroup';
import {
  applyGroupHeader,
  canEditGroupHeader,
  clampIndex,
  incompleteCount,
  indexAfterRemove,
  isValidGroupTitle,
  renameDefectId,
} from '../../utils/defectReview';
import { decideSitLookup } from '../../utils/defectWizard';
import { haptic } from '../../utils/haptics';
import { jiraCredentials } from '../../utils/jiraCredentials';
import { parseJiraIssueKey } from '../../utils/jiraIssueLink';
import { jiraBrowseUrl } from './defectTone';

export type DefectReviewStepProps = {
  group: DefectGroup;
  /** Dipanggil segera pada setiap perubahan; wizard menyimpan lewat saveDefectGroup. */
  onChange: (next: DefectGroup) => void;
  /** Ke langkah Kirim. */
  onNext: () => void;
  disabled?: boolean;
  /** PN user login, untuk memuat PAT Jira saat Task SIT diubah. */
  personalNumber: string;
  /** Hanya untuk tes: pengganti PAT dan fetch produksi. */
  loadPat?: JiraLoadPat;
  fetchFn?: JiraFetchFn;
  /** Hanya untuk tes: tanggal hari ini YYYY-MM-DD. */
  today?: string;
};

const globalFetch: JiraFetchFn = (url, init) => fetch(url, init);

type CalendarTarget = 'detected' | 'closed' | null;

function readinessTone(r: DefectReadiness): Tone {
  if (r.status === 'created') return 'ok';
  if (r.status === 'ready') return 'brand';
  return 'warn';
}

function readinessLabelKey(r: DefectReadiness): string {
  if (r.status === 'created') return 'defect.wiz.review.status.created';
  if (r.status === 'ready') return 'defect.wiz.review.status.ready';
  return 'defect.wiz.review.status.incomplete';
}

export default function DefectReviewStep({
  group,
  onChange,
  onNext,
  disabled = false,
  personalNumber,
  loadPat,
  fetchFn,
  today: todayProp,
}: DefectReviewStepProps) {
  const { t, tm } = useI18n();
  const { c } = useTheme();
  const { confirm, dialog } = useConfirmDialog();
  const today = todayProp ?? toIsoDate(new Date());

  const total = group.defects.length;
  const [index, setIndex] = useState(0);
  const current: DefectDraft | undefined = group.defects[clampIndex(index, total)];
  const currentIndex = clampIndex(index, total);

  const [idText, setIdText] = useState(current?.defectId ?? '');
  const [idError, setIdError] = useState<string | null>(null);
  const [calendar, setCalendar] = useState<CalendarTarget>(null);
  const [pickMessage, setPickMessage] = useState<string | null>(null);
  const [linkError, setLinkError] = useState(false);

  const headerEditable = canEditGroupHeader(group);
  const [editingHeader, setEditingHeader] = useState(false);
  const [titleText, setTitleText] = useState(group.title);
  const [sitText, setSitText] = useState(group.sitTaskKey);
  const [headerBusy, setHeaderBusy] = useState(false);
  const [headerError, setHeaderError] = useState<string | null>(null);
  const headerInFlight = useRef(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Indeks tetap dalam rentang bila daftar berubah dari luar.
  useEffect(() => {
    if (index !== currentIndex) setIndex(currentIndex);
  }, [index, currentIndex]);

  // Teks Defect ID mengikuti defect yang sedang dilihat.
  const currentId = current?.defectId ?? '';
  useEffect(() => {
    setIdText(currentId);
    setIdError(null);
    setPickMessage(null);
    setLinkError(false);
  }, [currentId, currentIndex]);

  // Bila tiket dibuat saat sedang mengubah kepala, mode ubah ditutup.
  useEffect(() => {
    if (!headerEditable) setEditingHeader(false);
  }, [headerEditable]);

  const locked = disabled || headerBusy;
  const keyed = current !== undefined && hasJiraKey(current);
  const editable = current !== undefined && !keyed && !locked;
  const readiness = current === undefined ? null : defectReadiness(current, today);
  const reasons = readiness?.status === 'incomplete' ? readiness.reasons : [];
  const needsWork = incompleteCount(group, today);
  const pendingCount = pendingDefects(group).length;
  const proceed = canProceedToSend(group, today) && !locked;

  const patch = (p: Partial<DefectDraft>) => {
    if (!editable || current === undefined) return;
    onChange(updateDefectInGroup(group, current.defectId, p));
  };

  const goTo = (i: number) => setIndex(clampIndex(i, total));

  const commitDefectId = () => {
    if (!editable || current === undefined) return;
    const result = renameDefectId(group, current.defectId, idText);
    if (!result.ok) {
      haptic.error();
      setIdError(
        result.reason === 'duplicate'
          ? t('defect.wiz.review.id.duplicate', { id: idText.trim() })
          : t('defect.wiz.review.id.empty'),
      );
      setIdText(current.defectId);
      return;
    }
    setIdError(null);
    if (result.group !== group) onChange(result.group);
  };

  const addDefect = () => {
    if (locked) return;
    const next = addBlankDefect(group, today, new Date().toISOString());
    onChange(next);
    setIndex(next.defects.length - 1);
  };

  const confirmRemove = () => {
    if (!editable || current === undefined) return;
    const target = current;
    const removedIndex = currentIndex;
    confirm({
      title: t('defect.wiz.review.remove.title'),
      message: t('defect.wiz.review.remove.message', { id: target.defectId }),
      confirmLabel: t('defect.wiz.review.remove.confirm'),
      cancelLabel: t('defect.actions.cancel'),
      tone: 'danger',
      onConfirm: () => {
        const next = removeDefectFromGroup(group, target.defectId);
        if (next === group) return;
        onChange(next);
        setIndex(indexAfterRemove(removedIndex, removedIndex, total));
      },
    });
  };

  const pickScreenshot = async () => {
    if (!editable) return;
    setPickMessage(null);
    const picked = await pickMedia(expoPickerPort, 'gallery');
    if (!mountedRef.current) return;
    if (picked.status === 'picked') patch({ screenshotUri: picked.uri });
    else if (picked.status === 'rejected') setPickMessage(t('defect.form.screenshot.imageOnly'));
    else if (picked.status === 'denied' || picked.status === 'error') setPickMessage(tm(picked.message));
  };

  const openTicket = (key: string) => {
    setLinkError(false);
    Linking.openURL(jiraBrowseUrl(key)).catch(() => setLinkError(true));
  };

  const startHeaderEdit = () => {
    if (!headerEditable || locked) return;
    setTitleText(group.title);
    setSitText(group.sitTaskKey);
    setHeaderError(null);
    setEditingHeader(true);
  };

  const cancelHeaderEdit = () => {
    if (headerInFlight.current) return;
    setEditingHeader(false);
    setHeaderError(null);
  };

  /** Simpan judul dan Task SIT. SIT yang berubah divalidasi ulang lewat getIssue (Req 3.3, 12.5). */
  const saveHeader = async () => {
    if (headerInFlight.current || !headerEditable || disabled) return;
    if (!isValidGroupTitle(titleText)) {
      haptic.error();
      setHeaderError(t('defect.wiz.review.header.titleInvalid'));
      return;
    }
    const key = parseJiraIssueKey(sitText);
    if (key === null) {
      haptic.error();
      setHeaderError(t('defect.sit.invalid'));
      return;
    }
    if (key === group.sitTaskKey) {
      onChange(applyGroupHeader(group, { title: titleText, sitTaskKey: key, sitTaskTitle: group.sitTaskTitle }));
      setEditingHeader(false);
      setHeaderError(null);
      return;
    }
    headerInFlight.current = true;
    setHeaderBusy(true);
    setHeaderError(null);
    try {
      const load = loadPat ?? (() => jiraCredentials.load(personalNumber));
      if ((await load()) === null) {
        haptic.error();
        if (mountedRef.current) setHeaderError(t('defect.pat.missing'));
        return;
      }
      const result = await createJiraClient(load, fetchFn ?? globalFetch).getIssue(key);
      const decision = decideSitLookup(result, key);
      if (!mountedRef.current) return;
      if (!decision.ok) {
        haptic.error();
        setHeaderError(t(decision.errorKey));
        return;
      }
      onChange(applyGroupHeader(group, { title: titleText, sitTaskKey: decision.key, sitTaskTitle: decision.title }));
      haptic.success();
      setEditingHeader(false);
    } catch {
      haptic.error();
      if (mountedRef.current) setHeaderError(t('defect.error.generic'));
    } finally {
      headerInFlight.current = false;
      if (mountedRef.current) setHeaderBusy(false);
    }
  };

  const renderHeader = () => {
    if (editingHeader && headerEditable) {
      return (
        <Card>
          <Field label={t('defect.wiz.review.header.title')}>
            <Input
              value={titleText}
              onChangeText={setTitleText}
              maxLength={120}
              editable={!locked}
              accessibilityLabel={t('defect.wiz.review.header.title')}
            />
          </Field>
          <Field label={t('defect.sit.label')} error={headerError}>
            <Input
              value={sitText}
              onChangeText={setSitText}
              placeholder={t('defect.sit.placeholder')}
              autoCapitalize="none"
              autoCorrect={false}
              editable={!locked}
              invalid={headerError !== null}
              accessibilityLabel={t('defect.sit.label')}
            />
          </Field>
          <View style={{ flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 16 }}>
            <TextButton label={t('defect.actions.cancel')} tone="muted" onPress={cancelHeaderEdit} disabled={headerBusy} />
            <Button
              variant="secondary"
              size="sm"
              label={headerBusy ? t('defect.sit.checking') : t('defect.wiz.review.header.save')}
              onPress={saveHeader}
              loading={headerBusy}
              disabled={disabled || titleText.trim() === '' || sitText.trim() === ''}
            />
          </View>
        </Card>
      );
    }
    return (
      <Card>
        <Txt variant="label">{t('defect.wiz.review.header.title')}</Txt>
        <Txt variant="title">{group.title}</Txt>
        <Txt variant="label">{t('defect.wiz.review.header.sit')}</Txt>
        <Pressable
          onPress={() => openTicket(group.sitTaskKey)}
          accessibilityRole="link"
          accessibilityLabel={t('defect.form.openTicket', { key: group.sitTaskKey })}
        >
          <Txt variant="mono" style={{ color: c.brand, textDecorationLine: 'underline' }}>
            {group.sitTaskKey}
          </Txt>
        </Pressable>
        {group.sitTaskTitle ? <Txt variant="small">{group.sitTaskTitle}</Txt> : null}
        {headerEditable ? (
          <View style={{ flexDirection: 'row', justifyContent: 'flex-end' }}>
            <TextButton label={t('defect.wiz.review.header.edit')} onPress={startHeaderEdit} disabled={locked} />
          </View>
        ) : (
          <Txt variant="meta">{t('defect.wiz.review.header.locked')}</Txt>
        )}
      </Card>
    );
  };

  const renderChips = () => (
    <View style={{ gap: 6 }}>
      <Txt variant="label">{t('defect.wiz.review.list')}</Txt>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 2 }}>
        {group.defects.map((d, i) => {
          const r = defectReadiness(d, today);
          const status = t(readinessLabelKey(r));
          return (
            <Chip
              key={`${d.defectId}-${i}`}
              label={d.defectId}
              tone={readinessTone(r)}
              icon={r.status === 'created' ? 'checkmark-circle' : r.status === 'ready' ? 'ellipse-outline' : 'alert-circle'}
              selected={i === currentIndex}
              onPress={() => goTo(i)}
              accessibilityLabel={`${d.defectId}, ${status}`}
            />
          );
        })}
      </ScrollView>
    </View>
  );

  const renderKeyed = (d: DefectDraft) => {
    const key = d.jiraKey as string;
    const duration = computeDuration(d.detectedDate, d.closedDate);
    return (
      <Card>
        <Notice tone="ok" icon="checkmark-circle" text={t('defect.wiz.review.readOnly')} />
        <Pressable onPress={() => openTicket(key)} accessibilityRole="link" accessibilityLabel={t('defect.form.openTicket', { key })}>
          <Txt variant="mono" style={{ color: c.brand, textDecorationLine: 'underline' }}>
            {key}
          </Txt>
        </Pressable>
        {d.jiraStatus ? <Tag label={t('defect.wiz.review.jiraStatus', { status: d.jiraStatus })} /> : null}
        <ReadRow label={t('defect.form.defectId')} value={d.defectId} mono />
        <ReadRow label={t('defect.form.detectedDate')} value={d.detectedDate || '-'} mono />
        <ReadRow label={t('defect.wiz.review.closedDate')} value={d.closedDate ?? '-'} mono />
        <ReadRow label={t('defect.form.description')} value={d.description} />
        <ReadRow label={t('defect.form.severity')} value={t(`defect.severity.${d.severity}`)} />
        <ReadRow label={t('defect.form.assignee')} value={d.assigneePn || '-'} mono />
        <ReadRow
          label={t('defect.wiz.review.aging')}
          value={t('defect.wiz.review.days', { n: computeAging(d.detectedDate, d.closedDate, today) })}
        />
        <ReadRow
          label={t('defect.wiz.review.duration')}
          value={duration === null ? '-' : t('defect.wiz.review.days', { n: duration })}
        />
        {d.attachmentNote ? <Tag label={t('defect.import.attachNote')} tone="warn" /> : null}
      </Card>
    );
  };

  const renderForm = (d: DefectDraft) => {
    const duration = computeDuration(d.detectedDate, d.closedDate);
    const preview = d.screenshotUri ?? (d.screenshotUrl && d.screenshotUrl.trim() !== '' ? d.screenshotUrl : null);
    return (
      <Card>
        {readiness?.status === 'incomplete' ? (
          <Notice
            tone="warn"
            icon="alert-circle"
            text={reasons.map((r) => t(`defect.wiz.review.reason.${r}`)).join(' ')}
          />
        ) : null}

        <Field label={t('defect.form.defectId')} error={idError}>
          <Input
            value={idText}
            onChangeText={(v) => {
              setIdText(v);
              setIdError(null);
            }}
            onBlur={commitDefectId}
            onSubmitEditing={commitDefectId}
            autoCapitalize="characters"
            autoCorrect={false}
            mono
            editable={editable}
            invalid={idError !== null}
            accessibilityLabel={t('defect.form.defectId')}
          />
        </Field>

        <Field label={t('defect.form.detectedDate')} error={reasons.includes('date') ? t('defect.wiz.review.reason.date') : null}>
          <Pressable
            onPress={() => setCalendar('detected')}
            disabled={!editable}
            accessibilityRole="button"
            accessibilityLabel={`${t('defect.form.detectedDate')} ${d.detectedDate || t('defect.wiz.review.date.pick')}`}
          >
            <View pointerEvents="none">
              <Input
                value={d.detectedDate}
                placeholder={t('defect.wiz.review.date.pick')}
                editable={false}
                mono
                invalid={reasons.includes('date')}
              />
            </View>
          </Pressable>
        </Field>

        <Field label={t('defect.wiz.review.closedDate')} hint={t('defect.wiz.review.closedDate.hint')}>
          <Pressable
            onPress={() => setCalendar('closed')}
            disabled={!editable}
            accessibilityRole="button"
            accessibilityLabel={`${t('defect.wiz.review.closedDate')} ${d.closedDate ?? t('defect.wiz.review.closedDate.empty')}`}
          >
            <View pointerEvents="none">
              <Input value={d.closedDate ?? ''} placeholder={t('defect.wiz.review.closedDate.empty')} editable={false} mono />
            </View>
          </Pressable>
          {d.closedDate !== null ? (
            <TextButton
              label={t('defect.wiz.review.closedDate.clear')}
              tone="muted"
              onPress={() => patch({ closedDate: null })}
              disabled={!editable}
            />
          ) : null}
        </Field>

        <View style={{ flexDirection: 'row', gap: 16 }}>
          <View style={{ flex: 1 }}>
            <ReadRow
              label={t('defect.wiz.review.aging')}
              value={t('defect.wiz.review.days', { n: computeAging(d.detectedDate, d.closedDate, today) })}
            />
          </View>
          <View style={{ flex: 1 }}>
            <ReadRow
              label={t('defect.wiz.review.duration')}
              value={duration === null ? '-' : t('defect.wiz.review.days', { n: duration })}
            />
          </View>
        </View>

        <Field
          label={t('defect.form.description')}
          error={reasons.includes('description') ? t('defect.wiz.review.reason.description') : null}
        >
          <Input
            value={d.description}
            onChangeText={(v) => patch({ description: v })}
            multiline
            editable={editable}
            invalid={reasons.includes('description')}
            accessibilityLabel={t('defect.form.description')}
          />
        </Field>

        <Field label={t('defect.form.severity')}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {SEVERITIES.map((s) => (
              <Chip
                key={s}
                label={t(`defect.severity.${s}`)}
                selected={d.severity === s}
                disabled={!editable}
                onPress={() => patch({ severity: s })}
              />
            ))}
          </View>
        </Field>

        <Field
          label={t('defect.form.assignee')}
          hint={d.assigneeNote ? t('defect.wiz.review.assigneeNote', { note: d.assigneeNote }) : undefined}
          error={reasons.includes('pn') ? t('defect.wiz.review.reason.pn') : null}
        >
          <Input
            value={d.assigneePn}
            onChangeText={(v) => patch({ assigneePn: v })}
            keyboardType="number-pad"
            placeholder={t('defect.wiz.review.pn.placeholder')}
            autoCorrect={false}
            mono
            maxLength={12}
            editable={editable}
            invalid={reasons.includes('pn')}
            accessibilityLabel={t('defect.form.assignee')}
          />
        </Field>

        <Field label={t('defect.form.screenshot')} error={pickMessage}>
          {preview !== null ? (
            <View style={{ gap: 8 }}>
              <Image
                source={{ uri: preview }}
                style={{ width: '100%', height: 180, borderRadius: 8, backgroundColor: c.surface2 }}
                resizeMode="contain"
                accessibilityIgnoresInvertColors
              />
              {d.screenshotUri === null ? <Txt variant="meta">{t('defect.wiz.review.screenshot.fromSheet')}</Txt> : null}
              <View style={{ flexDirection: 'row', gap: 16 }}>
                <TextButton label={t('defect.form.screenshot.pick')} onPress={pickScreenshot} disabled={!editable} />
                <TextButton
                  label={t('defect.form.screenshot.remove')}
                  tone="muted"
                  onPress={() => patch({ screenshotUri: null, screenshotUrl: undefined })}
                  disabled={!editable}
                />
              </View>
            </View>
          ) : (
            <Button
              variant="secondary"
              label={t('defect.form.screenshot.pick')}
              onPress={pickScreenshot}
              disabled={!editable}
            />
          )}
        </Field>

        <View style={{ flexDirection: 'row', justifyContent: 'flex-end' }}>
          <TextButton
            label={t('defect.wiz.review.remove')}
            tone="danger"
            icon="trash-outline"
            onPress={confirmRemove}
            disabled={!editable}
          />
        </View>
      </Card>
    );
  };

  const calendarValue =
    current === undefined
      ? null
      : calendar === 'closed'
        ? fromIsoDate(current.closedDate ?? '') ?? fromIsoDate(current.detectedDate)
        : fromIsoDate(current.detectedDate);
  const todayDate = fromIsoDate(today) ?? new Date();

  return (
    <View style={{ gap: 12 }}>
      {dialog}
      {renderHeader()}

      {total === 0 ? (
        <Card>
          <Txt variant="small">{t('defect.wiz.review.empty')}</Txt>
        </Card>
      ) : (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <TextButton
              label={t('defect.wiz.review.prev')}
              icon="chevron-back"
              onPress={() => goTo(currentIndex - 1)}
              disabled={currentIndex <= 0}
            />
            <Txt variant="label" accessibilityLiveRegion="polite">
              {t('defect.wiz.review.counter', { n: currentIndex + 1, total })}
            </Txt>
            <TextButton
              label={t('defect.wiz.review.next')}
              icon="chevron-forward"
              onPress={() => goTo(currentIndex + 1)}
              disabled={currentIndex >= total - 1}
            />
          </View>
          {renderChips()}
          {current !== undefined && readiness !== null ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Txt variant="mono">{current.defectId}</Txt>
              <Tag label={t(readinessLabelKey(readiness))} tone={readinessTone(readiness)} />
            </View>
          ) : null}
          {current !== undefined ? (keyed ? renderKeyed(current) : renderForm(current)) : null}
        </>
      )}

      {linkError ? <ErrorText text={t('defect.table.openFailed')} /> : null}

      <Button variant="secondary" icon="add" label={t('defect.wiz.review.add')} onPress={addDefect} disabled={locked} />

      <Txt variant="meta">{t('defect.wiz.review.autosave')}</Txt>
      {pendingCount === 0 && total > 0 ? (
        <Txt variant="small">{t('defect.wiz.review.allCreated')}</Txt>
      ) : needsWork > 0 ? (
        <Txt variant="small" accessibilityLiveRegion="polite">
          {t('defect.wiz.review.needsWork', { n: needsWork })}
        </Txt>
      ) : null}
      <Button label={t('defect.wiz.review.toSend')} onPress={onNext} disabled={!proceed} />

      <CalendarPicker
        visible={calendar !== null && current !== undefined}
        value={calendarValue}
        minDate={calendar === 'closed' && current !== undefined ? fromIsoDate(current.detectedDate) : null}
        maxDate={todayDate}
        title={calendar === 'closed' ? t('defect.wiz.review.closedDate') : t('defect.form.detectedDate')}
        onSelect={(date) => {
          const iso = toIsoDate(date);
          if (calendar === 'closed') patch({ closedDate: iso });
          else patch({ detectedDate: iso });
          setCalendar(null);
        }}
        onClose={() => setCalendar(null)}
      />
    </View>
  );
}

function ReadRow({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <View style={{ gap: 2 }}>
      <Txt variant="label">{label}</Txt>
      <Txt variant={mono ? 'mono' : 'body'}>{value}</Txt>
    </View>
  );
}
