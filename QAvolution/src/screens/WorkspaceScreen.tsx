// src/screens/WorkspaceScreen.tsx
// Phase 9 task 2.3: ringkas. Hanya ringkasan (Total Project + produk aktif) dan daftar
// project produk aktif (nama dan jumlah TC). Hasil run, evidence, dan hapus pindah ke
// detail project (task 3.1, 3.2). Ketukan baris memanggil onOpenProject.
// The screen draws its own AppBar; MainTabNavigator owns only the tab bar.

import React, { useMemo } from 'react';

import { PRODUCT_APPS, type ProductApp } from '../constants/config';
import { AppBar, Button, Card, Content, EmptyState, ListGroup, Row, Screen, SectionLabel, Stats, Tag } from '../components/ui';
import { useI18n } from '../i18n/I18nProvider';
import { useStore } from '../store/StoreProvider';
import { workspaceSummary } from '../store/workspaceSummary';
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

/** Product of the active product id, or undefined when none is set or the id is unknown. */
function findActiveProduct(activeProductId: string | null): ProductApp | undefined {
  return PRODUCT_APPS.find((p) => p.id === activeProductId);
}

export default function WorkspaceScreen({ onOpenDashboard, onOpenProject, onBack }: WorkspaceScreenProps) {
  const { state } = useStore();
  const { t } = useI18n();

  const activeProduct = findActiveProduct(state.activeProductId);
  const summary = useMemo(
    () => workspaceSummary(state, activeProduct ? activeProduct.id : null),
    [state, activeProduct],
  );

  return (
    <Screen>
      <AppBar title={t('ws.title')} onBack={onBack} backLabel={t('common.back')} />
      <Content>
        <Card>
          <Stats
            items={[
              { label: t('ws.totalProject'), value: summary.total },
              { label: t('ws.activeProduct'), value: activeProduct ? activeProduct.name : '-' },
            ]}
          />
        </Card>

        {!activeProduct ? (
          <EmptyState
            body={t('ws.pickFirst')}
            action={<Button label={t('ws.openDashboard')} onPress={onOpenDashboard} />}
          />
        ) : (
          <>
            <SectionLabel text={t('ws.projects')} count={summary.total} />
            {summary.rows.length === 0 ? (
              <EmptyState title={t('ws.noProject')} body={t('ws.noProjectBody')} />
            ) : (
              <ListGroup>
                {summary.rows.map((row) => (
                  <Row
                    key={row.id}
                    title={row.title}
                    trailing={<Tag label={t('ws.tcCount', { n: row.tcCount })} />}
                    chevron
                    onPress={() => onOpenProject?.(row.id)}
                  />
                ))}
              </ListGroup>
            )}
          </>
        )}
      </Content>
    </Screen>
  );
}
