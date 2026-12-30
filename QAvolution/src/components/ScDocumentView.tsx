// src/components/ScDocumentView.tsx
// Phase 12 task 40.2 (Requirement 32.4 sampai 32.7, 32.10): isi ScDocument untuk Layar_Preview.
// Urutan: Sampul dengan ringkasan, lalu satu kartu Tabel_TC per test case (tujuh kolom SC_Page), lalu baris
// Capture_Device per test case. Baris device tertutup secara bawaan dan dibuka atau ditutup dengan ketukan.
// Gambar tampil sebagai thumbnail yang membuka EvidenceViewer lewat onOpenImage; video tampil sebagai nama berkas.
// Semua warna dari useTheme. Tanpa dialog sistem.

import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

import { useI18n } from '../i18n/I18nProvider';
import { radius } from '../theme/palette';
import { useTheme } from '../theme/ThemeProvider';
import type { ProjectStatus } from '../types/scenario';
import { formatPageDate } from '../utils/confluenceBody';
import { formatTcNumber } from '../utils/scenarioTcTitle';
import type { ScCapture, ScCaptureItem, ScDocTc, ScDocument } from '../utils/scDocument';
import { Card, Stats, Tag, Txt, resultTone } from './ui';

export type ScOpenImageItem = ScCaptureItem & { device: string };

/** Mengunduh gambar evidence; uri berkas lokal atau null bila gagal. Hanya untuk Versi_Confluence. */
export type ScLoadImage = (item: ScCaptureItem) => Promise<string | null>;

export type ScDocumentViewProps = {
  doc: ScDocument;
  /** Dipanggil saat thumbnail gambar diketuk; pemanggil membuka EvidenceViewer. `localUri` berisi uri yang tampil. */
  onOpenImage: (item: ScOpenImageItem) => void;
  /**
   * Versi_Confluence (Requirement 33.5, 33.9): dipanggil per gambar saat baris Capture_Device dibuka. Selama
   * mengunduh tampil indikator muat; berhasil menjadi thumbnail; null menjadi nama berkas dengan label gagal.
   */
  loadImage?: ScLoadImage;
};

const STATUS_KEY: Record<ProjectStatus, string> = {
  Draft: 'hist.project.status.Draft',
  Approved: 'hist.project.status.Approved',
  Completed: 'hist.project.status.Completed',
};

const EMPTY = '-';

function textOr(value: string | null | undefined): string {
  const s = (value ?? '').trim();
  return s === '' ? EMPTY : s;
}

/** Kunci buka-tutup baris Capture_Device: nomor TC dan nama device. */
function captureKey(tcNo: number, device: string): string {
  return `${tcNo}\u0000${device}`;
}

