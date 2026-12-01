// src/screens/workspace/RequirementAnalyzer.tsx
// Workspace module 1: Requirement Analyzer (Req 6).
//
// - Lists every Requirement of the Active_Product with id, title, status and
//   priority (Req 6.1).
// - Shows the Analysis_Summary: counts per status and per priority, plus the
//   Requirements without a linked Test_Case (Req 6.2, 6.3, 6.4).
// - Tapping a Requirement expands its description and linked Test_Cases
//   (Req 6.7). Tapping it again collapses it.
// - Shows "Belum ada requirement" when the product has no Requirements (Req 6.8).
//
// All data is derived from the shared store through pure selectors and is
// limited to `productId` (Req 5.6, 5.7). The parent (WorkspaceScreen) passes the
// Active_Product id; the expanded row resets when that id changes.

import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { Card, Content, Divider, EmptyState, ListGroup, Row, SectionLabel, Stats, Tag, Txt, type Tone } from '../../components/ui';
import { useI18n } from '../../i18n/I18nProvider';
import { useTheme } from '../../theme/ThemeProvider';
import { useStore } from '../../store/StoreProvider';
import { analysisSummary, requirementsForProduct, testCasesForRequirement } from '../../store/selectors';
import type { Priority, Requirement, RequirementStatus } from '../../types/workspace';

export type RequirementAnalyzerProps = {
  /** Id of the Active_Product whose Requirements are shown. */
  productId: string;
};

const STATUS_ORDER: RequirementStatus[] = ['Draft', 'Aktif', 'Selesai'];
const PRIORITY_ORDER: Priority[] = ['Tinggi', 'Sedang', 'Rendah'];

const STATUS_TONES: Record<RequirementStatus, Tone> = {
  Draft: 'warn',
  Aktif: 'brand',
  Selesai: 'ok',
};

const PRIORITY_TONES: Record<Priority, Tone> = {
  Tinggi: 'danger',
  Sedang: 'warn',
  Rendah: 'ok',
};

export default function RequirementAnalyzer({ productId }: RequirementAnalyzerProps) {
  const { state } = useStore();
  const { t, tm } = useI18n();
  const { c } = useTheme();
  const [expandedId, setExpandedId] = useState<string | null>(null);

  // Reset the expanded Requirement when the Active_Product changes (Req 5.6).
  useEffect(() => {
    setExpandedId(null);
  }, [productId]);

  const requirements = useMemo(() => requirementsForProduct(state, productId), [state, productId]);
  const summary = useMemo(() => analysisSummary(state, productId), [state, productId]);

  if (requirements.length === 0) {
    return (
      <Content>
        <EmptyState body={t('ra.empty')} />
      </Content>
    );
  }

  const renderRequirement = (req: Requirement) => {
    const expanded = expandedId === req.id;
    const linked = expanded ? testCasesForRequirement(state, req.id).filter((tc) => tc.productId === productId) : [];
    return (
      <Card key={req.id} selected={expanded} style={{ padding: 0 }}>
        <Pressable
          onPress={() => setExpandedId(expanded ? null : req.id)}
          accessibilityRole="button"
          accessibilityState={{ expanded }}
          style={({ pressed }) => [{ padding: 14, gap: 8, borderRadius: 10 }, pressed && { backgroundColor: c.surface2 }]}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Txt variant="id">{req.id}</Txt>
            <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={18} color={c.ink3} />
          </View>
          <Txt variant="rowTitle">{req.title}</Txt>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Tag label={tm(req.status)} tone={STATUS_TONES[req.status]} />
            <Tag label={t('ra.priority', { p: tm(req.priority) })} tone={PRIORITY_TONES[req.priority]} />
          </View>

          {expanded && (
            <View style={{ gap: 6, marginTop: 6 }}>
              <Divider />
              <Txt variant="label">{t('ra.description')}</Txt>
              <Txt variant="body">{req.description.trim() ? req.description : t('ra.noDescription')}</Txt>

              <Txt variant="label" style={{ marginTop: 6 }}>
                {t('ra.linked', { n: linked.length })}
              </Txt>
              {linked.length === 0 ? (
                <Txt variant="sub">{t('ra.noLinked')}</Txt>
              ) : (
                linked.map((tc) => (
                  <View key={tc.id} style={{ gap: 2 }}>
                    <Txt variant="id">{tc.id}</Txt>
                    <Txt variant="sub">{tc.title}</Txt>
                  </View>
                ))
              )}
            </View>
          )}
        </Pressable>
      </Card>
    );
  };

  return (
    <Content nestedScrollEnabled gap={20}>
      {/* Analysis_Summary (Req 6.2, 6.3, 6.4) */}
      <View>
        <SectionLabel text={t('ra.summaryTitle')} right={<Txt variant="meta">{t('ra.total', { n: requirements.length })}</Txt>} />
        <Card>
          <Txt variant="label">{t('ra.byStatus')}</Txt>
          <Stats
            flush={false}
            items={STATUS_ORDER.map((s) => ({ label: tm(s), value: summary.byStatus[s], tone: STATUS_TONES[s] }))}
          />
          <Txt variant="label" style={{ marginTop: 4 }}>
            {t('ra.byPriority')}
          </Txt>
          <Stats
            flush={false}
            items={PRIORITY_ORDER.map((p) => ({ label: tm(p), value: summary.byPriority[p], tone: PRIORITY_TONES[p] }))}
          />
          <Txt variant="label" style={{ marginTop: 4 }}>
            {t('ra.uncovered', { n: summary.withoutTestCases.length })}
          </Txt>
          {summary.withoutTestCases.length === 0 ? (
            <Txt variant="sub" color={c.ok}>
              {t('ra.allCovered')}
            </Txt>
          ) : (
            <ListGroup>
              {summary.withoutTestCases.map((r) => (
                <Row
                  key={r.id}
                  title={r.title}
                  meta={r.id}
                  chevron
                  onPress={() => setExpandedId(r.id)}
                />
              ))}
            </ListGroup>
          )}
        </Card>
      </View>

      {/* Requirement list (Req 6.1, 6.7) */}
      <View style={{ gap: 12 }}>
        <View>
          <SectionLabel text={t('ra.listTitle')} count={requirements.length} />
          <Txt variant="small">{t('ra.listHint')}</Txt>
        </View>
        {requirements.map(renderRequirement)}
      </View>
    </Content>
  );
}
