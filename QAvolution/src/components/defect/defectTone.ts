// Phase 10 Part 3: warna lencana Status dan Priority Jira untuk grafik dan tabel defect.
// Memetakan nama dari Jira ke Tone tema yang ada (tanpa mengubah theme). Tanpa React.
import type { Tone } from '../ui';

/** Tone lencana Status Jira. Nama yang tidak dikenal menjadi 'neutral'. */
export function statusTone(status: string): Tone {
  const s = status.trim().toLowerCase();
  if (/(done|closed|resolved|fixed|selesai)/.test(s)) return 'ok';
  if (/(progress|review|testing|retest|verif)/.test(s)) return 'brand';
  if (/(open|to do|todo|reopen|new|backlog)/.test(s)) return 'warn';
  if (/(reject|cancel|invalid|declin)/.test(s)) return 'danger';
  return 'neutral';
}

/** Tone Priority Jira. Nama yang tidak dikenal menjadi 'neutral'. */
export function priorityTone(priority: string): Tone {
  const p = priority.trim().toLowerCase();
  if (/(highest|critical|blocker|urgent)/.test(p)) return 'danger';
  if (/(high|major)/.test(p)) return 'warn';
  if (/(medium|normal)/.test(p)) return 'brand';
  if (/(low|minor|trivial)/.test(p)) return 'ok';
  return 'neutral';
}

/** Tautan issue Jira untuk dibuka lewat Linking. */
export function jiraBrowseUrl(key: string): string {
  return `https://jira.bri.co.id/browse/${encodeURIComponent(key)}`;
}
