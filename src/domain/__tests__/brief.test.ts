import {
  assembleBrief,
  assembleCombinedBrief,
  briefNotesPage,
  FADED_AFTER_DAYS,
  type BriefNote,
} from '../brief';
import { parseBullet, reconcileBulletState } from '../tags';

const TODAY = '2026-12-23';
const DONE_AT = '2026-12-20T18:30:00.000Z';

/** A Note as stored: each Bullet's kind and state follow from its text, as on save. */
function note(
  id: string,
  spokeOn: string,
  texts: readonly string[],
  { writtenAt = `${spokeOn}T21:00:00.000Z`, done = [] as readonly number[] } = {},
): BriefNote {
  return {
    id,
    spokeOn,
    writtenAt,
    bullets: texts.map((text, position) => {
      const state = reconcileBulletState(null, parseBullet(text).kind);
      return {
        id: `${id}-${position}`,
        position,
        text,
        ...(state.kind !== null && done.includes(position)
          ? { kind: state.kind, state: 'done' as const, doneAt: DONE_AT }
          : state),
      };
    }),
  };
}

const brief = (notes: readonly BriefNote[], tag: string | null = null) =>
  assembleBrief({ notes, relations: [], today: TODAY, tag });
const ids = (items: readonly { bulletId: string }[]) => items.map((item) => item.bulletId);
const noteIds = (page: { notes: readonly { id: string }[] }) => page.notes.map(({ id }) => id);

/** `count` Notes on consecutive days, oldest first: n1, n2, … */
const manyNotes = (count: number) =>
  Array.from({ length: count }, (_, i) =>
    note(`n${i + 1}`, `2026-11-${String(i + 1).padStart(2, '0')}`, ['hello']),
  );

