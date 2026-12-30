# Design Document: Phase 13 Finalized Project

## Overview

Phase 13 merombak Detail Project menjadi empat blok utama (Kartu_Ringkasan_Run, Tombol_Split dengan Sheet_Aksi_Proyek, Section_Jira, Collaborators) dan membersihkan Continue Testing sehingga hanya berisi header progres, Field_Folder (selama belum ada SC Page), sync bar, daftar TC, dan Kirim Semua. Semua jalur relatif terhadap `QAvolution/src` kecuali disebut lain.

Tanpa backend dan paket baru. `STATE_VERSION` tetap 2. Berkas_Terkunci tidak diubah. Tidak ada `Alert.alert`. Warna hanya dari token tema.

### Keputusan desain utama

| Keputusan | Alternatif yang ditimbang | Alasan |
|---|---|---|
| Hanya Run_Terbaru (`runs[0] ?? previewRun`) yang ditampilkan (asumsi R1=a) | Semua run ditumpuk | RunCard lama memakai Progres_Project dan hasil tersimpan project yang sama untuk setiap run, jadi run kedua dan seterusnya hanya duplikat. |
| RunCard dipecah menjadi RunSummaryCard dan RunTcList, RunCard dihapus | Menambah prop ke RunCard | Desain menaruh kartu ringkasan di atas dan daftar TC di bawah Collaborators; dua komponen lebih sederhana daripada prop mode. RunCard hanya dipakai Detail. |
| Progress bar bertumpuk Pass/Fail/Blocked (asumsi R2=a) | Satu warna brand | Screenshot menunjukkan ujung hijau; segmen berwarna sama dengan angka di bawahnya. |
| Logika share dipindah ke hook `useShareProject` | Menduplikasi logika di sheet dan Collaborators | Satu sumber untuk `busyRef`, snackbar, dan dialog konfirmasi. ShareProjectButton dihapus setelah Continue Testing tidak memakainya. |
| Sheet_Aksi_Proyek dibangun di atas `FilterSheetFrame` | Komponen sheet baru | FilterSheetFrame sudah menangani Modal slide, backdrop, handle, back sistem, dan safe area. |
| Aksi nonaktif tetap tampil dengan alasan (3=a) | Disembunyikan | User tahu kenapa aksi tidak tersedia. Logika alasan di fungsi murni `projectActionStates` agar dapat diuji. |
| Sheet ditutup dulu, baru aksi dijalankan | Aksi lalu tutup | Preview mengganti seluruh layar dan Share membuka share sheet sistem; sheet yang masih terbuka akan menumpuk di atasnya. |
| Konfirmasi Mark as done lewat `useConfirmDialog` (2=a) | `Alert.alert` | Seragam dengan dialog aplikasi lain dan mengikuti aturan tanpa `Alert.alert`. |
| Jira Test Set pindah ke Section_Jira (1=a) | Dihapus | Fitur buka, salin, dan buat Test Set tetap ada. |
| Field_Folder tetap di Continue Testing hanya bila `!hasScPage` (1=a) | Dihapus | `prepareUpload(linkUrl)` butuh link folder untuk project tanpa SC Page. |
| Collaborators terbuka saat dibuka (asumsi R3=a) | Tertutup | Sesuai screenshot. |
| Penanda tur dinaikkan (`projectDetail` 3, `run` 2) (3=a) | Tetap | Target berubah; user lama melihat tur baru sekali. |
| Locale baru `i18n/locales/projectDetail.ts` prefiks `pd.` | Menambah ke `workspace.ts` | Berkas kecil terpisah, mengikuti pola locale per fitur. |

### Riset dan temuan

