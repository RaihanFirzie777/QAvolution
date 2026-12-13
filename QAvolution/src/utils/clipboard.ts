import { setStringAsync } from 'expo-clipboard';

/**
 * Copies text to the system clipboard. Never throws.
 * Returns false for blank text (clipboard not called) or when the clipboard fails.
 */
export async function copyText(text: string): Promise<boolean> {
  if (typeof text !== 'string' || text.trim() === '') return false;
  try {
    await setStringAsync(text);
    return true;
  } catch {
    return false;
  }
}
