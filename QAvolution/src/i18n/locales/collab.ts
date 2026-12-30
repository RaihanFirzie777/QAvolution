// Teks untuk components/CollaboratorList.tsx dan sheet Collaborators (components/project/CollaboratorsSheet.tsx).
// Prefix key: "collab."
// Isi id dan en dengan key yang sama persis.
export default {
  id: {
    'collab.title': 'Collaborator',
    'collab.header': 'Collaborator ({n})',
    'collab.role.creator': 'Pembuat',
    'collab.role.collaborator': 'Collaborator',
    'collab.pn': 'PN {pn}',
    // Phase 13 Part 2 (Requirement 83.4): baris kedua anggota "PN x • Edit SC waktu (nx)".
    'collab.editedLine': 'Edit SC {time} ({n}x)',
    'collab.noEdits': 'Belum ada perubahan',
    'collab.others': 'Lainnya',
    'collab.othersHint': 'Pengubah yang tidak cocok dengan collaborator mana pun',
    'collab.empty': 'Belum ada collaborator',
    'collab.lastEditor': 'Pengubah terakhir halaman: {name}',
    'collab.lastEditorAt': 'Pengubah terakhir halaman: {name} · {time}',
  },
  en: {
    'collab.title': 'Collaborators',
    'collab.header': 'Collaborators ({n})',
    'collab.role.creator': 'Creator',
    'collab.role.collaborator': 'Collaborator',
    'collab.pn': 'PN {pn}',
    'collab.editedLine': 'Edited SC {time} ({n}x)',
    'collab.noEdits': 'No changes yet',
    'collab.others': 'Others',
    'collab.othersHint': 'Editors that match no collaborator',
    'collab.empty': 'No collaborators yet',
    'collab.lastEditor': 'Last editor of the page: {name}',
    'collab.lastEditorAt': 'Last editor of the page: {name} · {time}',
  },
};
