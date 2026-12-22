// src/store/__tests__/jiraTestLabel.test.ts
// Phase 9 task 126.1: tes murni untuk jiraTestLabel (Requirement 96.1, 96.2).

import type { Project } from '../../types/scenario';
import { jiraTestLabel } from '../scenarioJira';

function projectWith(jiraTestKeys: Record<string, string> | undefined): Pick<Project, 'jiraTestKeys'> {
  return { jiraTestKeys };
}

describe('jiraTestLabel', () => {
  it('mengembalikan key Test untuk TC yang sudah punya key', () => {
    const project = projectWith({ 'tc-1': 'SQABRIMO26-9011', 'tc-2': 'SQABRIMO26-9012' });

    expect(jiraTestLabel(project, 'tc-1')).toBe('SQABRIMO26-9011');
    expect(jiraTestLabel(project, 'tc-2')).toBe('SQABRIMO26-9012');
  });

  it('mengembalikan null bila TC belum punya key di jiraTestKeys', () => {
    expect(jiraTestLabel(projectWith({ 'tc-1': 'SQABRIMO26-9011' }), 'tc-2')).toBeNull();
  });

  it('mengembalikan null bila jiraTestKeys tidak ada', () => {
    expect(jiraTestLabel(projectWith(undefined), 'tc-1')).toBeNull();
    expect(jiraTestLabel({}, 'tc-1')).toBeNull();
  });

  it('mengembalikan null bila project tidak ada', () => {
    expect(jiraTestLabel(null, 'tc-1')).toBeNull();
    expect(jiraTestLabel(undefined, 'tc-1')).toBeNull();
  });

  it('mengembalikan null bila key kosong atau hanya spasi', () => {
    expect(jiraTestLabel(projectWith({ 'tc-1': '' }), 'tc-1')).toBeNull();
    expect(jiraTestLabel(projectWith({ 'tc-1': '   ' }), 'tc-1')).toBeNull();
  });

  it('membuang spasi di sekitar key', () => {
    expect(jiraTestLabel(projectWith({ 'tc-1': '  SQABRIMO26-9011 ' }), 'tc-1')).toBe('SQABRIMO26-9011');
  });
});