export default function ScDocumentView({ doc, onOpenImage, loadImage }: ScDocumentViewProps) {
  const [openRows, setOpenRows] = useState<ReadonlySet<string>>(() => new Set());

  const toggle = (key: string) => {
    setOpenRows((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  return (
    <View style={s.wrap}>
      <CoverCard doc={doc} />
      {doc.tcs.map((tc) => (
        <TcCard
          key={tc.no}
          tc={tc}
          isOpen={(device) => openRows.has(captureKey(tc.no, device))}
          onToggle={(device) => toggle(captureKey(tc.no, device))}
          onOpenImage={onOpenImage}
          loadImage={loadImage}
        />
      ))}
    </View>
  );
}

/* ================= Sampul ================= */

function CoverCard({ doc }: { doc: ScDocument }) {
  const { t } = useI18n();
  const { meta, summary } = doc;
  return (
    <Card>
      <Txt variant="label" accessibilityRole="header">
        {t('scp.cover.title')}
      </Txt>
      <Txt variant="h2">{textOr(meta.title)}</Txt>
      <View style={s.fields}>
        <Field label={t('scp.cover.project')} value={textOr(meta.title)} />
        <Field label={t('scp.cover.product')} value={textOr(meta.productName)} />
        <Field label={t('scp.cover.status')} value={meta.status ? t(STATUS_KEY[meta.status]) : EMPTY} />
        <Field label={t('scp.cover.tester')} value={textOr(meta.testerPn)} mono />
        <Field label={t('scp.cover.exportedAt')} value={textOr(formatPageDate(meta.exportedAt))} />
      </View>
      <Txt variant="label" accessibilityRole="header">
        {t('scp.summary.title')}
      </Txt>
      <Stats
        items={[
          { label: t('scp.summary.pass'), value: summary.pass, tone: 'ok', wrap: true },
          { label: t('scp.summary.fail'), value: summary.fail, tone: 'danger', wrap: true },
          { label: t('scp.summary.blocked'), value: summary.blocked, tone: 'warn', wrap: true },
          { label: t('scp.summary.notYet'), value: summary.notYet, wrap: true },
          { label: t('scp.summary.total'), value: summary.total, wrap: true },
        ]}
      />
    </Card>
  );
}

/* ================= Tabel_TC ================= */

type TcCardProps = {
  tc: ScDocTc;
  isOpen: (device: string) => boolean;
  onToggle: (device: string) => void;
  onOpenImage: (item: ScOpenImageItem) => void;
  loadImage?: ScLoadImage;
};

function TcCard({ tc, isOpen, onToggle, onOpenImage, loadImage }: TcCardProps) {
  const { t } = useI18n();
  const { c } = useTheme();
  const tcNo = `TC${formatTcNumber(tc.no)}`;
  const steps = tc.steps.map((step) => step.trim()).filter((step) => step !== '');

  return (
    <Card>
      <Txt variant="rowTitle" accessibilityRole="header">
        {t('scp.tc.title', { no: formatTcNumber(tc.no) })}
      </Txt>
      <View style={[s.table, { borderColor: c.line }]}>
        <TableRow label={t('scp.col.no')} first>
          <View style={s.noValue}>
            <Txt variant="mono">{tcNo}</Txt>
            {tc.jiraKey ? (
              <View accessible accessibilityLabel={`${t('scp.col.jira')}: ${tc.jiraKey}`}>
                <Tag label={tc.jiraKey} tone="brand" mono />
              </View>
            ) : null}
          </View>
        </TableRow>
        <TableRow label={t('scp.col.function')}>
          <Txt variant="body">{textOr(tc.functionName)}</Txt>
        </TableRow>
        <TableRow label={t('scp.col.scenario')}>
          <Txt variant="body">{textOr(tc.name)}</Txt>
        </TableRow>
        <TableRow label={t('scp.col.testData')}>
          <Txt variant="body">{textOr(tc.testData)}</Txt>
        </TableRow>
        <TableRow label={t('scp.col.steps')}>
          {steps.length === 0 ? (
            <Txt variant="body">{EMPTY}</Txt>
          ) : (
            <View style={s.steps}>
              {steps.map((step, i) => (
                <Txt key={i} variant="body">
                  {`${i + 1}. ${step}`}
                </Txt>
              ))}
            </View>
          )}
        </TableRow>
        <TableRow label={t('scp.col.expected')}>
          <Txt variant="body">{textOr(tc.expectedResult)}</Txt>
        </TableRow>
        <TableRow label={t('scp.col.result')}>
          <Tag label={tc.result ?? t('scp.result.notYet')} tone={resultTone(tc.result)} />
        </TableRow>
      </View>

      {tc.captures.map((capture) => (
        <CaptureRow
          key={capture.device}
          capture={capture}
          open={isOpen(capture.device)}
          onToggle={() => onToggle(capture.device)}
          onOpenImage={onOpenImage}
          loadImage={loadImage}
        />
      ))}
    </Card>
  );
}

function TableRow({ label, first, children }: { label: string; first?: boolean; children: React.ReactNode }) {
  const { c } = useTheme();
  return (
    <View style={[s.tableRow, !first && { borderTopWidth: 1, borderTopColor: c.line }]}>
      <View style={[s.tableLabel, { backgroundColor: c.surface2, borderRightColor: c.line }]}>
        <Txt variant="small">{label}</Txt>
      </View>
      <View style={s.tableValue}>{children}</View>
    </View>
  );
}

function Field({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <View style={s.field}>
      <Txt variant="small" style={s.fieldLabel}>
        {label}
      </Txt>
      <Txt variant={mono ? 'mono' : 'body'} style={s.fieldValue}>
        {value}
      </Txt>
    </View>
  );
}

/* ================= Capture_Device ================= */

type CaptureRowProps = {
  capture: ScCapture;
  open: boolean;
  onToggle: () => void;
  onOpenImage: (item: ScOpenImageItem) => void;
  loadImage?: ScLoadImage;
};

function CaptureRow({ capture, open, onToggle, onOpenImage, loadImage }: CaptureRowProps) {
  const { t } = useI18n();
  const { c } = useTheme();
  const { device, items } = capture;

  return (
    <View style={[s.capture, { borderColor: c.line }]}>
      <Pressable
        onPress={onToggle}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={t(open ? 'scp.capture.collapse.a11y' : 'scp.capture.expand.a11y', { device })}
        style={({ pressed }) => [s.captureHead, pressed && { backgroundColor: c.surface2 }]}
      >
        <View style={s.captureTitle}>
          <Txt variant="rowTitle">{t('scp.capture.title', { device })}</Txt>
          <Txt variant="meta">{t('scp.capture.count', { n: items.length })}</Txt>
        </View>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={20} color={c.ink3} />
      </Pressable>

      {open ? (
        <View style={[s.captureBody, { borderTopColor: c.line }]}>
          {items.length === 0 ? (
            <Txt variant="small">{t('scp.capture.empty')}</Txt>
          ) : (
            items.map((item) =>
              item.kind === 'video' ? (
                <View key={item.filename} style={s.fileRow}>
                  <Ionicons name="videocam-outline" size={18} color={c.ink2} />
                  <Txt variant="sub" style={s.fileName}>
                    {t('scp.video.label', { name: item.filename })}
                  </Txt>
                </View>
              ) : loadImage ? (
                // Baris yang dibuka me-mount RemoteImage, sehingga unduhan dimulai saat Capture_Device dibuka.
                <RemoteImage
                  key={item.filename}
                  item={item}
                  loadImage={loadImage}
                  onOpen={(shown) => onOpenImage({ ...shown, device })}
                />
              ) : (
                <ImageThumb key={item.filename} item={item} onOpen={(shown) => onOpenImage({ ...shown, device })} />
              ),
            )
          )}
        </View>
      ) : null}
    </View>
  );
}

type LoadState = { status: 'loading' } | { status: 'done'; uri: string | null };

/** Gambar Versi_Confluence: unduh lewat loadImage saat di-mount, lalu thumbnail atau nama dengan label gagal. */
function RemoteImage({
  item,
  loadImage,
  onOpen,
}: {
  item: ScCaptureItem;
  loadImage: ScLoadImage;
  onOpen: (shown: ScCaptureItem) => void;
}) {
  const { t } = useI18n();
  const { c } = useTheme();
  const [load, setLoad] = useState<LoadState>({ status: 'loading' });

  useEffect(() => {
    let alive = true;
    setLoad({ status: 'loading' });
    loadImage(item).then(
      (uri) => {
        if (alive) setLoad({ status: 'done', uri: typeof uri === 'string' && uri.trim() !== '' ? uri : null });
      },
      () => {
        if (alive) setLoad({ status: 'done', uri: null });
      },
    );
    return () => {
      alive = false;
    };
  }, [item, loadImage]);

  if (load.status === 'loading') {
    return (
      <View style={s.fileRow} accessible accessibilityLabel={`${t('scp.loadingImage')} ${item.filename}`}>
        <ActivityIndicator size="small" color={c.ink3} />
        <Txt variant="meta" style={s.fileName}>
          {item.filename}
        </Txt>
      </View>
    );
  }
  const shown: ScCaptureItem =
    load.uri !== null ? { filename: item.filename, kind: item.kind, localUri: load.uri } : { filename: item.filename, kind: item.kind };
  return <ImageThumb item={shown} onOpen={onOpen} />;
}

function ImageThumb({ item, onOpen }: { item: ScCaptureItem; onOpen: (shown: ScCaptureItem) => void }) {
  const { t } = useI18n();
  const { c } = useTheme();
  const [failed, setFailed] = useState(false);
  const uri = (item.localUri ?? '').trim();

  if (uri === '' || failed) {
    return (
      <View style={s.fileRow}>
        <Ionicons name="alert-circle-outline" size={18} color={c.danger} />
        <Txt variant="sub" color={c.danger} style={s.fileName}>
          {t('scp.failed.label', { name: item.filename })}
        </Txt>
      </View>
    );
  }

  return (
    <Pressable
      onPress={() => onOpen(item)}
      accessibilityRole="imagebutton"
      accessibilityLabel={t('scp.image.open.a11y', { name: item.filename })}
      style={({ pressed }) => [s.thumbRow, pressed && { opacity: 0.7 }]}
    >
      <Image
        source={{ uri }}
        style={[s.thumb, { backgroundColor: c.surface2, borderColor: c.line }]}
        resizeMode="cover"
        onError={() => setFailed(true)}
      />
      <Txt variant="meta" style={s.fileName}>
        {item.filename}
      </Txt>
    </Pressable>
  );
}

const s = StyleSheet.create({
  wrap: { gap: 12 },
  fields: { gap: 6 },
  field: { flexDirection: 'row', gap: 8 },
  fieldLabel: { width: 96 },
  fieldValue: { flex: 1, minWidth: 0 },
  table: { borderWidth: 1, borderRadius: radius.md, overflow: 'hidden' },
  tableRow: { flexDirection: 'row' },
  tableLabel: { width: 104, paddingHorizontal: 10, paddingVertical: 8, borderRightWidth: 1 },
  tableValue: { flex: 1, minWidth: 0, paddingHorizontal: 10, paddingVertical: 8 },
  noValue: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  steps: { gap: 2 },
  capture: { borderWidth: 1, borderRadius: radius.md, overflow: 'hidden' },
  captureHead: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 10, minHeight: 48 },
  captureTitle: { flex: 1, minWidth: 0, gap: 2 },
  captureBody: { borderTopWidth: 1, padding: 12, gap: 10 },
  fileRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  fileName: { flex: 1, minWidth: 0 },
  thumbRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  thumb: { width: 72, height: 72, borderRadius: radius.sm, borderWidth: 1 },
});