- `ProjectDetailScreen.tsx` urutan saat ini: Breadcrumb, Tag, `ProjectJiraTaskRow`, `SharedSyncBar`, Button Continue, Button Mark as done (`Alert.alert`), `CoachTarget pd.preview` (Button `scp.open`), `CoachTarget pd.share` (`ShareProjectButton showCopy`), `CoachTarget pd.collab` (`CollaboratorList`), `DeleteRequestCard`, RunCard per run atau RunCard pratinjau atau `ws.tc.none`, petunjuk terkunci, `CoachTarget pd.delete`. `if (previewOpen) return <ScPreviewScreen ... />` ada sebelum `if (!project)`.
- `RunCard.tsx` hanya dipakai Detail; berisi Stats, aksi (`isPreview`, `sent`, `scPageUrl`, `!session`, `not_sent`, resend), dan `TcDropdown` dengan `openId` tunggal.
- `ShareProjectButton.tsx` memegang `share`, `copyLink`, `rotate`, `askRotate`, `run` dengan `mountedRef` dan `busyRef`; store action `prepareShareLink` dan `rotateShareLink(projectId, session, displayName?)`; helper di `utils/shareProject.ts`.
- `CollaboratorList.tsx` props `{ projectId }`; helper `collaboratorSummary`, `collaboratorRows`, `editCountKey`, `formatCollabTime` di `utils/collaborators.ts`.
- `jiraTestSetRowState(project, testCases)` dan `showJiraTestSetRow(project)` di `store/scenarioJira.ts`; `syncJiraTestsForProjectNow(projectId, session)` store action.
- `draftContinueStep(project)` di `store/draftSave.ts` mengembalikan `'editor' | 'run' | null`.
- `SCREEN_TOUR_VERSIONS` saat ini `{ projectDetail: 2, newProject: 2 }`.
- `ui/index.tsx`: `IconButton` tidak punya prop `disabled`, jadi tombol ikon baru memakai `Pressable` sendiri.

## Architecture

```mermaid
flowchart TD
  PD[ProjectDetailScreen] --> SUM[RunSummaryCard]
  PD --> SPLIT[ContinueSplitButton]
  SPLIT -- ▾ / Lihat aksi --> SHEET[ProjectActionsSheet / FilterSheetFrame]
  SHEET --> DONE[Mark as done -> useConfirmDialog]
  SHEET --> PREV[Preview -> ScPreviewScreen]
  SHEET --> SHARE[Share -> useShareProject.share]
  PD --> JIRA[ProjectJiraSection: ProjectJiraTaskRow + JiraTestSetRow]
  PD --> COL[CollaboratorList + shareTools]
  PD --> LIST[RunTcList]
  SUM & LIST --> RUN[(runs 0 atau previewRun)]
  HOOK[useShareProject] --> SHARE
  HOOK --> COL
  SUM --> PS[utils/projectSummary]
  SHEET --> PA[utils/projectActions]
  COL --> CI[utils/collaborators.collabInitials]
```

### Tata letak Detail Project

```
AppBar (judul)
Breadcrumb
[Tag produk] [Tag status]
SharedSyncBar                       (project tertaut)
<CoachTarget pd.summary> RunSummaryCard        | atau ws.tc.none
<CoachTarget pd.continue> ContinueSplitButton
<CoachTarget pd.jira> ProjectJiraSection
<CoachTarget pd.collab> CollaboratorList shareTools   (showCollaborators)
DeleteRequestCard                   (bila ada)
RunTcList                           (bila ada Run_Terbaru)
petunjuk terkunci
<CoachTarget pd.delete> Button Hapus
--- di luar Content ---
ProjectActionsSheet, HapusDialog, ChoiceDialog, DeleteFlowDialogs, executeDialog,
completeDialog, share.dialog, JiraTaskDialog, EvidenceViewer
```

### Tata letak Continue Testing

```
AppBar
<CoachTarget run.progress> header (x/y, Open App, Done, ProgressBar)
Content:
  SharedSyncBar                     (project tertaut)
  Card Field_Folder                 (hanya !hasScPage, tanpa CoachTarget)
  RunTestCaseDropdown ...           (pertama: CoachTarget run.tc)
  Notice
  <CoachTarget run.sendAll> Kirim Semua
SendAllConfirmDialog, confirmDialogView, completeDialog, EvidenceViewer
```

## Components and Interfaces

### utils/projectSummary.ts (baru, murni) — Requirement 73

```ts
import type { ProjectProgress } from '../store/projectProgress';

export type SummaryCounts = Pick<ProjectProgress, 'pass' | 'fail' | 'blocked' | 'total'>;

/** round((pass+fail+blocked)/total*100), dijepit 0..100; 0 bila total <= 0 atau nilai tidak hingga. */
export function executedPercent(p: SummaryCounts): number;

/** Lebar persen per segmen; masing-masing >= 0 dan jumlah <= 100. Nilai negatif/tidak hingga dianggap 0. */
export function runSegments(p: SummaryCounts): { pass: number; fail: number; blocked: number };

export type FooterAction = 'openScPage' | 'openRun' | 'noSession' | 'send' | 'resend' | null;

export function runFooterAction(input: {
  isPreview: boolean;
  status: 'sent' | 'not_sent' | 'failed' | string;
  scPageUrl: string | null;
  hasSession: boolean;
}): FooterAction;
```

