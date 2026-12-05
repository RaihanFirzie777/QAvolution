// Phase 9 Requirement 44.1: ringkasan hasil "Update and Send All" untuk notifikasi.
import type { TcSendItem } from '../../services/confluencePublish';
import { sendAllMessages } from '../sendAllSummary';

const item = (testCaseNo: number, status: TcSendItem['status']): TcSendItem => ({ testCaseNo, status, failures: [] });

describe('sendAllMessages', () => {
  it('semua TC terkirim dan kolom Result berhasil: pesan sukses', () => {
    expect(sendAllMessages([item(1, 'sent'), item(2, 'sent')], undefined)).toEqual([{ key: 'sc.send.allOk' }]);
  });

  it('TC tanpa evidence dilewati tanpa dihitung sebagai gagal', () => {
    expect(sendAllMessages([item(1, 'sent'), item(2, 'no_evidence')], undefined)).toEqual([{ key: 'sc.send.allOk' }]);
  });

  it('tidak ada evidence sama sekali: pesan belum ada evidence, bukan sukses', () => {
    expect(sendAllMessages([item(1, 'no_evidence')], undefined)).toEqual([{ key: 'sc.send.noEvidence' }]);
  });

  it('upload gagal menyebut nomor TC, memakai TC02 dengan dua digit', () => {
    expect(sendAllMessages([item(1, 'sent'), item(2, 'failed')], undefined)).toEqual([
      { key: 'sc.send.allFailUpload', tc: 'TC02' },
    ]);
  });

  it('sebagian lampiran gagal dan TC tidak ditemukan dilaporkan per TC', () => {
    expect(sendAllMessages([item(2, 'partial'), item(3, 'not_found')], undefined)).toEqual([
      { key: 'sc.send.allFailPartial', tc: 'TC02' },
      { key: 'sc.send.allFailNotFound', tc: 'TC03' },
    ]);
  });

  it('kolom Result gagal diperbarui ikut dilaporkan walau evidence terkirim', () => {
    expect(sendAllMessages([item(1, 'sent')], 'HTTP 500')).toEqual([{ key: 'sc.send.allFailResult' }]);
  });
});
