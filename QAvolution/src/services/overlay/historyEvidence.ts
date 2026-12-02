// Phase 6 (R9.2, R9.3): evidence of one test case for Riwayat, split into
// screenshots (ordered by capturedAt) and videos (each its own item).
import type { EvidenceItem } from '../../types/scenario';

export type EvidenceGroups = {
  /** Screenshots ordered by capturedAt (ties keep the original order). */
  screenshots: EvidenceItem[];
  /** Videos, each shown as a separate item (ordered by capturedAt). */
  videos: EvidenceItem[];
};

function byCapturedAt(items: EvidenceItem[]): EvidenceItem[] {
  return items
    .map((item, index) => ({ item, index, time: Date.parse(item.capturedAt) }))
    .sort((a, b) => {
      const ta = Number.isNaN(a.time) ? 0 : a.time;
      const tb = Number.isNaN(b.time) ? 0 : b.time;
      return ta - tb || a.index - b.index;
    })
    .map((x) => x.item);
}

/** Pure grouping; never drops an item, so Phase 4 evidence stays visible. */
export function groupEvidence(evidence: EvidenceItem[]): EvidenceGroups {
  return {
    screenshots: byCapturedAt(evidence.filter((e) => e.type !== 'video')),
    videos: byCapturedAt(evidence.filter((e) => e.type === 'video')),
  };
}