Aturan `runSegments`: `total <= 0` atau tidak hingga menghasilkan semua 0. Selain itu tiap nilai `max(0, v) / total * 100`; bila jumlah melebihi 100 (data tidak konsisten), segmen dipotong berurutan pass, fail, blocked agar jumlahnya 100. `scPageUrl` dianggap ada bila `trim() !== ''`.

### utils/projectActions.ts (baru, murni) — Requirement 74, 75

```ts
import type { ProjectStatus } from '../types/scenario';
import type { ShareRole } from './shareProject';

export type ContinueMode = 'run' | 'editor' | 'actions';
export function continueButtonMode(step: 'run' | 'editor' | null, hasContinue: boolean): ContinueMode;

export type ActionState = { enabled: boolean; subKey: string; vars?: Record<string, string | number> };
export type ProjectActionStates = { done: ActionState; preview: ActionState; share: ActionState };

export function projectActionStates(input: {
  status: ProjectStatus;
  testCaseCount: number;
  shareRole: ShareRole;
  hasSession: boolean;
  shareCode: string | null;
}): ProjectActionStates;
```

| Aksi | Aktif bila | subKey aktif | subKey nonaktif |
|---|---|---|---|
| done | `status === 'Approved'` | `pd.actions.done.sub` | `pd.actions.done.disabled` |
| preview | `testCaseCount > 0` | `pd.actions.preview.sub` | `pd.actions.preview.disabled` |
| share | `shareRole === 'creator' && hasSession` | `pd.actions.share.sub` (`vars: { code }`) bila `shareCode` tidak kosong, selain itu `pd.actions.share.subNoCode` | `sc.share.creatorOnly` (linked), `sc.share.disabledHint` (none), `hist.noSession` (creator tanpa session) |

Nama tipe peran mengikuti ekspor yang ada di `utils/shareProject.ts` (bila belum ada tipe ekspor, gunakan `ReturnType<typeof shareRoleOf>`).

### utils/collaborators.ts (diubah) — Requirement 77

```ts
/** Huruf pertama kata pertama dan terakhir (huruf besar); satu kata = satu huruf; kosong = '?'. */
export function collabInitials(name: string | null | undefined): string;
```

Kata dipisah spasi (`/\s+/`) setelah trim. Huruf diambil dengan `Array.from(word)[0]` agar aman untuk karakter non-BMP, lalu `toLocaleUpperCase()`.

### hooks/useShareProject.ts (baru) — Requirement 78

```ts
export type UseShareProjectInput = {
  projectId: string;
  title: string;
  scPageUrl: string | null | undefined;
  session: Session | null;
  displayName?: string;
};
export type ShareBusy = 'share' | 'copy' | 'rotate' | null;
export function useShareProject(input: UseShareProjectInput): {
  role: ShareRole;
  canShare: boolean;          // role === 'creator'
  enabled: boolean;           // canShare && session !== null
  currentCode: string | null; // project.shareCode
  busy: ShareBusy;
  share: () => Promise<void>;
  copyLink: () => Promise<void>;
  askRotate: () => void;
  dialog: React.ReactNode;    // dari useConfirmDialog
};
```

Isi dipindah apa adanya dari `ShareProjectButton`: `mountedRef`, `busyRef`, `run(kind, action)`, `showFailure`, `share` (`prepareShareLink(projectId, session as Session, displayName)` → `buildShareMessage({ title, link: out.link, code: out.code, locale: lang })` → `Share.share({ message })`), `copyLink` (`copyText(out.link)`), `rotate` (`rotateShareLink(projectId, session as Session, displayName)`), `askRotate` (`confirm({ ..., tone: 'danger', onConfirm: () => void rotate() })`). Selama task 71 sampai 75, `ShareProjectButton` memakai hook ini dengan render yang sama; di task 76 berkas tombol dihapus.

### components/project/RunSummaryCard.tsx (baru) — Requirement 73

```ts
type Props = {
  progress: Pick<ProjectProgress, 'pass' | 'fail' | 'blocked' | 'total' | 'notRecorded'>;
  run: ProjectRun;
  isPreview?: boolean;
  scPageUrl: string | null;
  session: Session | null;
};
```

