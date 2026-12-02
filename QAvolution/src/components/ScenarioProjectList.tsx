// src/components/ScenarioProjectList.tsx
// Phase 7 (Req 13.1, 15.1, 15.2): daftar Scenario_Project dengan tombol Hapus per baris.
//
// The caller passes projects already ordered by projectsNewestFirst (store/deletion.ts).
// This component renders them in the given order.

import React from 'react';
import { View } from 'react-native';

import { PRODUCT_APPS } from '../constants/config';
import { useI18n } from '../i18n/I18nProvider';
import type { Project, ProjectStatus } from '../types/scenario';
import { Button, Card, EmptyState, Tag, Txt } from './ui';

export const SCENARIO_LOCKED_MESSAGE = 'Scenario sedang berjalan. Hapus tidak dapat dilakukan.';

const STATUS_KEY: Record<ProjectStatus, string> = {
  Draft: 'hist.project.status.Draft',
  Approved: 'hist.project.status.Approved',
  Completed: 'hist.project.status.Completed',
};

type Props = {
  projects: Project[];
  /** Dipanggil saat tombol Hapus pada baris project diketuk. */
  onDelete: (projectId: string) => void;
  /** True bila project sedang dipakai ScenarioFlow (Req 15.1). */
  isLocked: (projectId: string) => boolean;
};

/** Product name for an id; falls back to the raw id if the product is unknown. */
function productName(productId: string): string {
  return PRODUCT_APPS.find((p) => p.id === productId)?.name ?? productId;
}

export default function ScenarioProjectList({ projects, onDelete, isLocked }: Props) {
  const { t } = useI18n();

  if (projects.length === 0) {
    return <EmptyState body={t('hist.projects.empty')} />;
  }

  return (
    <View>
      {projects.map((project) => {
        const locked = isLocked(project.id);
        return (
          <Card key={project.id} style={{ marginBottom: 12 }}>
            <Txt variant="rowTitle" numberOfLines={2}>
              {project.title}
            </Txt>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              <Tag label={productName(project.productId)} tone="brand" />
              <Tag label={t(STATUS_KEY[project.status])} />
            </View>

            {locked ? <Txt variant="small">{t('hist.project.locked')}</Txt> : null}

            <View style={{ flexDirection: 'row', justifyContent: 'flex-end' }}>
              <Button
                variant="danger"
                size="sm"
                label={t('hist.project.delete')}
                accessibilityLabel={t('hist.project.delete.a11y', { title: project.title })}
                disabled={locked}
                onPress={() => onDelete(project.id)}
              />
            </View>
          </Card>
        );
      })}
    </View>
  );
}
