import { createJiraCredentials, jiraCredentialKey, type JiraSecureStoreLike } from '../jiraCredentials';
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