- `Card` dengan: progress bar bertumpuk (`View` track tinggi 6, `borderRadius` penuh, latar `c.line`, `overflow: 'hidden'`, `flexDirection: 'row'`; anak `View` lebar `${seg.pass}%` `c.ok`, `${seg.fail}%` `c.danger`, `${seg.blocked}%` `c.warn`; `accessibilityRole="progressbar"`, `accessibilityValue={{ min: 0, max: 100, now: pct }}`, label `pd.summary.a11y`).
- Grid lima kolom (`flexDirection: 'row'`, tiap kolom `flex: 1`, `alignItems: 'center'`): angka `Txt variant="h2"` dan label `Txt variant="sub"` dengan warna kolom (Pass `c.ok`, Fail `c.danger`, Blocked `c.warn`, Not yet `c.ink3`, Total `c.ink`). Urutan kunci: `result.Pass`, `result.Fail`, `result.Blocked`, `dash.statNotYet`, `hist.total`.
- `Divider`, lalu footer baris: kiri `Txt variant="sub"` `t('pd.summary.executed', { n: pct })`; kanan aksi `runFooterAction({ isPreview, status: run.confluence.status, scPageUrl, hasSession: session !== null })`:
  - `openScPage`: `TextButton` (tone brand) `t('pd.summary.viewConfluence')` → `openLink(scPageUrl)`.
  - `openRun`: `TextButton` `t('hist.open')` → `openLink(run.confluence.pageUrl)`.
  - `send` / `resend`: `Button size="sm"` `hist.send` / `hist.resend`, `loading={busy}`, memanggil `publishRun(run.id, session)` / `retryPublish(run.id, session)`.
  - `noSession`: `Txt variant="small"` `hist.noSession`.
- Pesan (`hist.openLinkFailed` lokal atau `tm(outcome.message)`), dan `ErrorText` untuk `run.confluence.lastError` dipindah dari RunCard. `send` keluar awal bila `!session || isPreview`.
- Tanpa literal 'Not yet', tanpa hex.

### components/project/RunTcList.tsx (baru) — Requirement 73

```ts
type Props = {
  run: ProjectRun;
  testCaseById: Map<string, ScenarioTestCase>;
  onOpenEvidence: (item: EvidenceItem) => void;
  resultOf: (testCaseId: string) => RunResult | null;
  evidenceOf: (testCaseId: string) => EvidenceItem[];
  jiraTestKeyOf: (testCaseId: string) => string | null;
  syncMarkersOf?: (testCaseId: string) => TcSyncMarker[];
};
```

`const [openId, setOpenId] = useState<string | null>(null);`, `setOpenId((prev) => toggleOpenId(prev, id))`, lalu `run.results.map` ke `TcDropdown` dengan `expanded={openId === r.scenarioTestCaseId}` dan `jiraTestKey={jiraTestKeyOf(r.scenarioTestCaseId)}`. Dibungkus `View` dengan `gap` kecil, tanpa Card.

### components/project/ContinueSplitButton.tsx (baru) — Requirement 74

```ts
type Props = { label: string; onMain: () => void; onMore: () => void; moreA11y: string };
```

`View` baris (`flexDirection: 'row'`, `borderRadius: radius.lg`, `overflow: 'hidden'`, `minHeight: 48`): `Pressable` utama `flex: 1`, latar `c.brand` (ditekan `c.brandPress`), teks `Txt variant="rowTitle"` warna `c.onBrand` di tengah; garis `width: 1` warna `c.onBrand` dengan opacity rendah (memakai `c.brandPress` untuk pemisah); `Pressable` panah lebar 56 latar `c.brandPress`, ikon `Ionicons caret-down` ukuran 14 `c.onBrand`, `accessibilityLabel={moreA11y}`. Bayangan ringan opsional lewat `elevation` saja.

Di Detail:

```ts
const mode = continueButtonMode(continueStep, onContinue !== undefined);
const continueLabel = t(mode === 'run' ? 'sc.draft.continueTesting' : mode === 'editor' ? 'sc.draft.continue' : 'pd.continue.view');
const onMain = () => {
  if (mode === 'actions' || continueStep === null || !onContinue) setActionsOpen(true);
  else onContinue(projectId, continueStep);
};
```

### components/project/ProjectActionsSheet.tsx (baru) — Requirement 75

```ts
type Props = {
  visible: boolean;
  onClose: () => void;
  states: ProjectActionStates;
  onDone: () => void;
  onPreview: () => void;
  onShare: () => void;
};
```

