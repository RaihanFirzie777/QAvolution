// src/screens/WorkspaceScreen.tsx
// Phase 9 task 2.3: ringkas. Hanya ringkasan (Total Project + produk aktif) dan daftar
// project produk aktif (nama dan jumlah TC). Hasil run, evidence, dan hapus pindah ke
// detail project (task 3.1, 3.2). Ketukan baris memanggil onOpenProject.
// The screen draws its own AppBar; MainTabNavigator owns only the tab bar.

import React, { useMemo } from 'react';
import { View } from 'react-native';

import CoachTarget from '../components/coach/CoachTarget';
import { useCoachScroller } from '../components/coach/useCoachScroller';
import { PRODUCT_APPS, type ProductApp } from '../constants/config';
import { AppBar, Button, Card, Content, EmptyState, ListGroup, Row, Screen, SectionLabel, Stats, Tag, Txt, type Tone } from '../components/ui';
import { useI18n } from '../i18n/I18nProvider';
import { projectProgress } from '../store/projectProgress';
import { useStore } from '../store/StoreProvider';
import { workspaceGroups, workspaceSummary, type WorkspaceGroupKey } from '../store/workspaceSummary';
import type { Session } from '../types/session';

export type WorkspaceScreenProps = {
  /** BRIAM login session from MainTabNavigator. Not used here. */
  session: Session | null;
  /** Not used here: delete moved to the project detail screen. */
  isLocked: (projectId: string) => boolean;
  /** Opens the Dashboard tab (call to action when no product is selected). */
  onOpenDashboard: () => void;
  /** Called when a project row is tapped. Wired by MainTabNavigator in task 3.3. */
  onOpenProject?: (projectId: string) => void;
  /** Back button of the tab AppBar (to Dashboard). Omitted: no button. */
  onBack?: () => void;
};

const GROUP_TONE: Record<WorkspaceGroupKey, Tone> = { done: 'ok', inProgress: 'brand', draft: 'neutral' };

/** Product of the active product id, or undefined when none is set or the id is unknown. */
function findActiveProduct(activeProductId: string | null): ProductApp | undefined {
  return PRODUCT_APPS.find((p) => p.id === activeProductId);
}

export default function WorkspaceScreen({ onOpenDashboard, onOpenProject, onBack }: WorkspaceScreenProps) {
  const { state } = useStore();
  const { t } = useI18n();
  const coachScroll = useCoachScroller('workspace');

  const activeProduct = findActiveProduct(state.activeProductId);
  const summary = useMemo(
    () => workspaceSummary(state, activeProduct ? activeProduct.id : null),
    [state, activeProduct],
  );
  const groups = useMemo(
    () => workspaceGroups(state, activeProduct ? activeProduct.id : null),
    [state, activeProduct],
  );

  return (
    <Screen>
      <AppBar title={t('ws.title')} onBack={onBack} backLabel={t('common.back')} />
      <Content {...coachScroll}>
        <CoachTarget id="ws.summary">
        <Card>
          <Stats
            items={[
              { label: t('ws.totalProject'), value: summary.total },
              { label: t('ws.activeProduct'), value: activeProduct ? activeProduct.name : '-' },
            ]}
          />
        </Card>
        </CoachTarget>

        <CoachTarget id="ws.projects" style={{ gap: 12 }}>
        {!activeProduct ? (
          <EmptyState
            body={t('ws.pickFirst')}
            action={<Button label={t('ws.openDashboard')} onPress={onOpenDashboard} />}
          />
        ) : (
          <>
            {summary.total === 0 ? (
              <EmptyState title={t('ws.noProject')} body={t('ws.noProjectBody')} />
            ) : (
              groups.map((group) => (
                <View key={group.key} style={{ marginBottom: 12 }}>
                  <SectionLabel text={t(`ws.group.${group.key}`)} count={group.count} />
                  {group.rows.length === 0 ? (
                    <Txt variant="sub">{t('ws.group.empty')}</Txt>
                  ) : (
                    <ListGroup>
                      {group.rows.map((row) => (
                        <Row
                          key={row.id}
                          title={row.title}
                          subtitle={(() => {
                            const p = projectProgress(state, row.id);
                            return t('ws.progress', { pass: p.pass, fail: p.fail, blocked: p.blocked, total: p.total });
                          })()}
                          trailing={
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                              <Tag label={t('ws.tcCount', { n: row.tcCount })} />
                              <Tag label={t(`ws.status.${group.key}`)} tone={GROUP_TONE[group.key]} />
                            </View>
                          }
                          chevron
                          onPress={() => onOpenProject?.(row.id)}
                        />
                      ))}
                    </ListGroup>
                  )}
                </View>
              ))
            )}
          </>
        )}
        </CoachTarget>
      </Content>
    </Screen>
  );
}
