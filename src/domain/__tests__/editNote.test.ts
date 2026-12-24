import { backspaceAtStart, splitBullet, updatedBullets, type EditorState } from '../capture';
import { insertTag } from '../tagChips';
import type { BulletState } from '../tags';

const open: BulletState = { kind: 'followup', state: 'open', doneAt: null };
const done: BulletState = { kind: 'followup', state: 'done', doneAt: '2026-12-20T10:00:00.000Z' };
const plain: BulletState = { kind: null, state: null, doneAt: null };

describe('updatedBullets', () => {
  const update = (before: BulletState, text: string) =>
    updatedBullets([{ id: 'a', ...before }], [{ id: 'a', text }]).bullets[0];

  it('keeps a Done Follow-up Done, with its date, when other text changes', () => {
    expect(update(done, 'Ask about Rome again #followup')).toEqual({
      id: 'a',
      position: 0,
      text: 'Ask about Rome again #followup',
      tags: ['followup'],
      ...done,
    });
  });

  it('makes it a plain Bullet when #followup is removed', () => {
    expect(update(open, 'Ask about Rome')).toMatchObject({ ...plain, tags: [] });
    expect(update(done, 'Ask about Rome')).toMatchObject(plain);
  });

  it('opens a Situation when #situation is added', () => {
    expect(update(plain, 'New job #situation')).toMatchObject({
      kind: 'situation',
      state: 'open',
      doneAt: null,
    });
  });

  it('drops empty Bullets, numbers the rest and opens new ones', () => {
    const result = updatedBullets(
      [
        { id: 'a', ...plain },
        { id: 'b', ...done },
        { id: 'c', ...plain },
      ],
      [
        { id: 'a', text: '  ' },
        { id: null, text: ' New #followup ' },
        { id: 'b', text: 'Old #followup' },
      ],
    );
    expect(result.bullets).toMatchObject([
      { id: null, position: 0, text: 'New #followup', ...open },
      { id: 'b', position: 1, ...done },
    ]);
    expect(result.removedIds).toEqual(['a', 'c']);
  });

  it('treats an unknown or repeated id as a new Bullet', () => {
    const { bullets } = updatedBullets(
      [{ id: 'a', ...done }],
      [
        { id: 'a', text: 'x #followup' },
        { id: 'a', text: 'y #followup' },
        { id: 'z', text: 'z' },
      ],
    );
    expect(bullets.map(({ id }) => id)).toEqual(['a', null, null]);
    expect(bullets[1]).toMatchObject(open);
  });
});

describe('which stored Bullet a text belongs to while editing', () => {
  const at = (text: string, cursor: number): EditorState => ({
    bullets: [text],
    ids: ['a'],
    focus: { index: 0, cursor },
  });

  it('stays with the first part on Return at the end', () => {
    expect(splitBullet(at('Rome', 4)).ids).toEqual(['a', null]);
  });

  it('goes with the text on Return at the start', () => {
    expect(splitBullet(at('Rome', 0)).ids).toEqual([null, 'a']);
  });

  it('goes with the Follow-up when its text is split, so it stays Done', () => {
    expect(splitBullet(at('Went to Rome ask more #followup', 12)).ids).toEqual([null, 'a']);
  });

  it('is the same again when a split is joined back', () => {
    for (const cursor of [0, 5, 12, 31]) {
      const split = splitBullet(at('Went to Rome ask more #followup', cursor));
      expect(backspaceAtStart(split)).toMatchObject({
        bullets: ['Went to Rome ask more #followup'],
        ids: ['a'],
      });
    }
  });

  it('is the one that has the Follow-up when two are joined', () => {
    const joined = backspaceAtStart({
      bullets: ['Loves jazz ', 'Ask #followup'],
      ids: ['a', 'b'],
      focus: { index: 1, cursor: 0 },
    });
    expect(joined.ids).toEqual(['b']);
  });

  describe('when an Open and a Done one are joined', () => {
    const join = (first: [string | null, string], second: [string | null, string]) =>
      backspaceAtStart({
        bullets: [first[1], second[1]],
        ids: [first[0], second[0]],
        doneIds: new Set(['done']),
        focus: { index: 1, cursor: 0 },
      }).ids;

    it('is the Open one, whichever comes first', () => {
      expect(join(['done', 'Rome #followup '], ['open', 'Job #followup'])).toEqual(['open']);
      expect(join(['open', 'Job #followup '], ['done', 'Rome #followup'])).toEqual(['open']);
    });

    it('is the Open one even if it is the Situation', () => {
      expect(join(['done', 'Rome #followup '], ['open', 'Job #situation'])).toEqual(['open']);
    });

    it('is a new, Open one if the Open one was not saved yet', () => {
      expect(join(['done', 'Rome #followup '], [null, 'Job #followup'])).toEqual([null]);
    });

    it('stays the Done one if the other is a plain Bullet', () => {
      expect(join(['plain', 'Loves jazz '], ['done', 'Rome #followup'])).toEqual(['done']);
    });
  });

  it('is not changed by a Tag chip', () => {
    expect(insertTag(at('Rome', 4), 'followup').ids).toEqual(['a']);
  });
});
