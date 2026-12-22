// src/screens/scenario/ScenarioShareImportScreen.tsx
// Phase 11 task 11.1/30.2: layar "Collab - Join Project" (mode collab) dan "Restore From SC Page (Creator)" (mode restore, tanpa kode,
// project dibuat asCreator tanpa SC Page/Test Jira baru). Semula "Collab - Import From SC Page" (Part 2 Requirement 18.1). User menempel
// link halaman SC yang dibagikan, aplikasi membaca halaman (hanya membaca), menampilkan pratinjau, lalu membuat
// project Approved dari halaman itu.
//
// - Link divalidasi (https, host *.bri.co.id, bentuk halaman Confluence) dan PAT Confluence dicek sebelum
//   jaringan dipakai (utils/sharedImport.previewSharedLink). Tanpa PAT tidak ada panggilan jaringan.
// - Phase 11 Part 2 (Requirement 12.4): kode 6 digit dibaca dari fragmen `#QAV<kode>.<PN>` link yang ditempel. Bila tidak
//   ada, layar meminta kode. Setelah halaman terbaca, kode diverifikasi terhadap hash `qav.share` halaman (verifyShareCode);
//   tanpa 'valid' tidak ada pratinjau dan Import tidak bisa dilanjutkan. Kode tidak pernah dicatat di log.
// - Halaman tanpa TC ditolak. Pratinjau: judul tanpa awalan "SC - ", pembuat, jumlah TC, ringkasan hasil, pilihan produk.
// - Import memanggil createProjectFromSharedPage (satu commit). Project dengan halaman yang sama dibuka, tidak digandakan.

import React, { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, View } from 'react-native';
import { getStringAsync } from 'expo-clipboard';

import CoachTarget from '../../components/coach/CoachTarget';
import { useCoachScroller } from '../../components/coach/useCoachScroller';
import { useSnackbar } from '../../components/SnackbarProvider';
import { AppBar, Button, Card, Chip, Content, Field, Input, Notice, Screen, SectionLabel, Stats, Txt } from '../../components/ui';
import { COACH_SCREEN_STEPS } from '../../constants/coachSteps';
import { PRODUCT_APPS } from '../../constants/config';
import { useScreenTour } from '../../hooks/useScreenTour';
import { useI18n } from '../../i18n/I18nProvider';
import { readScPageByLink } from '../../services/confluenceSync';
import { fetchDisplayName } from '../../services/profile';
import { readPageCreator, readScMeta, verifyShareCode } from '../../services/scCollab';
import { makePublishDeps, useStore } from '../../store/StoreProvider';
import type { SharedImportFailReason } from '../../store/scenarioSharedImport';
import type { Session } from '../../types/session';
import { screenScope } from '../../utils/coachmark';
import { confluenceCredentials } from '../../utils/confluenceCredentials';
import { haptic } from '../../utils/haptics';
import { setOperationBusy } from '../../utils/operationBusy';
import { initialImportProductId } from '../../utils/scenarioImport';
import {
  previewSharedLink,
  readShareInput,
  SHARED_IMPORT_ERROR_KEYS,
  type SharedImportErrorKey,
  type SharedPreview,
  type ShareImportMode,
} from '../../utils/sharedImport';
import { runOnce } from '../../utils/singleFlight';

export type ScenarioShareImportScreenProps = {
  /** Sesi aktif. Dipakai untuk membaca PAT Confluence dan autentikasi pembacaan halaman. */
  session: Session;
  /** 'collab': Join Project (kode wajib, project Tertaut). 'restore': pulihkan project pembuat (tanpa kode, asCreator). */
  mode: ShareImportMode;
  /** Dipanggil setelah project dibuat atau ditemukan. `existing` true bila project itu sudah ada di aplikasi. */
  onOpened: (projectId: string, existing: boolean) => void;
  /** Menutup layar tanpa perubahan. */
  onCancel: () => void;
};

type BusyAction = 'read' | 'import';

