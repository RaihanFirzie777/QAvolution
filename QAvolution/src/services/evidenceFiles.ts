// Helper evidence bersama untuk UI dan store. Satu instance createEvidenceStorage
// yang terikat ke adapter Expo. File evidence yang disalin dihapus lewat
// removeEvidenceFile saat item dihapus atau diganti; file run yang sudah
// dikonfirmasi tidak pernah dihapus oleh store.
import { nextId } from '../utils/ids';
import { createEvidenceStorage } from './evidenceStorage';
import { expoEvidenceFs } from './expoAdapters';

// Dalam satu proses counter selalu naik, jadi pasangan (Date.now(), counter)
// tidak pernah berulang. Setelah aplikasi dimulai ulang counter kembali ke 0,
// tetapi Date.now() sudah lebih besar, sehingga id tetap bebas tabrakan.
let idCounter = 0;

function idFor(): string {
  const id = nextId('EV', { now: Date.now(), counter: idCounter });
  idCounter += 1;
  return id;
}

const storage = createEvidenceStorage(expoEvidenceFs, idFor);

export const importMedia = storage.importMedia;
export const removeEvidenceFile = storage.remove;
export const evidenceExists = storage.exists;
export const evidenceFileSize = storage.size;
