// Phase 10 Part 3 (revisi) task 17.1: status pencarian Assignee (PN) yang murni. Requirement 17.7, 17.8.
// Tanpa React dan tanpa jaringan. Token permintaan membuat respons usang diabaikan.
import type { ClientResult } from '../services/confluence';
import type { JiraUserHit } from '../services/jiraClient';
import type { DefectErrorKey } from './defectForm';
import { searchGate, ticketFailureMessage } from './defectTicket';

export type AssigneeSearchStatus = 'idle' | 'hint' | 'loading' | 'results' | 'empty' | 'error';

export type AssigneeSearchState = {
  status: AssigneeSearchStatus;
  /** Token permintaan terakhir yang boleh mengubah state. */
  token: number;
  hits: JiraUserHit[];
  errorKey: DefectErrorKey | null;
  /** Pesan klien tanpa PAT, hanya untuk galat yang tidak dikenali. */
  detail: string | null;
};

export type AssigneeSearchAction =
  | { type: 'start'; query: string; token: number }
  | { type: 'result'; token: number; result: ClientResult<JiraUserHit[]> };

export const INITIAL_ASSIGNEE_SEARCH: AssigneeSearchState = {
  status: 'idle',
  token: 0,
  hits: [],
  errorKey: null,
  detail: null,
};

/**
 * `start`: query kosong menjadi `idle`, query pendek `hint` (Ketik minimal 3 karakter), selain itu `loading`.
 * `result`: hanya berlaku bila token sama dengan token terakhir; hasil kosong menjadi `empty`.
 */
export function assigneeSearchReducer(state: AssigneeSearchState, action: AssigneeSearchAction): AssigneeSearchState {
  if (action.type === 'start') {
    const gate = searchGate(action.query);
    const base = { token: action.token, hits: [], errorKey: null, detail: null };
    if (gate.term === '') return { ...base, status: 'idle' };
    return { ...base, status: gate.ok ? 'loading' : 'hint' };
  }
  if (action.token !== state.token) return state;
  if (!action.result.ok) {
    const failure = ticketFailureMessage(action.result.error, action.result.message);
    return { ...state, status: 'error', hits: [], errorKey: failure.messageKey, detail: failure.detail };
  }
  const hits = action.result.value;
  return { ...state, status: hits.length === 0 ? 'empty' : 'results', hits, errorKey: null, detail: null };
}

/** Pilihan hasil menjadi nilai form: PN = nama pengguna Jira, nama lengkap bila ada. */
export function hitToAssignee(hit: JiraUserHit): { pn: string; name: string } {
  const name = hit.displayName.trim() !== '' ? hit.displayName : hit.name;
  return { pn: hit.name, name };
}
