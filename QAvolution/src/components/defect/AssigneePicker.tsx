// Phase 10 Part 3 (revisi) task 17.1: pemilih Assignee (PN) untuk form Buat Tiket Temuan.
// Requirement 17.7, 17.8. Input PN, pencarian Jira setelah jeda, hasil berupa nama lengkap dengan PN kecil.
// Field wajib (Requirement 28): keterangan "Assignee wajib diisi" tampil selama belum ada yang dipilih. Status pencarian ada di utils/assigneeSearch; komponen ini hanya menyambungkan UI.
import React, { useEffect, useReducer, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Card, Field, IconButton, Input, Notice, TextButton, Txt } from '../ui';
import { useI18n } from '../../i18n/I18nProvider';
import type { JiraClient } from '../../services/jiraClient';
import {
  assigneeSearchReducer,
  hitToAssignee,
  INITIAL_ASSIGNEE_SEARCH,
} from '../../utils/assigneeSearch';
import { searchGate, SEARCH_DEBOUNCE_MS } from '../../utils/defectTicket';

export type AssigneeValue = { pn: string; name: string };

export type AssigneePickerProps = {
  client: Pick<JiraClient, 'searchUsers'> | null;
  value: AssigneeValue | null;
  onChange: (value: AssigneeValue | null) => void;
  disabled?: boolean;
  /** Hanya untuk tes. */
  debounceMs?: number;
};

export default function AssigneePicker({
  client,
  value,
  onChange,
  disabled = false,
  debounceMs = SEARCH_DEBOUNCE_MS,
}: AssigneePickerProps) {
  const { t, tm } = useI18n();
  const [query, setQuery] = useState('');
  const [retryNonce, setRetryNonce] = useState(0);
  const [state, dispatch] = useReducer(assigneeSearchReducer, INITIAL_ASSIGNEE_SEARCH);
  const tokenRef = useRef(0);

  useEffect(() => {
    const token = ++tokenRef.current;
    dispatch({ type: 'start', query, token });
    const gate = searchGate(query);
    if (client === null || !gate.ok || value !== null) return undefined;
    let cancelled = false;
    const timer = setTimeout(() => {
      client
        .searchUsers({ query: gate.term })
        .then((result) => {
          if (!cancelled && token === tokenRef.current) dispatch({ type: 'result', token, result });
        })
        .catch(() => {
          // Klien tidak melempar; bila tetap terjadi, anggap galat jaringan tanpa detail.
          if (!cancelled && token === tokenRef.current) {
            dispatch({ type: 'result', token, result: { ok: false, error: { kind: 'network' }, message: '' } });
          }
        });
    }, debounceMs);
    return () => {
      cancelled = true;
      tokenRef.current += 1;
      clearTimeout(timer);
    };
  }, [query, retryNonce, client, value, debounceMs]);

  const label = t('defect.ticket.assignee.label');

  if (value !== null) {
    return (
      <Field label={label}>
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={{ flex: 1 }}>
            <Txt variant="rowTitle">{value.name}</Txt>
            <Txt variant="small">{t('defect.ticket.assignee.pn', { pn: value.pn })}</Txt>
          </View>
          {!disabled ? (
            <IconButton icon="close-circle-outline" label={t('defect.ticket.assignee.clear')} onPress={() => onChange(null)} />
          ) : null}
        </Card>
      </Field>
    );
  }

  const noClient = client === null;
  return (
    <Field label={label}>
      <Input
        value={query}
        onChangeText={setQuery}
        placeholder={t('defect.ticket.assignee.placeholder')}
        autoCapitalize="none"
        autoCorrect={false}
        editable={!disabled && !noClient}
        accessibilityLabel={t('defect.ticket.assignee.label')}
      />
      <Txt variant="small">{t('defect.ticket.assignee.required')}</Txt>
      {noClient ? <Txt variant="small">{t('defect.ticket.assignee.noPat')}</Txt> : null}
      {!noClient && state.status === 'hint' ? <Txt variant="small">{t('defect.ticket.assignee.min')}</Txt> : null}
      {!noClient && state.status === 'loading' ? <Txt variant="small">{t('defect.ticket.assignee.searching')}</Txt> : null}
      {!noClient && state.status === 'empty' ? <Txt variant="small">{t('defect.ticket.assignee.empty')}</Txt> : null}
      {!noClient && state.status === 'error' && state.errorKey !== null ? (
        <View style={{ gap: 4 }}>
          <Notice text={state.detail !== null ? tm(state.detail) : t(state.errorKey)} tone="danger" icon="alert-circle-outline" />
          <TextButton label={t('defect.ticket.assignee.retry')} onPress={() => setRetryNonce((n) => n + 1)} />
        </View>
      ) : null}
      {!noClient && state.status === 'results' ? (
        <View style={{ gap: 8, marginTop: 8 }}>
          {state.hits.map((hit) => {
            const picked = hitToAssignee(hit);
            return (
              <Pressable
                key={hit.name}
                disabled={disabled}
                onPress={() => {
                  setQuery('');
                  onChange(picked);
                }}
                accessibilityRole="button"
                accessibilityLabel={picked.name}
              >
                <Card>
                  <Txt variant="rowTitle">{picked.name}</Txt>
                  <Txt variant="small">{t('defect.ticket.assignee.pn', { pn: picked.pn })}</Txt>
                </Card>
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </Field>
  );
}
