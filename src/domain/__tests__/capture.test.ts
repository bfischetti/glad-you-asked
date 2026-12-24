import {
  backspaceAtStart,
  bulletsToSave,
  isAllowedSpokeOn,
  mergesOnBackspace,
  splitBullet,
  type EditorState,
} from '../capture';

describe('bulletsToSave', () => {
  it('drops empty Bullets and numbers the rest in order', () => {
    const saved = bulletsToSave(['Loves jazz', '', '   ', 'New job at the port']);
    expect(saved.map((b) => [b.position, b.text])).toEqual([
      [0, 'Loves jazz'],
      [1, 'New job at the port'],
    ]);
  });

  it('trims each Bullet', () => {
    expect(bulletsToSave(['  Loves jazz \n'])[0]?.text).toBe('Loves jazz');
  });

  it('reads Tags and opens Follow-ups and Situations', () => {
    const [followup, situation, plain] = bulletsToSave([
      'Ask how the flat search went #followup #flat',
      'Mum has surgery next week #situation #sensitive',
      'Loves #jazz',
    ]);
    expect(followup).toMatchObject({ tags: ['followup', 'flat'], kind: 'followup', state: 'open' });
    expect(situation).toMatchObject({
      tags: ['situation', 'sensitive'],
      kind: 'situation',
      state: 'open',
    });
    expect(plain).toMatchObject({ tags: ['jazz'], kind: null, state: null });
  });

  it('treats a Bullet tagged both ways as a Follow-up', () => {
    expect(bulletsToSave(['#situation and #followup'])[0]?.kind).toBe('followup');
  });

  it('returns nothing to save when every Bullet is empty', () => {
    expect(bulletsToSave(['', '  '])).toEqual([]);
    expect(bulletsToSave([])).toEqual([]);
  });
});

describe('splitBullet (Return)', () => {
  it('starts a new empty Bullet below when the cursor is at the end', () => {
    const state: EditorState = { bullets: ['Loves jazz'], focus: { index: 0, cursor: 10 } };
    expect(splitBullet(state)).toEqual({
      bullets: ['Loves jazz', ''],
      focus: { index: 1, cursor: 0 },
    });
  });

  it('splits the Bullet at the cursor', () => {
    const state: EditorState = {
      bullets: ['a', 'Loves jazz and boats', 'c'],
      focus: { index: 1, cursor: 10 },
    };
    expect(splitBullet(state)).toEqual({
      bullets: ['a', 'Loves jazz', ' and boats', 'c'],
      focus: { index: 2, cursor: 0 },
    });
  });
});

describe('splitBullet with a selection', () => {
  it('replaces the selected text, like typing Return over it', () => {
    const state: EditorState = {
      bullets: ['Loves jazz and boats'],
      focus: { index: 0, cursor: 5, selectionEnd: 14 }, // " jazz and"
    };
    expect(splitBullet(state)).toEqual({
      bullets: ['Loves', ' boats'],
      focus: { index: 1, cursor: 0 },
    });
  });
});

describe('backspaceAtStart', () => {
  it('does nothing when text is selected from the start, so the key deletes the selection', () => {
    const state: EditorState = {
      bullets: ['first', 'second', 'third'],
      focus: { index: 1, cursor: 0, selectionEnd: 6 },
    };
    expect(backspaceAtStart(state)).toBe(state);
  });

  it('removes an empty Bullet and moves to the end of the previous one', () => {
    const state: EditorState = { bullets: ['Loves jazz', ''], focus: { index: 1, cursor: 0 } };
    expect(backspaceAtStart(state)).toEqual({
      bullets: ['Loves jazz'],
      focus: { index: 0, cursor: 10 },
    });
  });

  it('merges a non-empty Bullet into the previous one, keeping the cursor at the join', () => {
    const state: EditorState = { bullets: ['Loves', ' jazz'], focus: { index: 1, cursor: 0 } };
    expect(backspaceAtStart(state)).toEqual({
      bullets: ['Loves jazz'],
      focus: { index: 0, cursor: 5 },
    });
  });

  it('does nothing on the first Bullet', () => {
    const state: EditorState = { bullets: ['', 'x'], focus: { index: 0, cursor: 0 } };
    expect(backspaceAtStart(state)).toBe(state);
  });
});

describe('isAllowedSpokeOn', () => {
  it('allows today and any earlier date, but not the future', () => {
    expect(isAllowedSpokeOn('2026-12-23', '2026-12-23')).toBe(true);
    expect(isAllowedSpokeOn('2019-02-01', '2026-12-23')).toBe(true);
    expect(isAllowedSpokeOn('2026-12-24', '2026-12-23')).toBe(false);
  });

  it('rejects dates that do not exist', () => {
    expect(isAllowedSpokeOn('2026-02-30', '2026-12-23')).toBe(false);
  });
});

describe('mergesOnBackspace', () => {
  const atStart = { start: 0, end: 0 };
  const after = (n: number) => ({ start: n, end: n });

  it('merges when the cursor sits at the start and nothing was just deleted', () => {
    expect(mergesOnBackspace({ selection: atStart, lastChange: null, now: 1000 })).toBe(true);
    expect(
      mergesOnBackspace({
        selection: atStart,
        lastChange: { at: 0, selectionBefore: after(1) },
        now: 1000,
      }),
    ).toBe(true);
  });

  it('does not merge when the cursor is not at the start (iOS: key press before the change)', () => {
    expect(mergesOnBackspace({ selection: after(1), lastChange: null, now: 1000 })).toBe(false);
  });

  it('does not merge with a selection starting at 0', () => {
    expect(
      mergesOnBackspace({ selection: { start: 0, end: 3 }, lastChange: null, now: 1000 }),
    ).toBe(false);
  });

  it('does not merge when this Backspace just deleted the last letter (Android: change first)', () => {
    expect(
      mergesOnBackspace({
        selection: atStart,
        lastChange: { at: 990, selectionBefore: after(1) },
        now: 1000,
      }),
    ).toBe(false);
  });

  it('merges right after a change that started with the cursor at the start', () => {
    expect(
      mergesOnBackspace({
        selection: atStart,
        lastChange: { at: 990, selectionBefore: atStart },
        now: 1000,
      }),
    ).toBe(true);
  });
});
