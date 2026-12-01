// src/components/ScenarioProjectList.tsx
// Phase 7 (Req 13.1, 15.1, 15.2): daftar Scenario_Project dengan tombol Hapus per baris.
//
// The caller passes projects already ordered by projectsNewestFirst (store/deletion.ts).
// This component renders them in the given order.

import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { PRODUCT_APPS } from '../constants/config';
import { colors } from '../constants/theme';
import type { Project, ProjectStatus } from '../types/scenario';

export const SCENARIO_LOCKED_MESSAGE = 'Scenario sedang berjalan. Hapus tidak dapat dilakukan.';

const STATUS_LABEL: Record<ProjectStatus, string> = {
  Draft: 'Draft',
  Approved: 'Disetujui',
  Completed: 'Selesai',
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
  if (projects.length === 0) {
    return (
      <View style={styles.card}>
        <Text style={styles.emptyText}>Belum ada scenario project</Text>
      </View>
    );
  }

  return (
    <View>
      {projects.map((project) => {
        const locked = isLocked(project.id);
        return (
          <View key={project.id} style={styles.card}>
            <Text style={styles.title} numberOfLines={2}>
              {project.title}
            </Text>
            <View style={styles.badgeRow}>
              <View style={styles.productBadge}>
                <Text style={styles.productBadgeText}>{productName(project.productId)}</Text>
              </View>
              <View style={styles.statusBadge}>
                <Text style={styles.statusBadgeText}>{STATUS_LABEL[project.status]}</Text>
              </View>
            </View>

            {locked ? <Text style={styles.lockedText}>{SCENARIO_LOCKED_MESSAGE}</Text> : null}

            <View style={styles.actionRow}>
              <Pressable
                onPress={() => onDelete(project.id)}
                disabled={locked}
                accessibilityRole="button"
                accessibilityLabel={`Hapus ${project.title}`}
                accessibilityState={{ disabled: locked }}
                style={({ pressed }) => [
                  styles.deleteButton,
                  locked && styles.deleteButtonDisabled,
                  pressed && !locked && styles.pressed,
                ]}
              >
                <Text style={[styles.deleteText, locked && styles.deleteTextDisabled]}>Hapus</Text>
              </Pressable>
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderColor: colors.cardBorder,
    borderWidth: 1,
    borderRadius: 18,
    padding: 14,
    marginBottom: 12,
  },
  emptyText: { color: colors.muted, fontSize: 13, textAlign: 'center' },
  title: { color: colors.text, fontSize: 15, fontWeight: '700' },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  productBadge: {
    backgroundColor: 'rgba(56,189,248,0.18)',
    borderColor: colors.accent,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  productBadgeText: { color: colors.accent, fontSize: 12, fontWeight: '700' },
  statusBadge: {
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderColor: colors.cardBorder,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  statusBadgeText: { color: colors.text, fontSize: 12, fontWeight: '600' },
  lockedText: { color: colors.muted, fontSize: 12, marginTop: 10, lineHeight: 17 },
  actionRow: { flexDirection: 'row', justifyContent: 'flex-end', marginTop: 12 },
  deleteButton: {
    minHeight: 40,
    paddingHorizontal: 16,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: colors.danger,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteButtonDisabled: { borderColor: colors.cardBorder, opacity: 0.5 },
  deleteText: { color: colors.danger, fontSize: 14, fontWeight: '700' },
  deleteTextDisabled: { color: colors.muted },
  pressed: { opacity: 0.7 },
});
