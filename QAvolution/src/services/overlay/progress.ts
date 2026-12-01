// Phase 6: reducer progres test case untuk overlay.
// Fungsi murni. Tidak ada impor React atau modul native (lihat design.md, Components).

export type ProgressState = {
  projectId: string;
  revision: number; // naik setiap perubahan native; 0 untuk state awal JS
  index: number; // 0..total-1
  total: number; // N >= 1
  testCaseIds: string[]; // urut menurut order
  done: string[]; // subset dari testCaseIds, tanpa duplikat, urut menurut testCaseIds
  runDevice: string | null; // null atau label dari DEVICE_LABELS
  sensitiveWarningShown: boolean;
  updatedAt: string; // ISO 8601
};

export type ProgressAction = { type: 'DONE' } | { type: 'BACK' };

// DONE: tandai test case aktif selesai (idempoten), lalu maju satu langkah tanpa melewati N-1.
// BACK: mundur satu langkah tanpa turun di bawah 0. Daftar done tidak berubah.
// revision dan updatedAt tidak diubah di sini, karena reducer tidak punya jam dan revision milik sisi native.
export function applyProgressAction(state: ProgressState, action: ProgressAction): ProgressState {
  switch (action.type) {
    case 'DONE': {
      const active = state.testCaseIds[state.index];
      const doneSet = new Set(state.done);
      if (active !== undefined) doneSet.add(active);
      const done = state.testCaseIds.filter((id) => doneSet.has(id));
      const index = Math.min(state.index + 1, state.total - 1);
      return { ...state, done, index };
    }
    case 'BACK':
      return { ...state, index: Math.max(state.index - 1, 0) };
  }
}

// Label progres "x/N", x = jumlah test case selesai, N = total test case.
export function progressLabel(state: ProgressState): string {
  return `${state.done.length}/${state.total}`;
}

// Id test case yang sedang aktif, atau null bila index di luar daftar.
export function activeTestCase(state: ProgressState): string | null {
  return state.testCaseIds[state.index] ?? null;
}