- `<FilterSheetFrame visible={visible} title={t('pd.actions.title')} closeA11y={t('pd.actions.close')} onClose={onClose}>`.
- Tiga `ActionRow` (lokal di berkas): `Pressable` dengan `borderWidth: 1`, `borderColor: c.line`, `borderRadius: radius.xl`, `padding: 14`, `minHeight: 64`, `flexDirection: 'row'`, `gap: 14`; kotak ikon 40×40 `radius.md` latar `c.brandTint` ikon `c.brand`; teks judul `rowTitle` dan subjudul `sub` (`t(state.subKey, state.vars)`). Nonaktif: `opacity: 0.5`, `disabled`, `accessibilityState={{ disabled: true }}`.
- Pilih aksi: `const pick = (fn: () => void) => () => { onClose(); fn(); };`.

Di Detail: state `actionsOpen` (dideklarasikan sebelum return bersyarat). Sheet dirender di luar `Content`. Back sistem ditangani `FilterSheetFrame` (BackGuard).

```ts
const actionStates = projectActionStates({
  status: project.status,
  testCaseCount: testCases.length,
  shareRole: shareTools.role,
  hasSession: session !== null,
  shareCode: shareTools.currentCode,
});
```

### Konfirmasi Mark as done — Requirement 75.9 sampai 75.11

Detail:

```ts
const { confirm: confirmComplete, dialog: completeDialog } = useConfirmDialog();
...
if (allRecordedPassOrFail(progress)) { finish(); return; }
confirmComplete({
  title: t('ws.complete.title'),
  message: t('ws.complete.partial', { n: progress.total - progress.pass - progress.fail }),
  confirmLabel: t('ws.complete.button'),
  cancelLabel: t('common.cancel'),
  onConfirm: finish,
});
```

Continue Testing memakai pola sama di `finishRun` dengan `onConfirm: doComplete`; `{completeDialog}` dirender. Impor `Alert` dihapus dari kedua berkas (bila `Linking` dan lainnya tetap dipakai, hanya `Alert` yang dihapus dari impor `react-native`).

### Section Jira — Requirement 76

#### components/ProjectJiraTaskRow.tsx (diubah, props sama)

- `Card` baris (`flexDirection: 'row'`, `alignItems: 'center'`, `gap: 10`): `Txt variant="sub"` `t('pd.jira.task')`, chip (`paddingHorizontal: 10`, `paddingVertical: 4`, `borderRadius: radius.md`, latar `c.brandTint`) berisi `Txt variant="mono" selectable` warna `c.brand` tebal, atau `Txt` `–` bila tanpa key; `View flex: 1`; tombol ikon.
- Tombol ikon (`SquareIconButton` lokal atau komponen bersama di `components/project/SquareIconButton.tsx`): `Pressable` 40×40, `hitSlop` agar minimal 44, `borderWidth: 1`, `borderColor: c.line`, `borderRadius: radius.md`, ikon 18 `c.ink2`, `accessibilityRole="button"`, prop `disabled`.
- Key ada: `pencil` (`pd.jira.edit.a11y`) → `onEdit`, `open-outline` (`pd.jira.open.a11y`) → `onOpen(key)`. Tanpa key: `add` (`hist.project.jiraTask.add`) → `onEdit`.
- Judul task (`Txt variant="sub" numberOfLines={1}`) di bawah baris bila ada.
- Kunci `hist.project.jiraTask.label`, `.edit`, `.open`, `.empty` dicari dan dihapus bila tidak dipakai lagi.

#### components/project/ProjectJiraSection.tsx (baru)

```ts
type Props = {
  taskKey: string | null;
  taskTitle: string | null;
  onEdit: () => void;
  onOpen: (key: string) => void;
  testSet: { row: JiraTestSetRowState; key: string | null } | null; // null = tidak dirender
  onCopyTestSet: (url: string) => void;
  onOpenTestSet: (url: string) => void;
  onCreateTestSet: () => void;
  creating: boolean;
  createDisabled: boolean;
};
```

`View gap: 10` berisi `<ProjectJiraTaskRow ... />` lalu `JiraTestSetRow` (lokal) bila `testSet !== null`: kind `link` → `Card` baris dengan `pd.jira.testSet`, chip key, `copy-outline` (`pd.jira.copy.a11y`), `open-outline` (`pd.jira.open.a11y`); selain itu `Card` dengan `Txt variant="sub"` status (`sc.run.jiraNotCreated` / `sc.run.jiraNoEpic`) dan `Button variant="secondary" size="sm" icon="cloud-upload-outline"` `sc.run.jiraCreate` bila `row.showCreateButton`.

Di Detail:

```ts
const jiraRow = jiraTestSetRowState(project, testCases);
const testSet = showJiraTestSetRow(project)
  ? { row: jiraRow, key: project.jiraTestSetKey ?? keyFromUrl(jiraRow.url) }
  : null;
```

