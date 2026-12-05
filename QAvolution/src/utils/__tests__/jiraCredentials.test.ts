import fc from 'fast-check';
import {
  createJiraCredentials,
  jiraCredentialKey,
  maskJiraPat,
  type JiraSecureStoreLike,
} from '../jiraCredentials';
import { credentialKey } from '../confluenceCredentials';

// Store palsu di memori. Tidak ada akses SecureStore sungguhan.
function memoryStore() {
  const data = new Map<string, string>();
  const store: JiraSecureStoreLike = {
    async getItemAsync(key) {
      return data.has(key) ? (data.get(key) as string) : null;
    },
    async setItemAsync(key, value) {
      data.set(key, value);
    },
    async deleteItemAsync(key) {
      data.delete(key);
    },
  };
  return { store, data };
}

describe('jiraCredentials', () => {
  it('menyimpan lalu memuat PAT Jira untuk Personal Number yang sama', async () => {
    const { store } = memoryStore();
    const creds = createJiraCredentials(store);

    await expect(creds.save('90187245', '  jira-pat-abc123  ')).resolves.toBe(true);
    await expect(creds.load('90187245')).resolves.toBe('jira-pat-abc123');
  });

  it('mengembalikan null bila PAT belum pernah disimpan', async () => {
    const creds = createJiraCredentials(memoryStore().store);
    await expect(creds.load('90187245')).resolves.toBeNull();
  });

  it('menolak token kosong dan Personal Number tidak valid tanpa menulis apa pun', async () => {
    const { store, data } = memoryStore();
    const creds = createJiraCredentials(store);

    await expect(creds.save('90187245', '   ')).resolves.toBe(false);
    await expect(creds.save('bad pn!', 'jira-pat')).resolves.toBe(false);
    expect(data.size).toBe(0);
  });

  it('memakai kunci terpisah dari PAT Confluence', async () => {
    const { store, data } = memoryStore();
    const creds = createJiraCredentials(store);
    await creds.save('90187245', 'jira-pat-abc123');

    const jiraKey = jiraCredentialKey('90187245');
    expect(jiraKey).not.toBeNull();
    expect(jiraKey).not.toBe(credentialKey('90187245'));
    expect([...data.keys()]).toEqual([jiraKey]);
  });

  it('mengembalikan null untuk isi penyimpanan yang rusak', async () => {
    const { store, data } = memoryStore();
    const creds = createJiraCredentials(store);
    data.set(jiraCredentialKey('90187245') as string, 'bukan-json');
    await expect(creds.load('90187245')).resolves.toBeNull();
  });
});

describe('maskJiraPat (Requirement 30.1, 30.4)', () => {
  it('hanya menampilkan empat karakter terakhir dengan mask di depannya', () => {
    expect(maskJiraPat('abcdefghijkl')).toBe('••••••••ijkl');
  });

  it('tidak pernah menampilkan token 4 karakter atau kurang secara utuh', () => {
    expect(maskJiraPat('abcd')).toBe('••••••••');
    expect(maskJiraPat('ab')).toBe('••••••••');
  });

  it('mengembalikan string kosong untuk token kosong', () => {
    expect(maskJiraPat('')).toBe('');
  });
});

describe('jiraCredentials.clear (Requirement 30.3)', () => {
  it('menghapus PAT tersimpan, lalu load mengembalikan null', async () => {
    const { store, data } = memoryStore();
    const creds = createJiraCredentials(store);
    await creds.save('90187245', 'jira-pat-abc123');

    await expect(creds.clear('90187245')).resolves.toBe(true);
    await expect(creds.load('90187245')).resolves.toBeNull();
    expect(data.size).toBe(0);
  });

  it('tidak menyentuh PAT milik Personal Number lain', async () => {
    const { store } = memoryStore();
    const creds = createJiraCredentials(store);
    await creds.save('90187245', 'pat-satu');
    await creds.save('10000001', 'pat-dua');

    await creds.clear('90187245');
    await expect(creds.load('10000001')).resolves.toBe('pat-dua');
  });

  it('mengembalikan false tanpa menghapus apa pun untuk Personal Number tidak valid', async () => {
    const { store, data } = memoryStore();
    const creds = createJiraCredentials(store);
    await creds.save('90187245', 'jira-pat-abc123');

    await expect(creds.clear('bad pn!')).resolves.toBe(false);
    expect(data.size).toBe(1);
  });

  it('mengembalikan false bila penghapusan di penyimpanan gagal', async () => {
    const { store } = memoryStore();
    store.deleteItemAsync = async () => {
      throw new Error('secure delete rejected');
    };
    const creds = createJiraCredentials(store);
    await expect(creds.clear('90187245')).resolves.toBe(false);
  });
});

describe('maskJiraPat properti (Requirement 30.1, 30.4)', () => {
  it('untuk token lebih dari 4 karakter, hasil berisi tepat empat karakter terakhir setelah mask', () => {
    fc.assert(
      fc.property(fc.string({ minLength: 5, maxLength: 64 }), (token) => {
        const masked = maskJiraPat(token);
        expect(masked.startsWith('••••••••')).toBe(true);
        expect(masked.slice(8)).toBe(token.slice(-4));
        expect(masked.length).toBe(12);
      }),
    );
  });
});
