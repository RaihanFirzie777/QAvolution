// Requirement 29.1 dan 29.2: galeri lampiran tiket. Gambar tampil sebagai thumbnail 96x96 dari berkas cache
// (diunduh lewat `downloader`, maksimal 3 unduhan paralel), lampiran lain sebagai baris nama + ikon + ukuran.
// Komponen ini tidak mengenal PAT: downloader dari induk yang memuat PAT dan memanggil port unduhan.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Skeleton, Txt } from '../ui';
import { useI18n } from '../../i18n/I18nProvider';
import { useTheme } from '../../theme/ThemeProvider';
import type { JiraAttachment } from '../../services/jiraClient';
import { formatFileSize, isImageAttachment } from '../../utils/defectAttachments';

export type AttachmentDownloadResult = { ok: boolean; uri?: string; errorKey?: string };
export type AttachmentDownloader = (a: JiraAttachment) => Promise<AttachmentDownloadResult>;

export type AttachmentGalleryProps = {
  attachments: readonly JiraAttachment[];
  downloader: AttachmentDownloader;
  onOpen: (uri: string, name: string) => void;
};

const THUMB = 96;
const MAX_PARALLEL = 3;

type ItemState = { phase: 'loading' } | { phase: 'ready'; uri: string } | { phase: 'error'; errorKey: string };

const keyOf = (a: JiraAttachment, i: number) => `${i}-${a.id}`;

export default function AttachmentGallery({ attachments, downloader, onOpen }: AttachmentGalleryProps) {
  const { t } = useI18n();
  const { c } = useTheme();
  const [items, setItems] = useState<Record<string, ItemState>>({});
  const mountedRef = useRef(true);
  const generationRef = useRef(0);
  const downloaderRef = useRef(downloader);
  downloaderRef.current = downloader;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const fetchOne = useCallback(async (a: JiraAttachment, k: string, generation: number) => {
    let next: ItemState;
    try {
      const r = await downloaderRef.current(a);
      next =
        r.ok && typeof r.uri === 'string' && r.uri !== ''
          ? { phase: 'ready', uri: r.uri }
          : { phase: 'error', errorKey: r.errorKey ?? 'defect.detail.attach.error.generic' };
    } catch {
      next = { phase: 'error', errorKey: 'defect.detail.attach.error.network' };
    }
    if (!mountedRef.current || generation !== generationRef.current) return;
    setItems((prev) => ({ ...prev, [k]: next }));
  }, []);

  // Unduh berurutan dengan batas paralel. Daftar baru atau unmount membatalkan hasil lama lewat generation.
  useEffect(() => {
    const generation = ++generationRef.current;
    const queue: { a: JiraAttachment; k: string }[] = [];
    const initial: Record<string, ItemState> = {};
    attachments.forEach((a, i) => {
      if (isImageAttachment(a) && a.content !== null) {
        const k = keyOf(a, i);
        initial[k] = { phase: 'loading' };
        queue.push({ a, k });
      }
    });
    setItems(initial);
    const worker = async () => {
      for (let job = queue.shift(); job !== undefined; job = queue.shift()) {
        if (generation !== generationRef.current) return;
        await fetchOne(job.a, job.k, generation);
      }
    };
    for (let n = 0; n < Math.min(MAX_PARALLEL, queue.length); n += 1) void worker();
    return () => {
      generationRef.current += 1;
    };
  }, [attachments, fetchOne]);

  const retry = (a: JiraAttachment, k: string) => {
    setItems((prev) => ({ ...prev, [k]: { phase: 'loading' } }));
    void fetchOne(a, k, generationRef.current);
  };

  if (attachments.length === 0) return <Txt variant="small">{t('defect.detail.noAttachments')}</Txt>;

  const images: { a: JiraAttachment; i: number }[] = [];
  const documents: { a: JiraAttachment; i: number }[] = [];
  attachments.forEach((a, i) => (isImageAttachment(a) ? images : documents).push({ a, i }));

  return (
    <View style={{ gap: 12 }}>
      {images.length > 0 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
          {images.map(({ a, i }) => {
            const k = keyOf(a, i);
            const state: ItemState =
              a.content === null ? { phase: 'error', errorKey: 'defect.detail.attach.noPreview' } : (items[k] ?? { phase: 'loading' });
            return (
              <View key={k} style={{ width: THUMB, gap: 4 }}>
                {state.phase === 'ready' ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t('defect.detail.attach.open', { name: a.filename })}
                    onPress={() => onOpen(state.uri, a.filename)}
                    style={{ width: THUMB, height: THUMB, borderRadius: 8, overflow: 'hidden', backgroundColor: c.surface2 }}
                  >
                    <Image
                      source={{ uri: state.uri }}
                      style={{ width: THUMB, height: THUMB }}
                      resizeMode="cover"
                      onError={() => setItems((prev) => ({ ...prev, [k]: { phase: 'error', errorKey: 'defect.detail.attach.error.generic' } }))}
                    />
                  </Pressable>
                ) : state.phase === 'loading' ? (
                  <View
                    accessible
                    accessibilityLabel={t('defect.detail.attach.loading', { name: a.filename })}
                    style={{ width: THUMB, height: THUMB }}
                  >
                    <Skeleton height={THUMB} width={THUMB} />
                  </View>
                ) : (
                  <View
                    style={{
                      width: THUMB,
                      height: THUMB,
                      borderRadius: 8,
                      borderWidth: 1,
                      borderColor: c.dangerLine,
                      backgroundColor: c.dangerBg,
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 4,
                      padding: 4,
                    }}
                  >
                    <Ionicons name="alert-circle-outline" size={22} color={c.danger} />
                    <Txt variant="small" numberOfLines={2} style={{ textAlign: 'center', fontSize: 10 }}>
                      {t(state.errorKey)}
                    </Txt>
                    {a.content !== null ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={t('defect.detail.retry')}
                        onPress={() => retry(a, k)}
                        hitSlop={8}
                      >
                        <Txt variant="small" color={c.brand} style={{ fontWeight: '600' }}>
                          {t('defect.detail.retry')}
                        </Txt>
                      </Pressable>
                    ) : null}
                  </View>
                )}
                <Txt variant="small" numberOfLines={1} ellipsizeMode="tail">
                  {a.filename}
                </Txt>
              </View>
            );
          })}
        </View>
      ) : null}
      {documents.map(({ a, i }) => {
        const size = formatFileSize(a.size);
        return (
          <View key={keyOf(a, i)} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Ionicons name="document-text-outline" size={20} color={c.ink2} />
            <Txt variant="small" numberOfLines={1} ellipsizeMode="middle" style={{ flex: 1 }}>
              {a.filename}
            </Txt>
            {size !== '' ? <Txt variant="small">{size}</Txt> : null}
          </View>
        );
      })}
    </View>
  );
}