`keyFromUrl` boleh ditaruh di `utils/projectSummary.ts` atau lokal (segmen terakhir URL setelah `/browse/`). Handler `createJiraTests` dipindah dari Continue Testing (ref `jiraSyncingRef`, state `jiraSyncing`, `mountedRef`, cabang snackbar sama). `copyTestSet` memakai `copyText(url)` dengan `sc.run.linkCopied` / `sc.run.copyFailed`; `openTestSet` memakai `Linking.openURL(url)` dengan `hist.openLinkFailed`. Detail tidak mengimpor `testSetLinkFor` atau `openJiraTest`.

### components/CollaboratorList.tsx (diubah) — Requirement 77

```ts
export type CollaboratorShareTools = { code: string | null; onCopy: () => void; onRotate: () => void; busy: boolean };
type Props = { projectId: string; shareTools?: CollaboratorShareTools };
```

- `const [expanded, setExpanded] = useState(true);`
- Header baris: `Pressable` toggle (flex 1) berisi ikon `people` `c.brand`, `Txt variant="rowTitle"` `t('collab.header', { n: summary.count })`. Bila `shareTools`: pil (`borderWidth: 1`, `borderColor: c.line`, `borderRadius: radius.md`, baris) berisi kode `Txt variant="mono"` `c.brand` (bila ada), `Pressable` ikon `copy-outline` (`collab.code.copy`) dan `refresh-outline` (`collab.code.rotate`), `disabled={shareTools.busy}`. Lalu `Pressable` chevron (bagian dari toggle).
- Baris anggota: avatar 40×40 lingkaran `c.brandTint`, teks `collabInitials(row.name)` `c.brand` tebal; kolom: baris nama `rowTitle` + `Tag` peran; baris kedua `` `${t('collab.pn', { pn })} • ${t('collab.editedLine', { time, n })}` `` bila `editState === 'edited'`, `` `${t('collab.pn', { pn })} • ${t('collab.noEdits')}` `` bila `none`, dan hanya `collab.pn` bila `unknown`. Baris Others memakai ikon/inisial `?` dan `collab.othersHint`.
- Footer `collab.lastEditor` / `collab.lastEditorAt` tetap.
- Kunci `collab.joined`, `collab.lastEdit`, `collab.edits.one`, `collab.edits.many` dihapus bila tidak dipakai lagi di `src`; `editCountKey` dihapus bila tidak dipakai (tesnya diganti asersi `collab.editedLine`).

Di Detail:

```ts
const share = useShareProject({ projectId, title: project?.title ?? '', scPageUrl: project?.scPage?.pageUrl, session });
...
<CollaboratorList
  projectId={projectId}
  shareTools={share.canShare ? { code: share.currentCode, onCopy: () => void share.copyLink(), onRotate: share.askRotate, busy: share.busy !== null } : undefined}
/>
```

Hook dipanggil sebelum return bersyarat (aturan hook). `{share.dialog}` dirender di luar `Content`.

### screens/scenario/ScenarioRunScreen.tsx (diubah) — Requirement 79

- Hapus `CoachTarget run.link` dan `Card` lama. Ganti dengan:

```tsx
{!hasScPage ? (
  <Card>
    <Field label={t('sc.confluence.linkLabel')}>
      <Input value={linkUrl} onChangeText={setFolderUrl} editable={!sendBlocked} ... />
    </Field>
    {folderError ? <Notice text={tm(folderError)} tone="danger" icon="alert-circle-outline" /> : null}
  </Card>
) : null}
```

- Hapus `openScPage`, `copyLink`, `openTestSet`, `createJiraTests`, `jiraRow`, `showJiraRow`, `jiraSyncing`, `jiraSyncingRef`, `jiraFieldValue`, impor `CopyLinkButton`, `ShareProjectButton`, `CollaboratorList`, `jiraTestSetRowState`, `showJiraTestSetRow`, `canShowCopyIcon`, `copyText`, dan `syncJiraTestsForProjectNow` bila tidak dipakai lagi.
- `finishRun` memakai `useConfirmDialog` (lihat di atas).
- Gaya `fieldRow` / `fieldInput` dihapus bila tidak dipakai.

### Coachmark — Requirement 80

`constants/coachSteps.ts` (str_replace):

