// src/types/confluence.ts
// Phase 4: Confluence credential, auth and publish state types.

// Optional Personal Access Token; SecureStore only, never in AppState.
export type ConfluenceCredential = { token: string };

// In memory only, never persisted or logged.
export type ConfluenceAuth =
  | { kind: 'sso'; tokenId: string } // BRIAM session, sent as Cookie: iPlanetDirectoryPro=<tokenId>
  | { kind: 'pat'; token: string }; // sent as Authorization: Bearer <token>

export type ConfluenceStatus = 'not_sent' | 'sent' | 'partial' | 'failed';

export type ConfluenceState = {
  status: ConfluenceStatus;
  pageId?: string;
  pageUrl?: string;
  publishedAt?: string; // ISO 8601, set when status becomes 'sent'
  failedAttachments?: string[]; // attachment filenames, only for 'partial'
  lastError?: string; // Indonesian message, never contains a credential
};
