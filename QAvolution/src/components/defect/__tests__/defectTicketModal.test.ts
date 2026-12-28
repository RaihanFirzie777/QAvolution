// Phase 10 (task 35.3, Requirement 36, 37, 30, 31, 24, 23): tes sumber untuk DefectTicketModal berbasis draft
// (pola tes komponen yang ada). Logika murni diuji di utils/__tests__/defectDraftFlow.test.ts.
import * as fs from 'fs';
import * as path from 'path';
import { DICT } from '../../../i18n/locales';
import draftLocale from '../../../i18n/locales/defectDraft';
import ticket from '../../../i18n/locales/defectTicket';

const SRC = path.resolve(__dirname, '..', '..', '..');
const read = (rel: string) => fs.readFileSync(path.join(SRC, rel), 'utf8');
const src = read('components/defect/DefectTicketModal.tsx');
const draftPage = read('components/defect/DefectDraftPage.tsx');
const resultPage = read('components/defect/DefectResultPage.tsx');
const all = `${src}\n${draftPage}\n${resultPage}`;

describe('DefectTicketModal (draft flow)', () => {
  it('every defect.* key literal used exists in id and en', () => {
    const used = new Set([...all.matchAll(/'(defect\.[A-Za-z0-9_.-]+)'/g)].map((m) => m[1]));
    expect(used.size).toBeGreaterThan(20);
    for (const k of used) {
      expect([k, DICT.id[k]]).toEqual([k, expect.any(String)]);
      expect([k, DICT.en[k]]).toEqual([k, expect.any(String)]);
    }
  });

  it('ticket and draft locales have identical id and en keys and the right prefixes', () => {
    expect(Object.keys(ticket.id).sort()).toEqual(Object.keys(ticket.en).sort());
    expect(Object.keys(draftLocale.id).sort()).toEqual(Object.keys(draftLocale.en).sort());
    for (const k of Object.keys(ticket.id)) expect(k.startsWith('defect.ticket.')).toBe(true);
    for (const k of Object.keys(draftLocale.id)) expect(k.startsWith('defect.draft.')).toBe(true);
  });

  it('keeps the props and the default export, and supports entry, initialTask, initialDrafts, initialSkipped', () => {
    expect(src).toMatch(/export default function DefectTicketModal\(/);
    expect(src).toMatch(/entry\?: 'manual' \| 'generate'/);
    expect(src).toMatch(/initialTask\?: DefectTicketTask \| null/);
    expect(src).toMatch(/initialDrafts\?: TicketDraftItem\[\]/);
    expect(src).toMatch(/initialSkipped\?: number/);
    expect(src).toMatch(/onClose: \(created: boolean\) => void/);
    expect(src).toMatch(/setDrafts\(initialDrafts \?\? \[\]\)/);
    expect(src).toMatch(/setTask\(initialTask \?\? null\)/);
    expect(src).toMatch(/setSkipped\(initialSkipped \?\? 0\)/);
  });

  it('draft page: Jira Task Link + Check, Add Defect Ticket, table, Create Ticket Jira, then Cancel (Req 36)', () => {
    const order = [
      "defect.ticket.sit.label",
      "defect.ticket.sit.check",
      "defect.draft.addTicket",
      '<DraftTicketTable',
      "defect.draft.createAll",
      "defect.draft.cancel",
    ].map((s) => draftPage.indexOf(s));
    for (const p of order) expect(p).toBeGreaterThan(0);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(draftPage).toMatch(/icon="add-circle-outline"/);
    expect(draftPage).toMatch(/<CopyLinkButton/);
    expect(draftPage).toMatch(/defect\.draft\.skipped/);
    expect(draftPage).toMatch(/tone="warn"/);
    expect(draftPage).toMatch(/defect\.draft\.failed|failureText/);
    expect(draftPage).toMatch(/actionsDisabled=\{p\.busy\}/);
  });

  it('reuses the draft components and pure rules', () => {
    expect(src).toMatch(/<DraftTicketFormModal/);
    expect(src).toMatch(/mode="add"/);
    expect(src).toMatch(/mode="edit"/);
    expect(src).toMatch(/<DraftTicketViewModal/);
    expect(src).toMatch(/confirm\(draftDeleteConfirmSpec\(item\.summary, t,/);
    expect(src).toMatch(/addDraft\(d, item\)/);
    expect(src).toMatch(/updateDraft\(d, item\.id, item\)/);
    expect(src).toMatch(/removeDraft\(d, item\.id\)/);
    expect(src).toMatch(/canCreateAll\(drafts, \{/);
    expect(src).toMatch(/canAddDraft\(\{ taskVerified, busy \}\)/);
    expect(src).toMatch(/taskLocked\(\{ draftCount: drafts\.length, createdCount: ticketSession\.keys\.length, taskVerified \}\)/);
    expect(src).toMatch(/incompleteCount\(drafts\)/);
    expect(src).toMatch(/priorityDefault = defaultPriorityName\(priorityChoices\(config\?\.priorityNames\)\)/);
    expect(src).toMatch(/assigneeClient=\{assigneeClient\}/);
  });

  it('validates the Jira Task with getIssue and decideSitLookup, and a change cancels the verification', () => {
    expect(src).toMatch(/parseJiraIssueKey\(input\)/);
    // Phase 12 (task 51.3): PAT, getIssue, dan decideSitLookup dipindah ke utils/jiraTaskCheck (dipakai bersama).
    expect(src).toMatch(/checkJiraTask\(input, \{ loadPat: loadPatFn, client: makeClient \}\)/);
    const taskCheck = read('utils/jiraTaskCheck.ts');
    expect(taskCheck).toMatch(/deps\.client\(\)\.getIssue\(key\)/);
    expect(taskCheck).toMatch(/decideSitLookup\(result, key\)/);
    const change = src.slice(src.indexOf('const changeTaskInput'), src.indexOf('/** Verifikasi Jira Task'));
    expect(change).toMatch(/checkTokenRef\.current \+= 1/);
    expect(change).toMatch(/setTask\(null\)/);
  });

  it('creates drafts in sequence with createDefectIssue and stops at the first error (Req 37.2 to 37.4)', () => {
    const create = src.slice(src.indexOf('const createAll'), src.indexOf('/** "Coba unggah lagi"'));
    expect(create).toMatch(/for \(let i = 0; i < snapshot\.length; i \+= 1\)/);
    expect(create).toMatch(/draftToForm\(draft, jiraTask\)/);
    expect(create).toMatch(/buildTicketRequest\(form, discovered\)/);
    expect(create).toMatch(/client\.createDefectIssue\(/);
    expect(create).toMatch(/if \(!created\.ok\)[\s\S]*?break;/);
    expect(create).toMatch(/ticketFailureMessage\(created\.error, created\.message\)/);
    expect(create).toMatch(/sendAttachments\(attachmentSender\(client, issueKey, port\), items\)/);
    expect(create).toMatch(/buildOutcome\(issueKey, uploads\)/);
    expect(create).toMatch(/addSessionKey\(s, jiraTask\.key, issueKey\)/);
    expect(create).toMatch(/attachTicketToGroup\(/);
    expect(create).toMatch(/saveDefectGroup\(group\)/);
    expect(create).toMatch(/nextDraftsAfterRun\(cur, results\)/);
    expect(create).toMatch(/setProgress\(\{ n: i \+ 1, total: snapshot\.length \}\)/);
    expect(src).toMatch(/batchProgressText\(progress\.n, progress\.total, t\)/);
    // Hanya draft sisa yang diproses lagi: snapshot dibaca dari state draft saat ini.
    expect(create).toMatch(/const snapshot = draftsRef\.current/);
    expect(create).not.toMatch(/\.\.\.emptyTicketForm|canSubmitTicket/);
  });

  it('downloads sheet attachments when sending; failures only count as failed attachments', () => {
    expect(src).toMatch(/isDownloadableUrl\(file\.uri\)/);
    expect(src).toMatch(/isUsableDownload\(downloaded\)/);
    expect(src).toMatch(/expoScreenshotDownloadPort/);
    expect(src).toMatch(/port\.remove\(downloaded\.uri\)/);
    expect(src).toMatch(/addAttachment\(/);
  });

  it('locks controls and marks the operation busy while running (Req 37.7)', () => {
    expect(src).toMatch(/setOperationBusy\(DEFECT_TICKET_BUSY_NAME, true\)/);
    expect(src).toMatch(/setOperationBusy\(DEFECT_TICKET_BUSY_NAME, false\)/);
    expect(src).toMatch(/const busy = visible && \(submitting \|\| retrying \|\| generateBusy\)/);
    expect(src).toMatch(/onBack=\{busy \? undefined : handleBack\}/);
    expect(draftPage).toMatch(/disabled=\{p\.busy\}/);
  });

  it('cancel on the draft page always asks for confirmation unless busy, and re-registers the back guard (Req 36.7)', () => {
    const back = src.slice(src.indexOf('const handleBack'), src.indexOf('const changeTaskInput'));
    expect(back).toMatch(/cancelAction\(\{ busy: isBusy \}\) === 'confirm'/);
    for (const k of ['title', 'body', 'stay', 'confirm']) expect(back).toContain(`defect.draft.cancelConfirm.${k}`);
    expect(back).toMatch(/cancelLabel: t\('defect\.draft\.cancelConfirm\.stay'\)/);
    expect(back).toMatch(/confirmLabel: t\('defect\.draft\.cancelConfirm\.confirm'\)/);
    expect(back).toMatch(/tone: 'danger'/);
    expect(back).toMatch(/setDrafts\(\[\]\);\s*close\(\);/);
    expect(back).toMatch(/setGuardKey\(\(k\) => k \+ 1\);/);
    expect(src).toMatch(/onCancel=\{handleBack\}/);
    expect(src).toMatch(/onRequestClose=\{handleBack\}/);
    expect(src).toMatch(/<BackGuard key=\{guardKey\} onBack=\{handleBack\}/);
    expect(src).toMatch(/useBackClosable\(true,/);
    // onClose membawa created = ada tiket yang pernah dibuat
    expect(src).toMatch(/onClose\(createdRef\.current\)/);
  });

  it('result page: green toast, Jira Task Link field with copy icon, View Jira Task, session table, Add More, Done', () => {
    expect(src).toMatch(/useModalToast\(\)/);
    expect(src).toMatch(/showToast\(t\('defect\.draft\.created\.toast', \{ n: createdToastCount\(runCreatedRef\.current\) \}\)\)/);
    expect(src).toMatch(/<\/KeyboardAvoidingView>\s*\{toast\}\s*<\/ModalFrame>/);
    expect(src).toMatch(/task !== null\s*\? task\.title\.trim\(\) \|\| task\.key\s*: t\('defect\.ticket\.title'\)/);
    const order = [
      "defect.ticket.taskLink.label",
      "defect.ticket.viewTask",
      "defect.ticket.attachFailed",
      '<TicketActionHost',
      '<DefectIssueTable',
      "title={t('defect.ticket.createdList')}",
      "defect.draft.addMore",
      "defect.ticket.done",
    ].map((s) => resultPage.indexOf(s));
    for (const p of order) expect(p).toBeGreaterThan(0);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(resultPage).toMatch(/<Input\s+value=\{url\}\s+editable=\{false\}/);
    expect(resultPage).toMatch(/canShowCopyIcon\(url\)/);
    expect(resultPage).toMatch(/<CopyLinkButton label=\{t\('defect\.ticket\.copyLink'\)\} onPress=\{onCopyLink\} \/>/);
    expect(resultPage).toMatch(/showProject=\{false\}/);
    expect(resultPage).toMatch(/patSaved/);
    expect(resultPage).toMatch(/notify=\{notify\}/);
    expect(resultPage).toMatch(/onChanged=\{onTableChanged\}/);
    expect(resultPage).toMatch(/onDeleted=\{onTicketDeleted\}/);
    expect(resultPage).toMatch(/onAction=\{api\.onAction\}/);
    expect(resultPage).toMatch(/onPress=\{onDone\}/);
    expect(src).toMatch(/showToast\(t\('defect\.ticket\.linkCopied'\)\)/);
    expect(src).toMatch(/defect\.ticket\.copyFailed|copyError/);
    // Satu-satunya Linking.openURL ada di tombol View Jira Task.
    expect(all.match(/Linking\.openURL/g)?.length).toBe(1);
    expect(src).toMatch(/Linking\.openURL\(jiraBrowseUrl\(taskKey\)\)/);
  });

  it('loads the session list with searchIssues and buildSessionJql, and keeps session keys per Jira Task', () => {
    expect(src).toMatch(/buildSessionJql\(sessionKeys\)/);
    expect(src).toMatch(/sessionClient\.searchIssues\(\{ jql, startAt, maxResults \}\)/);
    expect(src).toMatch(/removeSessionKey\(s, key\)/);
    // Sesi dibuang tiap modal dibuka atau ditutup; Add More tidak menyentuhnya.
    expect(src).toMatch(/setSeenVisible\(visible\);\s*setTicketSession\(emptySession\(\)\)/);
    const more = src.slice(src.indexOf('const addMore'), src.indexOf('/** Satu-satunya tautan'));
    expect(more).not.toMatch(/setTicketSession|setDrafts|setTask\(/);
    expect(more).toMatch(/setStep\('draft'\)/);
  });

  it('back on the result page asks for confirmation; Done closes without a dialog; busy ignores back (Req 31)', () => {
    expect(src).toMatch(/hostBusyRef\.current = b/);
    expect(src).toMatch(/const isBusy = busyRef\.current \|\| \(onResult && hostBusyRef\.current\)/);
    expect(src).toMatch(/resultBackAction\(\{ hasResult: onResult, busy: isBusy \}\)/);
    const back = src.slice(src.indexOf('const handleBack'), src.indexOf('const changeTaskInput'));
    expect(back).toMatch(/decision === 'confirmFinish'/);
    for (const k of ['title', 'body', 'stay', 'confirm']) expect(back).toContain(`defect.ticket.finish.${k}`);
    expect(back).toMatch(/cancelLabel: t\('defect\.ticket\.finish\.stay'\)/);
    expect(back).toMatch(/confirmLabel: t\('defect\.ticket\.finish\.confirm'\)/);
    expect(back).toMatch(/onConfirm: close,/);
    expect(src).toMatch(/onDone=\{close\}/);
    const close = src.slice(src.indexOf('const close = useCallback'), src.indexOf('/** Back sistem'));
    expect(close).not.toMatch(/Alert/);
  });

  it('attachment failures are collected per ticket and "Coba unggah lagi" resends only the failed ones', () => {
    expect(src).toMatch(/retryTargets\(o\.failedAttachments\)/);
    expect(src).toMatch(/applyRetryResults\(o, results\)/);
    expect(src).toMatch(/attachmentSender\(client, o\.key, port\)/);
    const retry = src.slice(src.indexOf('const retryUploads'), src.indexOf('const addMore'));
    expect(retry).not.toMatch(/createDefectIssue/);
    expect(retry).toMatch(/busyRef\.current = true/);
    expect(resultPage).toMatch(/uniqueReasons\(failedAttachments\)/);
    expect(resultPage).toMatch(/defect\.ticket\.retryUpload/);
    expect(resultPage).toMatch(/defect\.ticket\.retryingUpload/);
    expect(src).toMatch(/submitting \|\| retrying/);
  });

  it('discovers the Jira config (fields and priorities in parallel) and gates Create on it', () => {
    expect(src).toMatch(/Promise\.all\(\[client\.listFields\(\), client\.listPriorities\(\)\]\)/);
    expect(src).toMatch(/resolveTicketConfig\(fields\.value, priorities\.value, defaultTicketConfig\(\)\)/);
    expect(src).toMatch(/ticketConfigState\(/);
    expect(src).toMatch(/configTokenRef/);
    expect(src).toMatch(/setConfigRetry/);
    expect(src).toMatch(/configReady: config !== null && isTicketConfigComplete\(config\)/);
    expect(src).toMatch(/buildTicketRequest\(form, discovered\)/);
    expect(src).not.toMatch(/buildTicketRequest\([^)]*defaultTicketConfig/);
  });

  it('has no single-form logic left', () => {
    for (const gone of [
      'emptyTicketForm',
      'canSubmitTicket',
      'resetAfterCreate',
      'ticketCloseAction',
      'isDirty(',
      'ensureDefaultPriority',
      'sitSlot',
      'defect.ticket.submit',
      'defect.ticket.another',
      'defect.ticket.leave',
      'defect.ticket.created.toast',
    ]) {
      expect([gone, all.includes(gone)]).toEqual([gone, false]);
    }
    for (const k of ['submit', 'submitting', 'another', 'created.toast', 'leave.title', 'leave.body', 'leave.keep', 'leave.discard']) {
      expect(Object.keys(ticket.id)).not.toContain(`defect.ticket.${k}`);
    }
  });

  it('new draft keys exist in id and en, without the word SIT, with matching placeholders', () => {
    const keys = [
      'defect.draft.addTicket',
      'defect.draft.createAll',
      'defect.draft.cancel',
      'defect.draft.progress',
      'defect.draft.incompleteHint',
      'defect.draft.skipped',
      'defect.draft.cancelConfirm.title',
      'defect.draft.cancelConfirm.body',
      'defect.draft.cancelConfirm.stay',
      'defect.draft.cancelConfirm.confirm',
      'defect.draft.created.toast',
      'defect.draft.failed',
      'defect.draft.addMore',
    ];
    for (const k of keys) {
      const id = (draftLocale.id as Record<string, string>)[k];
      const en = (draftLocale.en as Record<string, string>)[k];
      expect([k, typeof id]).toEqual([k, 'string']);
      expect([k, typeof en]).toEqual([k, 'string']);
      expect(id).not.toMatch(/\bSIT\b/i);
      expect(en).not.toMatch(/\bSIT\b/i);
      expect([...id.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()).toEqual([...en.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort());
    }
    expect(draftLocale.en['defect.draft.addTicket']).toBe('Add Defect Ticket');
    expect(draftLocale.id['defect.draft.addTicket']).toBe('Tambah Tiket Defect');
    expect(draftLocale.en['defect.draft.createAll']).toBe('Create Ticket Jira');
    expect(draftLocale.id['defect.draft.progress']).toBe('Membuat tiket {n} dari {total}');
    expect(draftLocale.id['defect.draft.cancelConfirm.title']).toBe('Batalkan pembuatan tiket?');
    expect(draftLocale.id['defect.draft.cancelConfirm.body']).toBe('Draft yang belum dibuat di Jira akan dibuang.');
    expect(draftLocale.id['defect.draft.cancelConfirm.stay']).toBe('Lanjutkan mengisi');
    expect(draftLocale.id['defect.draft.cancelConfirm.confirm']).toBe('Ya, batalkan');
    expect(draftLocale.id['defect.draft.created.toast']).toBe('{n} tiket berhasil dibuat');
    expect(draftLocale.en['defect.draft.created.toast']).toBe('{n} ticket(s) were created');
    expect(draftLocale.id['defect.draft.failed']).toBe('Gagal membuat draft "{title}": {reason}. {n} tiket berhasil dibuat.');
    expect(draftLocale.id['defect.draft.addMore']).toBe('Tambah Tiket Lagi');
    expect(draftLocale.en['defect.draft.addMore']).toBe('Add More Tickets');
  });

  it('keeps the result-page texts of earlier requirements', () => {
    expect(ticket.en['defect.ticket.taskLink.label']).toBe('Jira Task Link');
    expect(ticket.id['defect.ticket.taskLink.label']).toBe('Link Jira Task');
    expect(ticket.id['defect.ticket.linkCopied']).toBe('Link disalin');
    expect(ticket.en['defect.ticket.viewTask']).toBe('View Jira Task');
    expect(ticket.id['defect.ticket.finish.title']).toBe('Sudah selesai membuat tiket?');
    expect(ticket.id['defect.ticket.retryUpload']).toBe('Coba unggah lagi');
    expect(ticket.id['defect.ticket.attachReason']).toContain('{reason}');
    expect(Object.keys(ticket.id)).not.toContain('defect.ticket.success');
    expect(Object.keys(ticket.id)).not.toContain('defect.ticket.openKey');
  });

  it('does not mention constants/defectJira.ts in user-facing text and keeps the config texts', () => {
    expect(all).not.toMatch(/defectJira\.ts/);
    for (const k of [
      'defect.ticket.config.loading',
      'defect.ticket.config.squadNotFound',
      'defect.ticket.config.failed',
      'defect.ticket.config.retry',
      'defect.ticket.error.priority',
    ]) {
      expect(DICT.id[k]).toEqual(expect.any(String));
      expect(DICT.en[k]).toEqual(expect.any(String));
      expect(DICT.id[k]).not.toContain('defectJira');
    }
  });

  it('shows no PAT in failure messages', () => {
    expect(all).not.toMatch(/Bearer/);
    expect(resultPage).not.toMatch(/failedAttachments\.map\(/);
  });

  it('modals are edge-to-edge (status and navigation bar translucent) inside a safe-area frame', () => {
    for (const file of ['DefectTicketModal.tsx', 'DefectWizard.tsx']) {
      const text = read(`components/defect/${file}`);
      const modal = /<Modal\b[^>]*>/.exec(text)?.[0] ?? '';
      expect(modal).toMatch(/statusBarTranslucent/);
      expect(modal).toMatch(/navigationBarTranslucent/);
      expect(text).toMatch(/<ModalFrame>/);
    }
    const frame = read('components/defect/ModalFrame.tsx');
    expect(frame).toMatch(/SafeAreaProvider/);
    expect(frame).toMatch(/insets\.bottom/);
  });

  it("entry 'generate' starts on the Generate step and titles the AppBar 'Generate Defect Ticket' (Req 38.2)", () => {
    expect(src).toMatch(/useState<'generate' \| 'draft' \| 'result'>\(entry === 'generate' \? 'generate' : 'draft'\)/);
    expect(src).toMatch(/setStep\(entry === 'generate' \? 'generate' : 'draft'\)/);
    expect(src).toMatch(/entry = 'manual'/);
    expect(src).toMatch(/step === 'generate'\s*\? t\('defect\.draft\.generate\.title'\)/);
    expect(draftLocale.en['defect.draft.generate.title']).toBe('Generate Defect Ticket');
    expect(src).toMatch(/<DefectGenerateStep/);
    expect(src).toMatch(/priorityNames=\{config\?\.priorityNames \?\? \[\]\}/);
    expect(src).toMatch(/waitingConfig=\{discovery\.loading\}/);
  });

  it('onImported sets the verified task, drafts, skipped, and opens the draft step (Req 38.3)', () => {
    const fn = src.slice(src.indexOf('const onImported'), src.indexOf('const onDraftAction'));
    expect(fn).toMatch(/setTaskInput\(imported\.input\)/);
    expect(fn).toMatch(/setTask\(imported\)/);
    expect(fn).toMatch(/setDrafts\(list\)/);
    expect(fn).toMatch(/setSkipped\(skippedRows\)/);
    expect(fn).toMatch(/setStep\('draft'\)/);
    expect(src).toMatch(/onImported=\{onImported\}/);
  });

  it('back and Cancel on the Generate step close the modal, with confirmation only when filled, ignored while busy', () => {
    const back = src.slice(src.indexOf('const handleBack'), src.indexOf('const onResult'));
    expect(back).toMatch(/stepRef\.current === 'generate'/);
    expect(back).toMatch(/!generateBusyRef\.current/);
    expect(back).toMatch(/generateDirtyRef\.current/);
    for (const k of ['title', 'body', 'stay', 'confirm']) expect(back).toContain(`defect.draft.generate.leave.${k}`);
    expect(back).toMatch(/onConfirm: close/);
    expect(back).toMatch(/tone: 'danger'/);
    expect(back).toMatch(/setGuardKey\(\(k\) => k \+ 1\)/);
    expect(src).toMatch(/onCancel=\{handleBack\}\s*loadPat/);
  });

  it('manual entry still opens the draft page (initial step and reset)', () => {
    expect(src).toMatch(/entry === 'generate' \? 'generate' : 'draft'/);
    expect(src).toMatch(/setDrafts\(initialDrafts \?\? \[\]\)/);
  });

  // Phase 10 task 57.1 (Requirement 54.3, 54.5): dialog konfirmasi sendiri, tanpa Alert.alert.
  it('uses useConfirmDialog with the dialog rendered inside the Modal, and no Alert.alert', () => {
    expect(src).toContain("import { useConfirmDialog } from '../useConfirmDialog';");
    expect(src).toMatch(/const \{ confirm, dialog \} = useConfirmDialog\(\);/);
    expect(src.match(/\bconfirm\(/g)?.length).toBeGreaterThanOrEqual(4);
    expect(src).not.toMatch(/Alert\.alert|\bAlert\b/);
    expect(src).toMatch(/<DraftTicketViewModal [^\n]*\/>\s*\{dialog\}\s*<\/Modal>/);
  });

  it('does not import the old wizard', () => {
    expect(src).not.toMatch(/from '\.\/DefectWizard'/);
  });

  // Phase 10 task 45.2 (Requirement 44.1, 44.4): satu entri Recent History per aksi Create.
  it('records one "Create defect ticket" activity per Create action, only when a ticket was created', () => {
    expect(src).toContain("import { createActivityDescription } from '../../store/defectActivity';");
    expect(src).toContain('const { state, saveDefectGroup, recordDefectActivity } = useStore();');
    expect(src.match(/recordActivityRef\.current\('Create defect ticket'/g)).toHaveLength(1);
    expect(src).toContain('createActivityDescription(createdTickets, jiraTask.key)');
    // Hanya tiket yang berhasil masuk daftar, dan hanya setelah createDefectIssue ok.
    const body = src.slice(src.indexOf('const createAll'), src.indexOf('const retryUploads'));
    expect(body.indexOf('if (!created.ok)')).toBeLessThan(body.indexOf('createdTickets.push('));
    expect(body.match(/createdTickets\.push\(/g)).toHaveLength(1);
    // Pencatatan di finally (sekali per aksi), dijaga null (tanpa tiket berhasil tidak dicatat).
    const fin = body.slice(body.indexOf('} finally {'));
    expect(fin).toMatch(/if \(activity !== null\) \{\s*try \{\s*recordActivityRef\.current\('Create defect ticket', activity\)/);
    // Tidak ada pencatatan di retryUploads atau di tempat lain.
    expect(src.slice(src.indexOf('const retryUploads'))).not.toContain('recordActivityRef.current(');
  });
});