describe('assembleBrief', () => {
  it('returns empty sections for a Friend with no Notes', () => {
    expect(brief([])).toEqual({
      followUps: [],
      situations: [],
      relations: [],
      filterTags: [],
      notes: { notes: [], hasMore: false },
    });
  });

  it('separates Open Follow-ups and Situations, with what a row needs to show', () => {
    const result = brief([
      note('n', '2026-12-12', ['new job', '#followup ask about it', 'moving #situation']),
    ]);
    expect(result.followUps).toEqual([
      {
        bulletId: 'n-1',
        noteId: 'n',
        text: '#followup ask about it',
        spokeOn: '2026-12-12',
        sensitive: false,
        faded: false,
      },
    ]);
    expect(ids(result.situations)).toEqual(['n-2']);
    expect(noteIds(result.notes)).toEqual(['n']);
  });

  it('passes Relations through unchanged', () => {
    const relations = [
      { id: 'r2', name: 'Sofía' },
      { id: 'r1', name: 'Ana' },
    ];
    expect(assembleBrief({ notes: [], relations, today: TODAY }).relations).toBe(relations);
  });

  it('orders open items by Spoke on, then written_at, then Bullet position', () => {
    const late = { writtenAt: '2026-12-12T22:00:00.000Z' };
    const early = { writtenAt: '2026-12-12T08:00:00.000Z' };
    // Written last, but about the oldest conversation.
    const backdated = { writtenAt: '2026-12-22T08:00:00.000Z' };
    const latest = note('late', '2026-12-12', ['#followup a', '#followup b'], late);
    const shuffled = { ...latest, bullets: [...latest.bullets].reverse() };
    const result = brief([
      note('old', '2026-12-01', ['#followup', '#situation'], backdated),
      note('early', '2026-12-12', ['#followup', '#situation'], early),
      shuffled,
    ]);
    expect(ids(result.followUps)).toEqual(['late-0', 'late-1', 'early-0', 'old-0']);
    expect(ids(result.situations)).toEqual(['early-1', 'old-1']);
  });

  it('lists a Bullet tagged both ways only under Follow-ups', () => {
    const result = brief([note('n', '2026-12-12', ['#situation #followup surgery'])]);
    expect(ids(result.followUps)).toEqual(['n-0']);
    expect(result.situations).toEqual([]);
  });

  it('fades Open Follow-ups older than 90 days, never Situations', () => {
    expect(FADED_AFTER_DAYS).toBe(90);
    const result = brief([
      note('day90', '2026-09-24', ['#followup', '#situation']),
      note('day91', '2026-09-23', ['#followup', '#situation']),
    ]);
    expect(result.followUps.map(({ noteId, faded }) => [noteId, faded])).toEqual([
      ['day90', false],
      ['day91', true],
    ]);
    expect(result.situations.map(({ faded }) => faded)).toEqual([false, false]);
  });

  it('keeps Done items out of the open lists but in their Note with their done date', () => {
    const result = brief([
      note('n', '2026-12-12', ['#followup', '#situation', '#followup'], { done: [0, 1] }),
    ]);
    expect(ids(result.followUps)).toEqual(['n-2']);
    expect(result.situations).toEqual([]);
    expect(result.notes.notes[0]?.bullets).toMatchObject([
      { id: 'n-0', kind: 'followup', state: 'done', doneAt: DONE_AT },
      { id: 'n-1', kind: 'situation', state: 'done', doneAt: DONE_AT },
      { id: 'n-2', kind: 'followup', state: 'open', doneAt: null },
    ]);
  });

  it('flags Sensitive Bullets in the open lists and in their Note', () => {
    const result = brief([
      note('n', '2026-12-12', ['#followup #sensitive', '#situation #Sensitive', '#sensitive', 'x']),
    ]);
    expect(result.followUps[0]?.sensitive).toBe(true);
    expect(result.situations[0]?.sensitive).toBe(true);
    expect(result.notes.notes[0]?.bullets.map(({ sensitive }) => sensitive)).toEqual([
      true,
      true,
      true,
      false,
    ]);
  });

  it('keeps every open item, however old its Note', () => {
    const old = note('old', '2025-01-01', ['#followup']);
    const result = brief([old, ...manyNotes(5)]);
    expect(ids(result.followUps)).toEqual(['old-0']);
    expect(noteIds(result.notes)).toEqual(['n5', 'n4', 'n3']);
  });

  it('does not reorder the Notes it was given', () => {
    const notes = manyNotes(3);
    brief(notes);
    expect(notes.map(({ id }) => id)).toEqual(['n1', 'n2', 'n3']);
  });
});

describe('Notes paging', () => {
  it('starts with the 3 most recent Notes', () => {
    expect(brief(manyNotes(3)).notes.hasMore).toBe(false);
    const page = brief(manyNotes(4)).notes;
    expect(noteIds(page)).toEqual(['n4', 'n3', 'n2']);
    expect(page.hasMore).toBe(true);
  });

  it('orders Notes with the same Spoke on by written_at, newest first', () => {
    const page = briefNotesPage([
      note('early', '2026-12-12', ['x'], { writtenAt: '2026-12-12T08:00:00.000Z' }),
      note('late', '2026-12-12', ['x'], { writtenAt: '2026-12-13T08:00:00.000Z' }),
    ]);
    expect(noteIds(page)).toEqual(['late', 'early']);
  });

  it('puts the Bullets of a Note in position order', () => {
    const n = note('n', '2026-12-12', ['a', 'b']);
    const page = briefNotesPage([{ ...n, bullets: [...n.bullets].reverse() }]);
    expect(page.notes[0]?.bullets.map(({ text }) => text)).toEqual(['a', 'b']);
  });

  it('loads the next 10 on each "show more"', () => {
    const notes = manyNotes(15);
    const second = briefNotesPage(notes, { page: 1 });
    expect(second.notes).toHaveLength(10);
    expect(noteIds(second)[0]).toBe('n12');
    expect(second.hasMore).toBe(true);
    expect(briefNotesPage(notes, { page: 2 })).toMatchObject({
      notes: [{ id: 'n2' }, { id: 'n1' }],
      hasMore: false,
    });
  });

  it('has no more after an exactly full page, and is empty past the end', () => {
    expect(briefNotesPage(manyNotes(13), { page: 1 }).hasMore).toBe(false);
    expect(briefNotesPage(manyNotes(13), { page: 2 })).toEqual({ notes: [], hasMore: false });
  });
});

