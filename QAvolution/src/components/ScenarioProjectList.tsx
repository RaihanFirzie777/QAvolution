// src/components/ScenarioProjectList.tsx
// Phase 7 (Req 13.1, 15.1, 15.2): daftar Scenario_Project dengan tombol Hapus per baris.
// Judul project bisa diketuk untuk membuka detail: daftar test case (dropdown, tertutup bawaan).
//
// The caller passes projects already ordered by projectsNewestFirst (store/deletion.ts).
// This component renders them in the given order.
import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { PRODUCT_APPS } from '../constants/config';
import { useI18n } from '../i18n/I18nProvider';
import type { EvidenceItem, Project, ProjectStatus, RunResult, ScenarioTestCase } from '../types/scenario';
import ProjectTestCaseDropdown from './ProjectTestCaseDropdown';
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
  /** Test case milik project, urut order. */
  testCasesOf: (projectId: string) => ScenarioTestCase[];
  /** Hasil terbaru sebuah test case dari run project; null bila belum dijalankan. */
  statusOf: (scenarioTestCaseId: string) => RunResult | null;
  /** Evidence tersimpan sebuah test case; hanya ditampilkan (Phase 9 Requirement 36). */
  evidenceOf: (scenarioTestCaseId: string) => EvidenceItem[];
};

/** Product name for an id; falls back to the raw id if the product is unknown. */
function productName(productId: string): string {
  return PRODUCT_APPS.find((p) => p.id === productId)?.name ?? productId;
}

export default function ScenarioProjectList({
  projects,
  onDelete,
  isLocked,
  testCasesOf,
  statusOf,
  evidenceOf,
}: Props) {
  const { t } = useI18n();
  // Semua tertutup saat pertama kali; beberapa dropdown boleh terbuka bersamaan.
  const [openProjects, setOpenProjects] = useState<Set<string>>(new Set());
  const [openCases, setOpenCases] = useState<Set<string>>(new Set());

  const toggle = (setter: React.Dispatch<React.SetStateAction<Set<string>>>, id: string) =>
    setter((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  if (projects.length === 0) {
    return <EmptyState body={t('hist.projects.empty')} />;
  }

  return (
    <View>
      {projects.map((project) => {
        const locked = isLocked(project.id);
        const expanded = openProjects.has(project.id);
        const testCases = expanded ? testCasesOf(project.id) : [];
        return (
          <Card key={project.id} style={{ marginBottom: 12 }}>
            <Pressable
              onPress={() => toggle(setOpenProjects, project.id)}
              accessibilityRole="button"
              accessibilityState={{ expanded }}
            >
              <Txt variant="rowTitle" numberOfLines={2}>
                {project.title}
              </Txt>
            </Pressable>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              <Tag label={productName(project.productId)} tone="brand" />
              <Tag label={t(STATUS_KEY[project.status])} />
            </View>
            {locked ? <Txt variant="small">{t('hist.project.locked')}</Txt> : null}
            {expanded ? (
              testCases.length === 0 ? (
                <Txt variant="small">{t('ws.tc.none')}</Txt>
              ) : (
                <View>
                  {testCases.map((tc) => (
                    <ProjectTestCaseDropdown
                      key={tc.id}
                      testCase={tc}
                      status={statusOf(tc.id)}
                      evidence={evidenceOf(tc.id)}
                      expanded={openCases.has(tc.id)}
                      onToggle={() => toggle(setOpenCases, tc.id)}
                    />
                  ))}
                </View>
              )
            ) : null}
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
