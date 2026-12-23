// Phase 11 Part 2 task 24.1 (Requirement 16): konstanta dan daftar bagian Pusat Bantuan.
// Murni: tanpa React dan tanpa modul native. Teks ada di i18n/locales/help.ts.

/** Link template spreadsheet Generate Project. Ganti di sini bila template pindah (Requirement 16.3). */
export const HELP_TEMPLATE_URL =
  'https://docs.google.com/spreadsheets/d/1Bp0mZ_Ks7AI0q1G3REiD-iE-0ZQFUK-8tvuw5RIhoO8/edit?gid=520997969#gid=520997969';

export type HelpSectionId =
  | 'start'
  | 'project'
  | 'template'
  | 'collab'
  | 'defect'
  | 'evidence'
  | 'trasher'
  | 'sqa'
  | 'delete'
  | 'faq';

/** Satu butir isi bagian: judul kecil (opsional) dan teks, keduanya kunci i18n. */
export type HelpItem = { headingKey: string | null; bodyKey: string };

export type HelpSection = {
  id: HelpSectionId;
  titleKey: string;
  items: HelpItem[];
};

function item(sectionId: HelpSectionId, n: number, withHeading = true): HelpItem {
  return {
    headingKey: withHeading ? `help.${sectionId}.${n}.h` : null,
    bodyKey: `help.${sectionId}.${n}.b`,
  };
}

function items(sectionId: HelpSectionId, count: number, withHeading = true): HelpItem[] {
  return Array.from({ length: count }, (_, i) => item(sectionId, i + 1, withHeading));
}

/**
 * Daftar bagian Pusat Bantuan menurut urutan tampil (Requirement 16.1).
 * Mengembalikan data baru tiap panggilan; hanya berisi id dan kunci i18n.
 */
export function helpSections(): HelpSection[] {
  return [
    { id: 'start', titleKey: 'help.start.title', items: items('start', 3) },
    { id: 'project', titleKey: 'help.project.title', items: items('project', 4) },
    { id: 'template', titleKey: 'help.template.title', items: items('template', 3) },
    { id: 'collab', titleKey: 'help.collab.title', items: items('collab', 4) },
    { id: 'defect', titleKey: 'help.defect.title', items: items('defect', 3) },
    { id: 'evidence', titleKey: 'help.evidence.title', items: items('evidence', 3) },
    { id: 'trasher', titleKey: 'help.trasher.title', items: items('trasher', 3) },
    // Phase 11 Part 4 (Requirement 30.1): SQA Generate dari FAB Workspace.
    { id: 'sqa', titleKey: 'help.sqa.title', items: items('sqa', 3) },
    { id: 'delete', titleKey: 'help.delete.title', items: items('delete', 2) },
    { id: 'faq', titleKey: 'help.faq.title', items: items('faq', 4) },
  ];
}

/** Semua kunci i18n yang dipakai daftar bagian (judul bagian, judul butir, isi butir). */
export function helpTextKeys(sections: HelpSection[] = helpSections()): string[] {
  const keys: string[] = [];
  for (const s of sections) {
    keys.push(s.titleKey);
    for (const it of s.items) {
      if (it.headingKey) keys.push(it.headingKey);
      keys.push(it.bodyKey);
    }
  }
  return keys;
}
