// Phase 10 Part 3: aturan murni bersama pembuatan tiket defect (pemetaan galat dan lampiran).
// **Validates: Requirements 3.6, 3.7, 6.5**
import { JIRA_CLIENT_MESSAGES } from '../../services/jiraClient';
import { defectErrorFor, screenshotAttachmentMeta } from '../defectForm';

describe('defectErrorFor', () => {
  const http = (status: number) => ({ kind: 'http' as const, status, duplicateTitle: false });
  it('names the cause of a failure', () => {
    expect(defectErrorFor(http(401), JIRA_CLIENT_MESSAGES.patMissing).messageKey).toBe('defect.pat.missing');
    expect(defectErrorFor({ kind: 'bad_response' }, JIRA_CLIENT_MESSAGES.defectConfigMissing).messageKey).toBe(
      'defect.config.missing',
    );
    expect(defectErrorFor({ kind: 'network' }, JIRA_CLIENT_MESSAGES.network).messageKey).toBe('defect.error.network');
    expect(defectErrorFor(http(400), `HTTP 400: ${JIRA_CLIENT_MESSAGES.assigneeNotFound}`).messageKey).toBe(
      'defect.error.assignee',
    );
    expect(defectErrorFor(http(400), `HTTP 400: ${JIRA_CLIENT_MESSAGES.parentNotSubTask}`).messageKey).toBe(
      'defect.error.parent',
    );
    expect(defectErrorFor(http(400), `HTTP 400: ${JIRA_CLIENT_MESSAGES.requiredFieldMissing}`).messageKey).toBe(
      'defect.error.requiredField',
    );
    expect(defectErrorFor(http(401), `HTTP 401: ${JIRA_CLIENT_MESSAGES.unauthorized}`).messageKey).toBe('defect.error.pat');
  });

  it('keeps the client message as detail when the cause is unknown', () => {
    expect(defectErrorFor(http(500), 'Jira mengembalikan HTTP 500')).toEqual({
      messageKey: 'defect.error.generic',
      detail: 'Jira mengembalikan HTTP 500',
    });
  });
});

describe('screenshotAttachmentMeta', () => {
  it('derives file name and MIME type from the image path', () => {
    expect(screenshotAttachmentMeta('file:///cache/IMG_1.PNG', 'DF-04')).toEqual({
      fileName: 'DF-04-screenshot.png',
      mimeType: 'image/png',
    });
    expect(screenshotAttachmentMeta('file:///cache/a.jpeg?x=1', 'DF-04').mimeType).toBe('image/jpeg');
    expect(screenshotAttachmentMeta('content://media/external/images/42', 'DF-04')).toEqual({
      fileName: 'DF-04-screenshot.jpg',
      mimeType: 'image/jpeg',
    });
  });
});