```ts
projectDetail: [
  { id: 'screen.projectDetail.summary', targetId: 'pd.summary', titleKey: 'coach.screen.projectDetail.summary.title', bodyKey: 'coach.screen.projectDetail.summary.body' },
  { id: 'screen.projectDetail.continue', targetId: 'pd.continue', ... },
  { id: 'screen.projectDetail.jira', targetId: 'pd.jira', ... },
  { id: 'screen.projectDetail.2', targetId: 'pd.collab', scroll: true, ... },
  { id: 'screen.projectDetail.3', targetId: 'pd.delete', scroll: true, ... },
],
run: [ progress, tc (scroll), sendAll (scroll) ],
```

Bentuk objek langkah mengikuti struktur yang ada (nama field persis seperti di berkas). `utils/coachmark.ts`: `SCREEN_TOUR_VERSIONS = { projectDetail: 3, newProject: 2, run: 2 }` dengan komentar Phase 13. `i18n/locales/coachmark.ts`: teks baru id/en, kunci `preview`, `1` (share), dan `run.2` (link) dihapus bila tidak dipakai lagi.

Teks langkah baru:

| Langkah | id judul / isi | en judul / isi |
|---|---|---|
| pd.summary | Ringkasan hasil / Lihat progres Pass, Fail, Blocked, dan yang belum dinilai. Ketuk "Lihat di Confluence" untuk membuka SC Page. | Result summary / See Pass, Fail, Blocked, and not yet tested progress. Tap "View in Confluence" to open the SC Page. |
| pd.continue | Lanjutkan pengujian / Ketuk tombol untuk lanjut testing. Ketuk panah untuk Mark as done, Preview SC Page, dan Share Project & Code. | Continue testing / Tap the button to keep testing. Tap the arrow for Mark as done, Preview SC Page, and Share Project & Code. |
| pd.jira | Jira / Ubah atau buka Jira Task, dan salin, buka, atau buat Jira Test Set. | Jira / Edit or open the Jira Task, and copy, open, or create the Jira Test Set. |

Langkah `pd.collab` dan `pd.delete` mempertahankan kuncinya; isi `pd.collab` diperbarui agar menyebut kode share, salin, dan buat kode baru. Langkah `run.progress` dan `run.tc` teksnya disesuaikan bila menyebut card link.

### i18n

#### i18n/locales/projectDetail.ts (baru, prefiks `pd.`)

| Kunci | id | en |
|---|---|---|
| `pd.summary.executed` | {n}% dieksekusi | {n}% executed |
| `pd.summary.viewConfluence` | Lihat di Confluence ↗ | View in Confluence ↗ |
| `pd.summary.a11y` | Progres hasil pengujian | Test result progress |
| `pd.continue.view` | Lihat aksi | View actions |
| `pd.continue.more` | Aksi proyek lainnya | More project actions |
| `pd.actions.title` | Aksi Proyek | Project Actions |
| `pd.actions.close` | Tutup | Close |
| `pd.actions.done.sub` | Tandai pengujian selesai | Mark testing as finished |
| `pd.actions.done.disabled` | Hanya untuk project In Progress | Only for In Progress projects |
| `pd.actions.preview.sub` | Lihat draf laporan Confluence | See the Confluence report draft |
| `pd.actions.preview.disabled` | Belum ada test case | No test cases yet |
| `pd.actions.share.title` | Share Project & Code | Share Project & Code |
| `pd.actions.share.sub` | Bagikan kode {code} ke kolaborator | Share code {code} with collaborators |
| `pd.actions.share.subNoCode` | Bagikan link dan kode ke kolaborator | Share the link and code with collaborators |
| `pd.jira.task` | Jira: | Jira: |
| `pd.jira.testSet` | Test Set: | Test Set: |
| `pd.jira.edit.a11y` | Ubah Jira Task | Edit Jira Task |
| `pd.jira.open.a11y` | Buka di Jira | Open in Jira |
| `pd.jira.copy.a11y` | Salin link Test Set | Copy Test Set link |

Didaftarkan di `i18n/locales/index.ts` (import dan tabel). Komentar kepala menyebut prefiks `pd.`.

#### i18n/locales/collab.ts (diubah)

| Kunci | id | en |
|---|---|---|
| `collab.editedLine` | Edit SC Page: {time} ({n}x) | Edited SC Page: {time} ({n}x) |
| `collab.code.copy` | Salin link kode | Copy code link |
| `collab.code.rotate` | Buat kode baru | Create new code |

#### Kunci yang kemungkinan dihapus (dicari dulu di seluruh `src`)

