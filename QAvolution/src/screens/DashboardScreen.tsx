// src/screens/DashboardScreen.tsx
// Dashboard tab of the Main Menu: Product_Picker, Quick_History and Sprint_Summary
// (Req 2, 3, 4). MainTabNavigator owns only the tab bar; this screen renders its own AppBar.

import React, { useRef, useState } from 'react';
import { View } from 'react-native';

import AppCard from '../components/AppCard';
import { BrandIcon } from '../components/brand/Brand';
import {
  AppBar,
  Button,
  Card,
  Content,
  EmptyState,
  ListGroup,
  Notice,
  Row,
  Screen,
  SectionLabel,
  Stats,
  Tag,
  Txt,
} from '../components/ui';
import { PRODUCT_APPS, SPRINT_WORKING_DAYS, type ProductApp } from '../constants/config';
import { openProductApp } from '../services/openApp';
import { setActiveProduct } from '../store/mutations';
import { quickHistory, sprintSummary } from '../store/selectors';
import { projectsForResume } from '../store/scenario';
import { computeSprintWindow, formatSprintDate } from '../utils/sprint';
import { useStore } from '../store/StoreProvider';
import { useI18n } from '../i18n/I18nProvider';
import type { Activity } from '../types/workspace';
import type { Session } from '../utils/tokenStorage';
import type { ScenarioStep } from './scenario/ScenarioFlow';

type Props = {
  /** Opens the new-project form for the given product (the active product). */
  onStartScenario?: (productId: string) => void;
  /** Opens a Draft project at `editor` or an Approved project at `run`. */
  onResumeScenario?: (projectId: string, step: ScenarioStep) => void;
  /** Phase 8: opens the import screen (Tombol_Generate). Only called when a Draft project exists. */
  onStartImport?: () => void;
  /** Logged-in session; its personal number is shown in the app bar. */
  session?: Session;
};