/** Alasan penolakan store ke key galat layar. */
function failKeyOf(reason: SharedImportFailReason): SharedImportErrorKey {
  switch (reason) {
    case 'notSc':
      return SHARED_IMPORT_ERROR_KEYS.notSc;
    case 'incomplete':
      return SHARED_IMPORT_ERROR_KEYS.incomplete;
    case 'product':
      return SHARED_IMPORT_ERROR_KEYS.productRequired;
    default:
      return SHARED_IMPORT_ERROR_KEYS.saveFailed;
  }
}

/** Baris "SC Page dibuat oleh ..." dari nama dan PN yang diketahui. */
function creatorLine(
  creator: { pn: string; name: string },
  t: (key: string, params?: Record<string, string | number>) => string,
): string {
  const name = creator.name.trim();
  const pn = creator.pn.trim();
  if (name !== '' && pn !== '') return t('sc.shareImport.createdBy', { name, pn });
  return t('sc.shareImport.createdByOne', { name: name !== '' ? name : pn });
}
export default function ScenarioShareImportScreen({ session, mode, onOpened, onCancel }: ScenarioShareImportScreenProps) {
  const { state, createProjectFromSharedPage, registerSelfCollaborator } = useStore();
  const { t } = useI18n();
  const snackbar = useSnackbar();

  const [link, setLink] = useState('');
  // Kode diketik hanya bila link yang ditempel tidak memuat kode (fragmen #QAV...).
  const [code, setCode] = useState('');
  // Kolom kode muncul hanya setelah pembacaan halaman menyimpulkan user bukan pembuat (atau pembuat tidak diketahui)
  // dan link tidak memuat kode. Tidak ada jalan "saya pembuat": status pembuat hanya dari halaman.
  const [needsCode, setNeedsCode] = useState(false);
  const showCodeField = mode === 'collab' && needsCode && link.trim() !== '' && readShareInput(link).code === null;
  // Produk bawaan: produk aktif (bila dikenal). Wajib terpilih sebelum Import.
  const [productId, setProductId] = useState<string | null>(() =>
    initialImportProductId(state.activeProductId, PRODUCT_APPS),
  );
  const [busyAction, setBusyAction] = useState<BusyAction | null>(null);
  const busy = busyAction !== null;
  const busyRef = useRef(false);
  const mountedRef = useRef(true);
  // Tur mini saat pertama kali dibuka (Requirement 17.2).
  const tourId = mode === 'restore' ? 'restoreImport' : 'shareImport';
  const coachScroll = useCoachScroller(screenScope(tourId));
  useScreenTour(tourId, COACH_SCREEN_STEPS[tourId], true);
  const [errorKey, setErrorKey] = useState<SharedImportErrorKey | null>(null);
  const [preview, setPreview] = useState<SharedPreview | null>(null);
  const codeError =
    errorKey === SHARED_IMPORT_ERROR_KEYS.codeRequired || errorKey === SHARED_IMPORT_ERROR_KEYS.codeMismatch;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Penanda operasi untuk SessionGuard; dilepas saat selesai atau unmount.
  useEffect(() => {
    if (busyAction === null) return;
    setOperationBusy('import', true);
    return () => setOperationBusy('import', false);
  }, [busyAction]);

  const fail = (key: SharedImportErrorKey) => {
    haptic.error();
    if (key === SHARED_IMPORT_ERROR_KEYS.codeRequired || key === SHARED_IMPORT_ERROR_KEYS.codeMismatch) {
      setNeedsCode(true);
    }
    setErrorKey(key);
  };

  const changeLink = (value: string) => {
    setLink(value);
    setNeedsCode(false);
    setPreview(null);
    setErrorKey(null);
  };

  const changeCode = (value: string) => {
    setCode(value.replace(/\D/g, '').slice(0, 6));
    setPreview(null);
    setErrorKey(null);
  };

  const handlePaste = async () => {
    if (busyRef.current) return;
    let text = '';
    try {
      text = await getStringAsync();
    } catch {
      text = '';
    }
    if (!mountedRef.current) return;
    if (text.trim() === '') {
      snackbar.show(t('sc.shareImport.pasteEmpty'));
      return;
    }
    changeLink(text.trim());
  };

  const handleRead = () => {
    void runOnce(busyRef, async () => {
      setBusyAction('read');
      setErrorKey(null);
      setPreview(null);
      try {
        const publishDeps = makePublishDeps(session, () => undefined);
        const out = await previewSharedLink(
          link,
          {
            hasPat: async () => (await confluenceCredentials.load(session.personalNumber)) !== null,
            read: (url) => readScPageByLink(url, publishDeps),
            verify: (v) => verifyShareCode({ pageId: v.pageId, folderUrl: v.pageUrl, code: v.code }, publishDeps),
            user: async () => {
              let name: string | null = null;
              try {
                name = await fetchDisplayName(session.tokenId);
              } catch {
                name = null;
              }
              return { pn: session.personalNumber, name };
            },
            readCreator: (v) => readPageCreator({ pageId: v.pageId, folderUrl: v.pageUrl }, publishDeps),
            readTestSetKey: async (v) => {
              const meta = await readScMeta({ pageId: v.pageId, folderUrl: v.pageUrl }, publishDeps);
              return meta.ok ? meta.meta.testSetKey : null;
            },
          },
          code,
          mode,
        );
        if (!mountedRef.current) return;
        if (!out.ok) {
          fail(out.errorKey);
          return;
        }
        haptic.success();
        setPreview(out.preview);
      } finally {
        if (mountedRef.current) setBusyAction(null);
      }
    });
  };

  const handleImport = () => {
    if (!preview) return;
    void runOnce(busyRef, async () => {
      setBusyAction('import');
      try {
        if (productId === null) {
          fail(SHARED_IMPORT_ERROR_KEYS.productRequired);
          return;
        }
        const title =
          preview.title !== '' ? preview.title : t('sc.shareImport.fallbackTitle', { id: preview.page.pageId });
        const created = createProjectFromSharedPage({
          productId,
          title,
          page: preview.page,
          tcs: preview.tcs,
          ...(mode === 'restore' && preview.isCreator && { asCreator: true, jiraTestSetKey: preview.jiraTestSetKey }),
        });
        if (!created.ok) {
          fail(failKeyOf(created.reason));
          return;
        }
        // Phase 11 Part 2 (Requirement 13.1): user tercatat sebagai collaborator di halaman SC setelah project
        // terbuat. Berjalan di latar belakang dan tidak pernah menggagalkan import (kegagalan dicoba ulang oleh
        // sinkronisasi berikutnya).
        if (!created.existing) void registerSelfCollaborator(
            created.projectId,
            session,
            undefined,
            preview.isCreator && preview.creator !== null && preview.creator.source !== 'unknown',
          ).catch(() => undefined);
        haptic.success();
        snackbar.show(t(created.existing ? 'sc.shareImport.snack.existing' : 'sc.shareImport.snack.imported'));
        onOpened(created.projectId, created.existing);
      } finally {
        if (mountedRef.current) setBusyAction(null);
      }
    });
  };

  return (
    <Screen>
      <AppBar title={t(mode === 'restore' ? 'sc.shareImport.restoreTitle' : 'sc.shareImport.title')} onBack={onCancel} backLabel={t('common.back')} />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 80 : 0}
      >
        <Content style={{ flex: 1 }} {...coachScroll}>
          <Card style={{ gap: 12 }}>
            <Txt variant="sub">{t(mode === 'restore' ? 'sc.shareImport.restoreIntro' : 'sc.shareImport.intro')}</Txt>
            <CoachTarget id="si.link">
              <Field label={t('sc.shareImport.linkLabel')}>
                <Input
                  value={link}
                  onChangeText={changeLink}
                  placeholder={t('sc.shareImport.linkPh')}
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="url"
                  editable={!busy}
                  invalid={errorKey !== null && !codeError && preview === null}
                />
              </Field>
            </CoachTarget>
            {showCodeField ? (
              <Field label={t('sc.shareImport.codeLabel')}>
                <Input
                  value={code}
                  onChangeText={changeCode}
                  placeholder={t('sc.shareImport.codePh')}
                  keyboardType="number-pad"
                  maxLength={6}
                  autoCapitalize="none"
                  autoCorrect={false}
                  editable={!busy}
                  invalid={codeError && preview === null}
                  accessibilityLabel={t('sc.shareImport.codeLabel')}
                />
              </Field>
            ) : null}
            <CoachTarget id="si.paste">
              <Button
                label={t('sc.shareImport.paste')}
                icon="clipboard-outline"
                variant="secondary"
                disabled={busy}
                onPress={() => void handlePaste()}
              />
            </CoachTarget>
            <CoachTarget id="si.read">
              <Button
                label={t('sc.shareImport.read')}
                icon="cloud-download-outline"
                loading={busyAction === 'read'}
                loadingLabel={t('sc.shareImport.reading')}
                disabled={busy || link.trim().length === 0}
                onPress={handleRead}
              />
            </CoachTarget>
          </Card>

          {errorKey && <Notice text={t(errorKey)} tone="danger" icon="alert-circle-outline" />}

          {preview && (
            <Card style={{ gap: 12 }}>
              <SectionLabel text={t('sc.shareImport.previewTitle')} />
              <View style={{ gap: 2 }}>
                <Txt variant="small">{t('sc.shareImport.projectTitle')}</Txt>
                <Txt variant="title">
                  {preview.title !== '' ? preview.title : t('sc.shareImport.fallbackTitle', { id: preview.page.pageId })}
                </Txt>
                {preview.creator !== null && (
                  <Txt variant="sub">
                    {preview.isCreator
                      ? creatorLine(preview.creator, t)
                      : preview.creator.name.trim() !== ''
                        ? t('sc.shareImport.sharedBy', { name: preview.creator.name.trim(), pn: preview.creator.pn })
                        : t('sc.shareImport.sharedByPn', { pn: preview.creator.pn })}
                  </Txt>
                )}
                {preview.isCreator && <Txt variant="sub">{t('sc.shareImport.youAreCreator')}</Txt>}
                {preview.isCreator && <Txt variant="sub">{t('sc.shareImport.ownerMark')}</Txt>}
                <Txt variant="sub">{t('sc.shareImport.tcCount', { n: preview.tcCount })}</Txt>
              </View>
              <View style={{ gap: 6 }}>
                <Txt variant="small">{t('sc.shareImport.summary')}</Txt>
                <Stats
                  flush
                  items={[
                    { label: t('sc.shareImport.pass'), value: preview.summary.pass, tone: 'ok' },
                    { label: t('sc.shareImport.fail'), value: preview.summary.fail, tone: 'danger' },
                    { label: t('sc.shareImport.blocked'), value: preview.summary.blocked },
                    { label: t('sc.shareImport.notRun'), value: preview.summary.notRun },
                  ]}
                />
              </View>
              <Field label={t('sc.lbl.product')}>
                <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {PRODUCT_APPS.map((app) => (
                    <Chip
                      key={app.id}
                      label={app.name}
                      selected={productId === app.id}
                      onPress={() => {
                        if (busyRef.current) return;
                        setProductId(app.id);
                        setErrorKey(null);
                      }}
                    />
                  ))}
                </View>
              </Field>
              <Button
                label={t('sc.shareImport.import')}
                icon="download-outline"
                loading={busyAction === 'import'}
                loadingLabel={t('sc.shareImport.importing')}
                disabled={busy || productId === null}
                onPress={handleImport}
              />
            </Card>
          )}
        </Content>
      </KeyboardAvoidingView>
    </Screen>
  );
}