`sc.run.openScPage`, `sc.run.jiraRow`, `sc.run.openTestSet`, `sc.share.button`, `sc.share.preparing`, `sc.share.currentCode`, `sc.share.newCode` (label tombol; `sc.share.newCode.*` dialog tetap), `sc.run.copyLink` (bila CopyLinkButton tidak dipakai lagi dengan label ini), `collab.joined`, `collab.lastEdit`, `collab.edits.one`, `collab.edits.many`, `hist.project.jiraTask.label`, `.edit`, `.open`, `.empty`, `hist.scPage.open`, dan kunci coach lama. Tes yang mengasersi keberadaan kunci yang dihapus diganti asersi ketiadaan.

## Data Models

Tidak ada perubahan model atau store. `ProjectRun`, `ScenarioProject`, `ProjectProgress`, dan `JiraTestSetRowState` dipakai apa adanya.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Rentang Persen_Eksekusi

*For any* `pass`, `fail`, `blocked`, `total` acak (bilangan bulat, negatif, nol, besar, `NaN`, `Infinity`), `executedPercent` menghasilkan bilangan bulat 0 sampai 100; bila `total > 0` dan semua nilai bilangan bulat tidak negatif dengan `pass + fail + blocked <= total`, hasilnya sama dengan `Math.round((pass + fail + blocked) / total * 100)`; bila `total <= 0` atau tidak hingga, hasilnya 0.

**Validates: Requirements 73.5**

### Property 2: Segmen progress valid

*For any* masukan acak seperti Property 1, `runSegments` menghasilkan tiga nilai hingga yang masing-masing `>= 0` dan jumlahnya `<= 100 + 1e-9`; bila masukan konsisten (`total > 0`, nilai tidak negatif, jumlah `<= total`), setiap segmen sama dengan `v / total * 100`.

**Validates: Requirements 73.2, 73.6**

### Property 3: Status_Aksi sesuai aturan

*For any* `status` acak dari `Draft`, `Approved`, `Completed`, `testCaseCount` acak, `shareRole` acak dari `creator`, `linked`, `none`, `hasSession` acak, dan `shareCode` acak (null, kosong, angka), `projectActionStates` memenuhi: `done.enabled === (status === 'Approved')`, `preview.enabled === (testCaseCount > 0)`, `share.enabled === (shareRole === 'creator' && hasSession)`, dan `subKey` setiap aksi sama dengan kunci di tabel aturan (kunci alasan saat nonaktif, `vars.code` saat `pd.actions.share.sub`).

**Validates: Requirements 75.4, 75.5, 75.6**

## Error Handling

- Membuka link gagal: `hist.openLinkFailed` (kartu ringkasan sebagai teks di kartu; Section_Jira lewat snackbar).
- Salin gagal: snackbar `sc.run.copyFailed`.
- Sinkronisasi Jira gagal: snackbar `sc.jira.syncFailed` dengan pesan; peringatan SC Page lewat `sc.jira.scPageWarning`.
- Share, salin link berkode, dan buat kode baru gagal: snackbar lewat `shareFailureKey` / `sc.share.err.generic` / `sc.share.failed` (perilaku lama).
- Mark as done gagal (`markProjectCompleted` tidak ok): haptic error, tanpa snackbar (perilaku lama).
- Aksi nonaktif tidak dapat ditekan, jadi tidak ada galat tambahan.

## Testing Strategy

- **Tes properti** (fast-check, minimal 100 iterasi, tag `Feature: phase13-finalized-project, Property N: <judul>`): Property 1 dan 2 di `utils/__tests__/projectSummary.test.ts`, Property 3 di `utils/__tests__/projectActions.test.ts`.
- **Tes contoh**: tabel `runFooterAction`, `continueButtonMode`, `collabInitials` (`'Muhammad Raihan Alfirzie'` → `'MA'`, `'budi'` → `'B'`, `'  '` → `'?'`, `null` → `'?'`), `keyFromUrl` bila dibuat.
- **Tes_Sumber**: komponen baru (`runSummaryCard`, `runTcList`, `continueSplitButton`, `projectActionsSheet`, `projectJiraSection`), hook (`useShareProject`), wiring Detail (urutan blok, CoachTarget, tanpa `Alert`), wiring Continue Testing (card lama hilang, Field_Folder dijaga `!hasScPage`, `prepareUpload(linkUrl)` tetap), parity i18n `pd.` dan `collab.`, coachmark (target, jumlah langkah, versi).
- Tes lama yang mengunci tata letak lama diperbarui dengan asersi setara di task yang mengubah kodenya.
- Akhir: `tsc --noEmit` dan jest penuh.
