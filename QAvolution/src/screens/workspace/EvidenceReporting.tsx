// src/screens/workspace/EvidenceReporting.tsx
// Workspace module 3: Evidence & Reporting (Req 8).
//
// - Summary_Report with Pass / Fail / Blocked counts of the product (Req 8.5).
// - Evidence per Test_Case with status, note and localized timestamp (Req 8.1).
// - Record form with a status choice and a note; submitting calls the store's
//   recordEvidence, which validates and persists (Req 8.2, 8.3, 8.4).
// - Empty state when the product has no Test_Cases (Req 8.8).

import React, { useMemo, useState } from 'react';
import { View } from 'react-native';

import {
  Button,
  Card,
  Chip,
  Content,
  Divider,
  EmptyState,
  ErrorText,
  Field,
  Input,
  SectionLabel,
  Stats,
  Tag,
  TextButton,
  Txt,
  resultTone,
} from '../../components/ui';
import { useI18n } from '../../i18n/I18nProvider';
import { useStore } from '../../store/StoreProvider';
import { evidenceForTestCase, summaryReport, testCasesForProduct } from '../../store/selectors';
import type { Evidence, EvidenceStatus, TestCase } from '../../types/workspace';
import { haptic } from '../../utils/haptics';

export type EvidenceReportingProps = {
  /** The Active_Product whose Test_Cases and Evidence are shown. */
  productId: string;
};

export const EMPTY_TEST_CASES_MESSAGE = 'Buat test case terlebih dahulu di Test Case Studio';
export const STATUS_REQUIRED_MESSAGE = 'Pilih status hasil';

const STATUSES: readonly EvidenceStatus[] = ['Pass', 'Fail', 'Blocked'];

function formatTimestamp(iso: string, locale: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleString(locale, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

type RecordFormProps = {
  testCaseId: string;
  onDone: () => void;
};

function RecordForm({ testCaseId, onDone }: RecordFormProps) {
  const { recordEvidence } = useStore();
  const { t, tm } = useI18n();
  const [status, setStatus] = useState<EvidenceStatus | null>(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  const submit = () => {
    const result = recordEvidence(testCaseId, { status, note });
    if (result.ok) {
      haptic.success();
      setStatus(null);
      setNote('');
      setError(null);
      onDone();
      return;
    }
    // Keep the form open and show the first validation message (Req 8.3).
    haptic.error();
    const messages = Object.values(result.errors);
    setError(result.errors.status ?? messages[0] ?? t('ev.err.status'));
  };

  return (
    <View style={{ gap: 14 }}>
      <Divider />
      <Field label={t('ev.statusLabel')}>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {STATUSES.map((s) => (
            <Chip
              key={s}
              flex
              label={tm(s)}
              tone={resultTone(s)}
              selected={status === s}
              onPress={() => {
                setStatus(s);
                setError(null);
              }}
            />
          ))}
        </View>
      </Field>

      <Field label={t('ev.noteLabel')}>
        <Input value={note} onChangeText={setNote} placeholder={t('ev.notePh')} multiline />
      </Field>

      {error !== null && <ErrorText text={tm(error)} />}

      <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 10 }}>
        <Button label={t('common.cancel')} variant="secondary" onPress={onDone} />
        <Button label={t('common.save')} icon="save-outline" onPress={submit} />
      </View>
    </View>
  );
}

type TestCaseCardProps = {
  testCase: TestCase;
  evidence: Evidence[];
  formOpen: boolean;
  onOpenForm: () => void;
  onCloseForm: () => void;
};

function TestCaseCard({ testCase, evidence, formOpen, onOpenForm, onCloseForm }: TestCaseCardProps) {
  const { t, tm, locale } = useI18n();
  return (
    <Card>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Txt variant="id">{testCase.id}</Txt>
          <Txt variant="rowTitle">{testCase.title}</Txt>
        </View>
        {!formOpen && <TextButton label={t('ev.record')} icon="add" onPress={onOpenForm} />}
      </View>

      {evidence.length === 0 ? (
        <Txt variant="sub">{t('ev.noEvidence')}</Txt>
      ) : (
        evidence.map((e) => (
          <View key={e.id}>
            <Divider style={{ marginBottom: 10 }} />
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <Tag label={tm(e.status)} tone={resultTone(e.status)} />
              <Txt variant="meta">{formatTimestamp(e.createdAt, locale)}</Txt>
            </View>
            <Txt variant="body" style={{ marginTop: 6 }}>
              {e.note.trim().length > 0 ? e.note : t('ev.noNote')}
            </Txt>
          </View>
        ))
      )}

      {formOpen && <RecordForm testCaseId={testCase.id} onDone={onCloseForm} />}
    </Card>
  );
}

export default function EvidenceReporting({ productId }: EvidenceReportingProps) {
  const { state } = useStore();
  const { t } = useI18n();
  const [formFor, setFormFor] = useState<string | null>(null);

  const counts = useMemo(() => summaryReport(state, productId), [state, productId]);
  const testCases = useMemo(() => testCasesForProduct(state, productId), [state, productId]);
  const total = counts.Pass + counts.Fail + counts.Blocked;

  return (
    <Content nestedScrollEnabled gap={20}>
      <View>
        <SectionLabel text={t('ev.summaryTitle')} right={<Txt variant="meta">{t('ev.total', { n: total })}</Txt>} />
        <Card>
          <Stats
            items={STATUSES.map((s) => ({ label: t(`result.${s}`), value: counts[s], tone: resultTone(s) }))}
          />
        </Card>
      </View>

      {testCases.length === 0 ? (
        <EmptyState body={t('ev.empty')} />
      ) : (
        <View style={{ gap: 12 }}>
          <SectionLabel text={t('ev.listTitle')} count={testCases.length} />
          {testCases.map((tc) => (
            <TestCaseCard
              key={tc.id}
              testCase={tc}
              evidence={evidenceForTestCase(state, tc.id)}
              formOpen={formFor === tc.id}
              onOpenForm={() => setFormFor(tc.id)}
              onCloseForm={() => setFormFor((cur) => (cur === tc.id ? null : cur))}
            />
          ))}
        </View>
      )}
    </Content>
  );
}
