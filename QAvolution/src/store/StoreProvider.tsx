// src/store/StoreProvider.tsx
// React context for the Phase 3 workspace store.
//
// - Loads the persisted state once on mount via loadState (Req 2.5, 2.6, 11.1, 11.2).
// - dispatch(reduce) applies a pure change to the in-memory state and then
//   persists it with saveState (Req 2.4, 11.3, 11.7).
// - A failed save keeps the in-memory state and sets saveError; the next
//   successful save clears it (Req 11.6).
// - The storage handle defaults to AsyncStorage and can be injected for tests.
//
// The current state is mirrored in a ref so that consecutive dispatches in the
// same tick each build on the latest state instead of a stale render snapshot.
// Saves run through a promise chain so writes reach storage in dispatch order.

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

import type { IdSeed } from './ids';
import {
  archiveActivity,
  createTestCase as createTestCaseMutation,
  recordEvidence as recordEvidenceMutation,
  restoreActivity,
  setActiveProduct as setActiveProductMutation,
  type Validated,
} from './mutations';
import { loadState, saveState, STATE_VERSION, type StorageLike } from './persistence';
import type { AppState, Evidence, EvidenceInput, TestCase, TestCaseInput } from './types';

/** Indonesian message shown when a save fails (Req 11.6). */
export const SAVE_ERROR_MESSAGE = 'Data gagal disimpan.';

export type StoreContextValue = {
  state: AppState;
  loading: boolean;
  saveError: string | null; // Indonesian message when a save fails (Req 11.6)
  dispatch: (reduce: (s: AppState) => AppState) => void; // applies, then persists
  setActiveProduct: (productId: string | null) => void;
  createTestCase: (productId: string, input: TestCaseInput) => Validated<TestCase>;
  recordEvidence: (testCaseId: string, input: EvidenceInput) => Validated<Evidence>;
  archive: (activityId: string) => void;
  restore: (activityId: string) => void;
};

const EMPTY_STATE: AppState = {
  version: STATE_VERSION,
  activeProductId: null,
  requirements: [],
  testCases: [],
  evidence: [],
  activities: [],
};

const StoreContext = createContext<StoreContextValue | null>(null);

type Props = {
  children?: React.ReactNode;
  /** Storage handle; defaults to AsyncStorage. Tests pass an in-memory fake. */
  storage?: StorageLike;
};

export function StoreProvider({ children, storage = AsyncStorage }: Props) {
  const [state, setState] = useState<AppState>(EMPTY_STATE);
  const [loading, setLoading] = useState(true);
  const [saveError, setSaveError] = useState<string | null>(null);

  const stateRef = useRef<AppState>(EMPTY_STATE);
  const loadingRef = useRef(true);
  const mountedRef = useRef(true);
  const saveChainRef = useRef<Promise<void>>(Promise.resolve());
  const counterRef = useRef(0);
  const storageRef = useRef<StorageLike>(storage);
  storageRef.current = storage;

  // Load once on mount.
  useEffect(() => {
    mountedRef.current = true;
    let cancelled = false;
    loadState(storageRef.current)
      .then(({ state: loaded }) => {
        if (cancelled) return;
        stateRef.current = loaded;
        setState(loaded);
      })
      .catch(() => {
        // loadState already falls back to seed data; keep the empty state if it still fails.
      })
      .finally(() => {
        if (cancelled) return;
        loadingRef.current = false;
        setLoading(false);
      });
    return () => {
      cancelled = true;
      mountedRef.current = false;
    };
  }, []);

  const persist = useCallback((next: AppState) => {
    const target = storageRef.current;
    saveChainRef.current = saveChainRef.current
      .then(() => saveState(target, next))
      .then(
        () => {
          if (mountedRef.current) setSaveError(null);
        },
        () => {
          if (mountedRef.current) setSaveError(SAVE_ERROR_MESSAGE);
        },
      );
  }, []);

  /** Applies `next` to memory and persists it, unless it is unchanged. */
  const commit = useCallback(
    (next: AppState) => {
      if (next === stateRef.current) return;
      stateRef.current = next;
      setState(next);
      persist(next);
    },
    [persist],
  );

  const dispatch = useCallback(
    (reduce: (s: AppState) => AppState) => {
      // Changes before the load finishes would be overwritten by the loaded state.
      if (loadingRef.current) return;
      commit(reduce(stateRef.current));
    },
    [commit],
  );

  const takeSeed = useCallback((): IdSeed => ({ counter: counterRef.current, now: Date.now() }), []);

  const setActiveProduct = useCallback(
    (productId: string | null) => dispatch((s) => setActiveProductMutation(s, productId)),
    [dispatch],
  );

  const createTestCase = useCallback(
    (productId: string, input: TestCaseInput): Validated<TestCase> => {
      if (loadingRef.current) return { ok: false, errors: { form: 'Data masih dimuat' } };
      const out = createTestCaseMutation(stateRef.current, productId, input, new Date(), takeSeed());
      if (out.result.ok) {
        counterRef.current += 2; // one Test_Case id + one Activity id
        commit(out.state);
      }
      return out.result;
    },
    [commit, takeSeed],
  );

  const recordEvidence = useCallback(
    (testCaseId: string, input: EvidenceInput): Validated<Evidence> => {
      if (loadingRef.current) return { ok: false, errors: { form: 'Data masih dimuat' } };
      const out = recordEvidenceMutation(stateRef.current, testCaseId, input, new Date(), takeSeed());
      if (out.result.ok) {
        counterRef.current += 2; // one Evidence id + one Activity id
        commit(out.state);
      }
      return out.result;
    },
    [commit, takeSeed],
  );

  const archive = useCallback(
    (activityId: string) => dispatch((s) => archiveActivity(s, activityId)),
    [dispatch],
  );

  const restore = useCallback(
    (activityId: string) => dispatch((s) => restoreActivity(s, activityId)),
    [dispatch],
  );

  const value = useMemo<StoreContextValue>(
    () => ({
      state,
      loading,
      saveError,
      dispatch,
      setActiveProduct,
      createTestCase,
      recordEvidence,
      archive,
      restore,
    }),
    [state, loading, saveError, dispatch, setActiveProduct, createTestCase, recordEvidence, archive, restore],
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

/** Access the store. Must be used inside StoreProvider. */
export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore harus dipakai di dalam StoreProvider');
  return ctx;
}

export default StoreProvider;
