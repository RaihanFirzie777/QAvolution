// src/screens/WorkspaceScreen.tsx
// Workspace tab of the Main Menu (Req 5): "Workspace Aktif: <product>",
// the three-module list and a drill-down into one module with a back action.
// Each view renders its own AppBar; MainTabNavigator owns only the tab bar.

import React, { useState } from 'react';
import { View } from 'react-native';

import { AppBar, Button, Content, EmptyState, ListGroup, Row, Screen, SectionLabel, Step } from '../components/ui';
import { PRODUCT_APPS, type ProductApp } from '../constants/config';
import { useStore } from '../store/StoreProvider';
import { useI18n } from '../i18n/I18nProvider';
import RequirementAnalyzer from './workspace/RequirementAnalyzer';
import TestCaseStudio from './workspace/TestCaseStudio';
import EvidenceReporting from './workspace/EvidenceReporting';

export type WorkspaceModule = 'requirements' | 'testCases' | 'evidence';

export type WorkspaceScreenProps = {
  /** Switches the Main Menu to the Dashboard tab (Req 5.5). */
  onOpenDashboard: () => void;
};

const MODULES: {
  id: WorkspaceModule;
  n: number;
  titleKey: string;
  descKey: string;
}[] = [
  { id: 'requirements', n: 1, titleKey: 'ws.mod.requirements', descKey: 'ws.mod.requirements.desc' },
  { id: 'testCases', n: 2, titleKey: 'ws.mod.testCases', descKey: 'ws.mod.testCases.desc' },
  { id: 'evidence', n: 3, titleKey: 'ws.mod.evidence', descKey: 'ws.mod.evidence.desc' },
];

export default function WorkspaceScreen({ onOpenDashboard }: WorkspaceScreenProps) {
  const { state } = useStore();
  const { t } = useI18n();
  // The open module is remembered together with the product it was opened for,
  // so a change of Active_Product falls back to the module list (Req 5.6).
  const [selection, setSelection] = useState<{ productId: string; module: WorkspaceModule } | null>(
    null,
  );

  const activeProduct: ProductApp | undefined = PRODUCT_APPS.find(
    (p) => p.id === state.activeProductId,
  );

  if (!activeProduct) {
    return (
      <Screen>
        <AppBar title={t('ws.title')} />
        <Content>
          <EmptyState
            body={t('ws.pickFirst')}
            action={<Button label={t('ws.openDashboard')} icon="grid-outline" onPress={onOpenDashboard} />}
          />
        </Content>
      </Screen>
    );
  }

  const openModule =
    selection && selection.productId === activeProduct.id
      ? MODULES.find((m) => m.id === selection.module)
      : undefined;

  const activeLabel = t('ws.active', { name: activeProduct.name });

  if (openModule) {
    return (
      <Screen>
        <AppBar
          title={t(openModule.titleKey)}
          subtitle={activeLabel}
          onBack={() => setSelection(null)}
          backLabel={t('ws.backToModules')}
        />
        <View style={{ flex: 1 }} key={`${activeProduct.id}-${openModule.id}`}>
          {openModule.id === 'requirements' && <RequirementAnalyzer productId={activeProduct.id} />}
          {openModule.id === 'testCases' && <TestCaseStudio productId={activeProduct.id} />}
          {openModule.id === 'evidence' && <EvidenceReporting productId={activeProduct.id} />}
        </View>
      </Screen>
    );
  }

  return (
    <Screen>
      <AppBar title={t('ws.title')} subtitle={activeLabel} />
      <Content>
        <SectionLabel text={t('ws.hint')} />
        <ListGroup>
          {MODULES.map((m) => (
            <Row
              key={m.id}
              leading={<Step n={m.n} />}
              title={t(m.titleKey)}
              subtitle={t(m.descKey)}
              chevron
              onPress={() => setSelection({ productId: activeProduct.id, module: m.id })}
            />
          ))}
        </ListGroup>
      </Content>
    </Screen>
  );
}