/** Localized date-time, e.g. "5 Jan 2025 14.30". Falls back to the raw value. */
function formatTimestamp(iso: string, locale: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(locale, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function DashboardScreen({
  onStartScenario,
  onResumeScenario,
  onStartImport,
  session,
}: Props = {}) {
  const { state, dispatch } = useStore();
  const { t, tm } = useI18n();
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [message, setMessage] = useState<{ productId: string; text: string } | null>(null);
  // True after "Buat Scenario Baru" was pressed with no active product. The next
  // product picked in the picker then opens the new-project form.
  const [pendingStart, setPendingStart] = useState(false);
  const busy = useRef(false);

  const activeProduct: ProductApp | undefined = PRODUCT_APPS.find(
    (p) => p.id === state.activeProductId,
  );
  const resumable = activeProduct ? projectsForResume(state, activeProduct.id) : [];

  const handleSelect = (id: string) => {
    dispatch((s) => setActiveProduct(s, id));
    if (pendingStart) {
      setPendingStart(false);
      onStartScenario?.(id);
    }
  };

  const handleStartScenario = () => {
    if (activeProduct) {
      onStartScenario?.(activeProduct.id);
      return;
    }
    setPendingStart(true);
  };

  // Generate membuka form project dan impor. Project Draft dibuat di layar itu (Revisi R1).
  const handleGenerate = () => {
    onStartImport?.();
  };

  const handleOpen = async (app: ProductApp) => {
    if (busy.current) return;
    busy.current = true;
    setOpeningId(app.id);
    setMessage(null);
    try {
      const res = await openProductApp(app);
      if (!res.ok) setMessage({ productId: app.id, text: res.message });
    } finally {
      busy.current = false;
      setOpeningId(null);
    }
  };

  return (
    <Screen>
      <AppBar
        title={t('dash.title')}
        left={<BrandIcon size={28} />}
        right={session ? <Tag label={t('dash.pn', { pn: session.personalNumber })} mono /> : undefined}
      />
      <Content gap={20}>
        {/* Product_Picker */}
        <View>
          <SectionLabel text={t('dash.pickTitle')} />
          <Txt variant="sub" style={{ marginBottom: 10 }}>
            {t('dash.pickHint')}
          </Txt>
          <ListGroup>
            {PRODUCT_APPS.map((app) => {
              const selected = app.id === activeProduct?.id;
              return (
                <View key={app.id}>
                  <AppCard
                    name={app.name}
                    subtitle={selected ? t('dash.activeProduct') : t('dash.tapToSelect')}
                    selected={selected}
                    loading={openingId === app.id}
                    onPress={() => handleSelect(app.id)}
                    trailing={
                      <Button
                        label={t('dash.open')}
                        accessibilityLabel={t('dash.openA11y', { name: app.name })}
                        variant="secondary"
                        size="sm"
                        icon="open-outline"
                        disabled={openingId !== null}
                        onPress={() => handleOpen(app)}
                      />
                    }
                  />
                  {message?.productId === app.id && (
                    <View style={{ paddingHorizontal: 14, paddingBottom: 12 }}>
                      <Notice text={tm(message.text)} tone="danger" icon="alert-circle-outline" />
                    </View>
                  )}
                </View>
              );
            })}
          </ListGroup>
        </View>

        {/* Scenario_Testing */}
        <View style={{ gap: 10 }}>
          <SectionLabel text={t('dash.scenarioTitle')} />
          <Button label={t('dash.newScenario')} icon="add" onPress={handleStartScenario} />
          {pendingStart && <Notice text={t('dash.noProduct')} tone="danger" icon="alert-circle-outline" />}
          <Button
            label={t('dash.generate')}
            icon="document-text-outline"
            variant="secondary"
            onPress={handleGenerate}
          />
        </View>

        {resumable.length > 0 && (
          <View>
            <SectionLabel text={t('dash.myScenarios')} count={resumable.length} />
            <ListGroup>
              {resumable.map((project) => (
                <Row
                  key={project.id}
                  title={project.title}
                  subtitle={project.status === 'Approved' ? t('dash.resumeApproved') : t('dash.resumeDraft')}
                  chevron
                  onPress={() =>
                    onResumeScenario?.(project.id, project.status === 'Approved' ? 'run' : 'editor')
                  }
                />
              ))}
            </ListGroup>
          </View>
        )}

        {activeProduct ? (
          <ActiveProductSections productId={activeProduct.id} productName={activeProduct.name} />
        ) : (
          <EmptyState title={t('dash.noActiveTitle')} body={t('dash.noActiveBody')} />
        )}
      </Content>
    </Screen>
  );
}

type SectionsProps = { productId: string; productName: string };

function ActiveProductSections({ productId, productName }: SectionsProps) {
  const { state } = useStore();
  const { t, tm, locale } = useI18n();

  // Recomputed on every render so the window and counts always reflect today (Req 4.5).
  const sprintWindow = computeSprintWindow(new Date());
  const counts = sprintSummary(state, productId, sprintWindow);
  const history: Activity[] = quickHistory(state, productId);

  return (
    <>
      {/* Sprint_Summary */}
      <View>
        <SectionLabel text={t('dash.sprintTitle')} />
        <Card>
          <Txt variant="title">{productName}</Txt>
          <View style={{ gap: 2 }}>
            <Txt variant="rowTitle">
              {formatSprintDate(sprintWindow.startDate)} – {formatSprintDate(sprintWindow.endDate)}
            </Txt>
            <Txt variant="small">{t('dash.sprintDays', { n: SPRINT_WORKING_DAYS })}</Txt>
          </View>
          <Stats
            items={[
              { label: t('dash.statRequirement'), value: counts.requirements },
              { label: t('dash.statTestCase'), value: counts.testCases },
              { label: t('result.Pass'), value: counts.passEvidence, tone: 'ok' },
              { label: t('result.Fail'), value: counts.failEvidence, tone: 'danger' },
            ]}
          />
        </Card>
      </View>

      {/* Quick_History */}
      <View>
        <SectionLabel text={t('dash.historyTitle')} />
        {history.length === 0 ? (
          <EmptyState body={t('dash.historyEmpty')} />
        ) : (
          <ListGroup>
            {history.map((a) => (
              <View key={a.id} style={{ padding: 14, gap: 6 }}>
                <Tag label={tm(a.type)} tone="brand" />
                <Txt variant="sub">{tm(a.description)}</Txt>
                <Txt variant="meta">{formatTimestamp(a.createdAt, locale)}</Txt>
              </View>
            ))}
          </ListGroup>
        )}
      </View>
    </>
  );
}
