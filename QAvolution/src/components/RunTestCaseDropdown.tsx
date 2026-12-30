// src/components/RunTestCaseDropdown.tsx
// Phase 8 task 6.3: satu test case di layar run (Requirement 11 dan 12).
// Dropdown tertutup bawaan. Isi terbuka: Function, Scenario, Data test, Test step,
// Expected result, Status TC, dan evidence per device.
// Komponen tidak memanggil store dan tidak membuka picker. Semua perubahan lewat callback.
import React, { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { evidenceExists } from '../services/evidenceFiles';
import type { EvidenceItem, RunResult, ScenarioTestCase } from '../types/scenario';
import { useI18n } from '../i18n/I18nProvider';
import { makeStyles, useTheme } from '../theme/ThemeProvider';
import { radius } from '../theme/palette';
import { EVIDENCE_DEVICES, evidenceRowsOf } from '../utils/evidenceDevices';
import type { TcSyncMarker } from '../utils/sharedSyncView';
import DeviceChips from './DeviceChips';
import EvidenceThumb from './EvidenceThumb';
import JiraTestRow from './JiraTestRow';
import ResultChip from './ResultChip';
import TcSyncTags from './TcSyncTags';
import { Button, Notice, Txt } from './ui';
import { EMPTY_FIELD, detailFields, formatTcLabel } from './tcDropdownModel';

/** Sumber media untuk "Tambah evidence". */
export type EvidenceSource = 'camera' | 'gallery';

type Props = {
  /** Posisi nol-based di daftar run. Label menampilkan index + 1. */
  index: number;
  testCase: ScenarioTestCase;
  /** Status TC; null berarti "Not run". */
  result: RunResult | null;
  /** Evidence milik test case ini saja. */
  evidence: EvidenceItem[];
  expanded: boolean;
  onToggle: () => void;
  /** Menerima Pass, Fail, Blocked, atau null (menghapus pilihan). */
  onSetResult: (value: RunResult | null) => void;
  /** Dipanggil hanya setelah device dipilih. Induk membuka kamera atau galeri. */
  onAddEvidence: (source: EvidenceSource, device: string) => void;
  onRemoveEvidence: (evidenceId: string) => void;
  /** Opsional. Bila ada, thumbnail bisa diketuk untuk dibuka. */
  onOpenEvidence?: (item: EvidenceItem) => void;
  /** Pesan dari picker, misalnya izin ditolak. Ditampilkan di bawah panel tambah evidence. */
  pickerMessage?: string | null;
  /** Nonaktifkan aksi tambah evidence saat picker sedang berjalan. */
  pickerBusy?: boolean;
  /** Opsional. Bila ada, tombol "Kirim" ditampilkan di bawah evidence untuk mengirim TC ini ke halaman SC. */
  onSend?: () => void;
  /** Tombol kirim menunggu hasil (loading). */
  sendBusy?: boolean;
  /** Nonaktifkan tombol kirim, misalnya saat pengiriman TC lain atau upload berjalan. */
  sendDisabled?: boolean;
  /** Hasil kirim TC ini (sukses, TC tidak ditemukan, atau kegagalan lampiran). */
  sendMessage?: string | null;
  /** True bila kirim TC ini sukses. Pesan sukses memakai warna hijau (tone ok), selain itu merah. */
  sendOk?: boolean;
  /**
   * Id evidence yang terkunci: tidak menampilkan tombol Remove. Berisi evidence terkirim yang tidak boleh dihapus
   * dari halaman SC (project tanpa halaman SC atau sudah Completed). Evidence terkirim yang boleh dihapus tidak
   * termasuk di sini (lihat lockedSentEvidenceIds).
   */
  sentEvidenceIds?: ReadonlySet<string>;
  /** Nonaktifkan semua tombol Remove selama penghapusan evidence dari Confluence berjalan (cegah ganda). */
  removeDisabled?: boolean;
  /** True bila TC ini sedang menghapus evidence terkirim dari Confluence (teks loading tampil). */
  removing?: boolean;
  /** Opsional. Key issue Test. Baris Jira Test (baris pertama detail) tidak tampil bila kosong. */
  jiraTestKey?: string | null;
  /** Opsional. Penanda sinkronisasi project bersama ("Bentrok", "Tidak ada di halaman", "Berbeda dari halaman"). */
  syncMarkers?: readonly TcSyncMarker[];
  /**
   * Phase 13 Part 2 (Requirement 86.2, 86.4): Mode_Baca (project Completed). Pilihan status, tambah dan hapus
   * evidence, serta Kirim disembunyikan; evidence tetap bisa dibuka.
   */
  readOnly?: boolean;
};

const RESULT_OPTIONS: readonly RunResult[] = ['Pass', 'Fail', 'Blocked'];
const EMPTY_IDS: ReadonlySet<string> = new Set<string>();

const useStyles = makeStyles((c) => ({
  wrap: {
    backgroundColor: c.surface,
    borderColor: c.line,
    borderWidth: 1,
    borderRadius: radius.lg,
    marginBottom: 8,
    overflow: 'hidden',
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12 },
  // Phase 13 Part 2 (Requirement 87.5): titik status 8x8 di kiri label TC.
  dot: { width: 8, height: 8, borderRadius: 4 },
  detail: { borderTopColor: c.line, borderTopWidth: 1, paddingHorizontal: 12, paddingVertical: 10 },
  fieldRow: { marginBottom: 10, gap: 4 },
  chipRow: { flexDirection: 'row', gap: 8 },
  buttonRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  panel: { borderColor: c.lineStrong, borderWidth: 1, borderRadius: radius.md, padding: 10, gap: 8, marginTop: 8 },
  deviceRow: { gap: 4, marginTop: 6 },
  // Capture satu device berderet dari kiri ke kanan; capture baru berada di ujung kanan.
  thumbRow: { flexDirection: 'row', alignItems: 'flex-start' },
}));

const FIELD_KEYS: Record<string, string> = {
  Function: 'cmp.tc.function',
  Scenario: 'cmp.tc.scenario',
  'Data test': 'cmp.tc.data',
  'Test step': 'cmp.tc.steps',
  'Expected result': 'cmp.tc.expected',
};

export default function RunTestCaseDropdown({
  index,
  testCase,
  result,
  evidence,
  expanded,
  onToggle,
  onSetResult,
  onAddEvidence,
  onRemoveEvidence,
  onOpenEvidence,
  pickerMessage,
  pickerBusy = false,
  onSend,
  sendBusy = false,
  sendDisabled = false,
  sendMessage = null,
  sendOk = false,
  sentEvidenceIds = EMPTY_IDS,
  removeDisabled = false,
  removing = false,
  jiraTestKey,
  syncMarkers,
  readOnly = false,
}: Props) {
  const { t } = useI18n();
  const { c } = useTheme();
  const s = useStyles();
  const [addOpen, setAddOpen] = useState(false);
  const [addDevice, setAddDevice] = useState<string | null>(null);
  const [needDevice, setNeedDevice] = useState(false);

  const rows = detailFields(testCase);
  const dotColor = result === 'Pass' ? c.ok : result === 'Fail' ? c.danger : result === 'Blocked' ? c.warn : c.ink3;

  const handleAdd = (source: EvidenceSource) => {
    if (addDevice === null) {
      setNeedDevice(true);
      return;
    }
    setNeedDevice(false);
    onAddEvidence(source, addDevice);
  };

  return (
    <View style={s.wrap}>
      <Pressable
        onPress={onToggle}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        style={({ pressed }) => [s.header, pressed && { backgroundColor: c.surface2 }]}
      >
        <View style={[s.dot, { backgroundColor: dotColor }]} />
        <View style={{ flex: 1, flexShrink: 1 }}>
          <Txt variant="rowTitle">{formatTcLabel(index + 1, testCase.name)}</Txt>
          <TcSyncTags markers={syncMarkers} />
        </View>
        {/* Status TC terlihat tanpa membuka dropdown (Requirement 39.1). Berubah mengikuti prop result (39.2). */}
        <ResultChip result={result} readOnly />
        <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={20} color={c.ink3} />
      </Pressable>

      {expanded ? (
        <View style={s.detail}>
          <JiraTestRow jiraTestKey={jiraTestKey} />
          {rows.map((row) => {
            const numbered = row.label === 'Test step' && row.lines[0] !== EMPTY_FIELD;
            return (
              <View key={row.label} style={s.fieldRow}>
                <Txt variant="label">{t(FIELD_KEYS[row.label])}</Txt>
                {row.lines.map((line, i) => (
                  <Txt key={`${row.label}-${i}`} variant="body">
                    {numbered ? `${i + 1}. ${line}` : line}
                  </Txt>
                ))}
              </View>
            );
          })}

          {/* Mode_Baca: status hanya dari chip di header (Requirement 86.2). */}
          {readOnly ? null : (
            <View style={s.fieldRow}>
              <Txt variant="label">{t('ws.tc.status')}</Txt>
              <View style={s.chipRow}>
                {RESULT_OPTIONS.map((opt) => (
                  <ResultChip
                    key={opt}
                    result={opt}
                    selected={result === opt}
                    onPress={() => onSetResult(result === opt ? null : opt)}
                    flex
                  />
                ))}
              </View>
              {result === null ? <Txt variant="small">{t('sc.confirm.notRun')}</Txt> : null}
            </View>
          )}

          <View style={s.fieldRow}>
            <Txt variant="label">{t('cmp.tc.evidence')}</Txt>
            {readOnly ? null : (
              <View style={s.buttonRow}>
                <Button
                  label="Tambah evidence"
                  icon="add-circle-outline"
                  variant="secondary"
                  size="sm"
                  onPress={() => setAddOpen((open) => !open)}
                />
              </View>
            )}

            {addOpen && !readOnly ? (
              <View style={s.panel}>
                <Txt variant="label">{t('sc.run.device')}</Txt>
                <DeviceChips
                  selected={addDevice}
                  labels={EVIDENCE_DEVICES}
                  disabled={pickerBusy}
                  onSelect={(device) => {
                    setAddDevice(device);
                    setNeedDevice(false);
                  }}
                />
                <View style={s.buttonRow}>
                  <Button
                    label={t('sc.run.camera')}
                    icon="camera-outline"
                    variant="secondary"
                    size="sm"
                    disabled={pickerBusy}
                    onPress={() => handleAdd('camera')}
                  />
                  <Button
                    label={t('sc.run.gallery')}
                    icon="image-outline"
                    variant="secondary"
                    size="sm"
                    disabled={pickerBusy}
                    onPress={() => handleAdd('gallery')}
                  />
                </View>
                {needDevice ? <Notice text={t('sc.run.needDevice')} /> : null}
                {pickerMessage ? <Notice text={pickerMessage} /> : null}
              </View>
            ) : null}

            {/* Satu baris horizontal per device. Device ditentukan saat menambah, bukan dari pilihan terpisah. */}
            {evidence.length === 0 ? (
              <Txt variant="small">{t('sc.run.noEvidence')}</Txt>
            ) : (
              evidenceRowsOf(evidence).map((row) => (
                <View key={row.device} style={s.deviceRow}>
                  <Txt variant="label">{row.device}</Txt>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                    <View style={s.thumbRow}>
                      {row.items.map((item) => (
                        <EvidenceThumb
                          key={item.id}
                          item={item}
                          exists={evidenceExists}
                          onPress={onOpenEvidence ? () => onOpenEvidence(item) : undefined}
                          onRemove={
                            readOnly || sentEvidenceIds.has(item.id) || removeDisabled
                              ? undefined
                              : () => onRemoveEvidence(item.id)
                          }
                        />
                      ))}
                    </View>
                  </ScrollView>
                </View>
              ))
            )}
            {removing ? <Txt variant="small">{t('sc.evdel.deleting')}</Txt> : null}
          </View>

          {onSend && !readOnly ? (
            <View style={s.fieldRow}>
              <View style={s.buttonRow}>
                <Button
                  label={t('sc.send.tc')}
                  icon="cloud-upload-outline"
                  variant="secondary"
                  size="sm"
                  loading={sendBusy}
                  disabled={sendDisabled || sendBusy}
                  onPress={onSend}
                />
              </View>
              {sendMessage ? <Notice text={sendMessage} tone={sendOk ? 'ok' : 'danger'} /> : null}
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
