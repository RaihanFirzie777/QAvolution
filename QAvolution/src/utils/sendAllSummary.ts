// src/utils/sendAllSummary.ts
// Ringkasan hasil "Update and Send All" untuk notifikasi (Requirement 44.1). Fungsi murni: hanya membaca
// hasil sendTcEvidence (items dan pageError), tidak mengubah pengiriman. Layar yang memanggil fungsi ini
// menerjemahkan kuncinya lewat i18n.

import type { TcSendItem } from '../services/confluencePublish';
import { tcNumber } from './confluenceBody';

export type SendAllMessage =
  | { key: 'sc.send.allOk' | 'sc.send.noEvidence' }
  | { key: 'sc.send.allFailNotFound' | 'sc.send.allFailUpload' | 'sc.send.allFailPartial'; tc: string }
  | { key: 'sc.send.allFailResult' };

/**
 * Pesan per bagian yang gagal, menyebut nomor TC-nya. Bila tidak ada yang gagal: sukses bila ada evidence
 * yang terkirim, dan pesan "belum ada evidence" bila tidak ada satu pun TC yang punya evidence.
 */
export function sendAllMessages(items: readonly TcSendItem[], pageError: string | undefined): SendAllMessage[] {
  const problems: SendAllMessage[] = [];
  for (const item of items) {
    const tc = tcNumber(item.testCaseNo);
    if (item.status === 'not_found') problems.push({ key: 'sc.send.allFailNotFound', tc });
    else if (item.status === 'failed') problems.push({ key: 'sc.send.allFailUpload', tc });
    else if (item.status === 'partial') problems.push({ key: 'sc.send.allFailPartial', tc });
  }
  if (pageError !== undefined) problems.push({ key: 'sc.send.allFailResult' });
  if (problems.length > 0) return problems;
  return items.some((item) => item.status === 'sent') ? [{ key: 'sc.send.allOk' }] : [{ key: 'sc.send.noEvidence' }];
}