describe('Tag filter', () => {
  const notes = [
    note('a', '2026-12-01', ['#work #followup call', '#home']),
    note('b', '2026-12-02', ['#Work stuff', 'plain', '#sensitive #situation']),
    note('c', '2026-12-03', ['#call', '#followup']),
    note('d', '2026-12-04', ['#workshop']),
  ];

  it('pages only Notes with a Bullet carrying the Tag, whole', () => {
    const page = brief(notes, 'work').notes;
    expect(noteIds(page)).toEqual(['b', 'a']);
    expect(page.notes[0]?.bullets).toHaveLength(3);
  });

  it('pages the filtered Notes 3 then 10', () => {
    const tagged = manyNotes(8).map((n, i) => (i % 2 === 0 ? note(n.id, n.spokeOn, ['#work']) : n));
    const first = briefNotesPage(tagged, { tag: 'work' });
    expect(noteIds(first)).toEqual(['n7', 'n5', 'n3']);
    expect(first.hasMore).toBe(true);
    expect(noteIds(briefNotesPage(tagged, { tag: 'work', page: 1 }))).toEqual(['n1']);
  });

  it('leaves the open lists and the offered Tags as they are', () => {
    const { notes: _all, ...unfiltered } = brief(notes);
    const { notes: _some, ...filtered } = brief(notes, 'home');
    expect(filtered).toEqual(unfiltered);
  });

  it('offers free-form Tags by frequency then alphabetically, never fixed ones', () => {
    expect(brief(notes).filterTags).toEqual(['work', 'call', 'home', 'workshop']);
  });

  it('counts every Bullet that uses a Tag', () => {
    const result = brief([
      note('a', '2026-12-01', ['#many', '#many', '#many']),
      note('b', '2026-12-02', ['#few']),
      note('c', '2026-12-03', ['#few']),
    ]);
    expect(result.filterTags).toEqual(['many', 'few']);
  });
});

describe('assembleCombinedBrief', () => {
  it('returns one section per Friend, in the order added, with only their open items', () => {
    const martin = { id: 'm', name: 'Martín' };
    const ana = { id: 'a', name: 'Ana' };
    const sam = { id: 's', name: 'Sam' };
    const sections = assembleCombinedBrief({
      attendees: [
        {
          friend: martin,
          notes: [
            note('m1', '2026-07-04', ['#followup novel', '#followup done'], { done: [1] }),
            note('m2', '2026-12-12', ['#followup flat', '#situation surgery', 'plain']),
          ],
        },
        { friend: ana, notes: [note('a1', '2026-12-01', ['#followup #sensitive visa'])] },
        { friend: sam, notes: [] },
      ],
      today: TODAY,
    });

    expect(sections.map(({ friend }) => friend)).toEqual([martin, ana, sam]);
    expect(sections.map((section) => Object.keys(section).sort())).toEqual(
      Array(3).fill(['followUps', 'friend', 'situations']),
    );
    expect(sections[0]?.followUps.map(({ bulletId, faded }) => [bulletId, faded])).toEqual([
      ['m2-0', false],
      ['m1-0', true],
    ]);
    expect(ids(sections[0]?.situations ?? [])).toEqual(['m2-1']);
    expect(sections[1]?.followUps).toMatchObject([{ bulletId: 'a1-0', sensitive: true }]);
    expect(sections[2]).toEqual({ friend: sam, followUps: [], situations: [] });
  });
});
