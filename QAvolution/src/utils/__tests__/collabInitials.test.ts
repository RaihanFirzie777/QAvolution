import { collabInitials } from '../collaborators';

// Phase 13 task 70.3: inisial avatar collaborator (Requirement 77.8).

describe('collabInitials', () => {
  it.each([
    ['Muhammad Raihan Alfirzie', 'MA'],
    ['budi', 'B'],
    ['  ana   sari ', 'AS'],
    ['dewi lestari', 'DL'],
    ['90187245', '9'],
  ])('%j -> %s', (name, expected) => {
    expect(collabInitials(name)).toBe(expected);
  });

  it.each([[''], ['   '], [null], [undefined]])('nama kosong %j -> ?', (name) => {
    expect(collabInitials(name as string | null | undefined)).toBe('?');
  });

  it('paling banyak 2 karakter dan huruf besar', () => {
    for (const name of ['a b c d', 'x', 'élan vital', 'Q  w']) {
      const r = collabInitials(name);
      expect(Array.from(r).length).toBeLessThanOrEqual(2);
      expect(r).toBe(r.toLocaleUpperCase());
    }
  });
});
