// Status kunci Personal Access Token (PAT) Confluence.
// Modul murni: tanpa React, tanpa modul native, tanpa side effect.
// Tidak ada state "unlocked": PAT tersimpan selalu terkunci (D3).

export type PatLockState = 'missing' | 'locked' | 'expired';

export type PatLockEvent =
  | { type: 'saved' }     // PAT tervalidasi tersimpan di SecureStore
  | { type: 'replaced' }  // PAT pengganti tervalidasi tersimpan setelah verifikasi password
  | { type: 'deleted' }   // PAT dihapus setelah verifikasi password
  | { type: 'expired' };  // Confluence menolak PAT (401/403) saat publish

// Bentuk metadata yang dibaca lock (lihat PatMetadata di confluenceCredentials.ts).
// Hanya field expired yang dipakai di sini.
export type PatLockMeta = { expired: boolean } | null;

export const CONFLUENCE_META_PREFIX = 'qavolution.confluence.meta.';
export const CONFLUENCE_ATTEMPTS_PREFIX = 'qavolution.confluence.attempts.';

// Karakter yang diterima SecureStore pada key: A-Z a-z 0-9 . - _
const PN_PATTERN = /^[A-Za-z0-9._-]+$/;

const MASK = '••••••••';
const HINT_VISIBLE_CHARS = 4;

export function nextLockState(state: PatLockState, event: PatLockEvent): PatLockState {
  switch (event.type) {
    case 'saved':
    case 'replaced':
      return 'locked';
    case 'deleted':
      return 'missing';
    case 'expired':
      // Hanya PAT yang ada bisa kedaluwarsa. Dari missing tetap missing.
      return state === 'missing' ? 'missing' : 'expired';
    default:
      return state;
  }
}

export function deriveLockState(hasPat: boolean, meta: PatLockMeta): PatLockState {
  if (!hasPat) return 'missing';
  return meta?.expired === true ? 'expired' : 'locked';
}

// Hanya empat karakter terakhir yang terlihat. Panjang token tidak ditampilkan,
// dan token pendek (4 karakter atau kurang) tidak pernah tampil utuh.
export function maskedHint(token: string): string {
  if (typeof token !== 'string' || token.length === 0) return '';
  if (token.length <= HINT_VISIBLE_CHARS) return MASK;
  return MASK + token.slice(-HINT_VISIBLE_CHARS);
}

function keyFor(prefix: string, personalNumber: string): string | null {
  if (typeof personalNumber !== 'string' || !PN_PATTERN.test(personalNumber)) {
    return null;
  }
  return prefix + personalNumber;
}

export function patMetaKey(personalNumber: string): string | null {
  return keyFor(CONFLUENCE_META_PREFIX, personalNumber);
}

export function attemptsKey(personalNumber: string): string | null {
  return keyFor(CONFLUENCE_ATTEMPTS_PREFIX, personalNumber);
}

// PAT dianggap tersedia bila hasil credentials.load berisi token yang tidak kosong.
// Sama dengan pemeriksaan di resolveAuth (confluencePublish.ts), agar cek di layar dan publikasi sejalan.
export function hasUsablePat(cred: { token: string } | null | undefined): boolean {
  return cred !== null && cred !== undefined && typeof cred.token === 'string' && cred.token.trim() !== '';
}
