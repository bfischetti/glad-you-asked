import { chipTags, FREE_FORM_CHIPS, insertTag } from '../tagChips';
import { parseBullet } from '../tags';

describe('chipTags', () => {
  const uses = (counts: Record<string, number>) =>
    Object.entries(counts).map(([tag, count]) => ({ tag, uses: count }));

  it('is only the three fixed Tags, in order, when there are no free-form ones', () => {
    expect(chipTags([])).toEqual(['followup', 'situation', 'sensitive']);
  });

  it('adds free-form Tags after them, most used first, ties alphabetical', () => {
    expect(chipTags(uses({ work: 2, call: 7, música: 2, book: 2 }))).toEqual([
      'followup',
      'situation',
      'sensitive',
      'call',
      'book',
      'música',
      'work',
    ]);
  });

  it('keeps the 5 most used', () => {
    expect(FREE_FORM_CHIPS).toBe(5);
    const tags = chipTags(uses({ a: 1, b: 2, c: 3, d: 4, e: 5, f: 6 }));
    expect(tags.slice(3)).toEqual(['f', 'e', 'd', 'c', 'b']);
  });

  it('never repeats a fixed Tag, however often it is used', () => {
    expect(chipTags(uses({ followup: 90, sensitive: 3, work: 1 }))).toEqual([
      'followup',
      'situation',
      'sensitive',
      'work',
    ]);
  });
});

describe('insertTag', () => {
  /** `|` marks the cursor. */
  const tap = (marked: string, tag = 'followup') => {
    const cursor = marked.indexOf('|');
    const next = insertTag(
      { bullets: [marked.replace('|', '')], focus: { index: 0, cursor } },
      tag,
    );
    const text = next.bullets[0] ?? '';
    return `${text.slice(0, next.focus.cursor)}|${text.slice(next.focus.cursor)}`;
  };

  it.each([
    ['|', '#followup |'],
    ['Ask about Rome|', 'Ask about Rome #followup |'],
    ['Ask about Rome |', 'Ask about Rome #followup |'],
    ['|ask about Rome', '#followup |ask about Rome'],
    ['Ask |about Rome', 'Ask #followup |about Rome'],
    ['Ask| about Rome', 'Ask #followup |about Rome'],
    ['#work|', '#work #followup |'],
  ])('puts it at the cursor with one space on each side: "%s"', (before, after) => {
    expect(tap(before)).toBe(after);
  });

  it('does nothing when the Bullet already has the Tag, in any case', () => {
    const state = { bullets: ['Ask #FollowUp'], focus: { index: 0, cursor: 13 } };
    expect(insertTag(state, 'followup')).toBe(state);
  });

  it('still inserts when the Bullet only has a longer Tag', () => {
    expect(tap('#workout|', 'work')).toBe('#workout #work |');
  });

  it('goes after selected text instead of replacing it', () => {
    const state = {
      bullets: ['Loves jazz a lot'],
      focus: { index: 0, cursor: 6, selectionEnd: 10 },
    };
    expect(insertTag(state, 'music')).toEqual({
      bullets: ['Loves jazz #music a lot'],
      focus: { index: 0, cursor: 18 },
    });
  });

  it('changes only the focused Bullet', () => {
    const state = { bullets: ['One', 'Two', 'Three'], focus: { index: 1, cursor: 3 } };
    expect(insertTag(state, 'call')).toEqual({
      bullets: ['One', 'Two #call ', 'Three'],
      focus: { index: 1, cursor: 10 },
    });
  });

  it('is read on save like a typed Tag', () => {
    const { bullets } = insertTag(
      { bullets: ['Surgery next week'], focus: { index: 0, cursor: 7 } },
      'situation',
    );
    expect(parseBullet(bullets[0] ?? '')).toMatchObject({ tags: ['situation'], kind: 'situation' });
  });
});
