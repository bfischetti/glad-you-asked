import { FIXED_TAGS, isFixedTag, parseBullet, reconcileBulletState } from '../tags';

const DONE_AT = '2026-12-20T18:30:00.000Z';

describe('parseBullet', () => {
  it('reads a Follow-up', () => {
    expect(parseBullet('#followup ask how the apartment search went')).toEqual({
      tags: ['followup'],
      kind: 'followup',
      sensitive: false,
    });
  });

  it('reads a Situation', () => {
    expect(parseBullet("Mum's surgery next week #situation")).toEqual({
      tags: ['situation'],
      kind: 'situation',
      sensitive: false,
    });
  });

  it.each(['', 'started at the new job'])('finds no Tags in %j', (text) => {
    expect(parseBullet(text)).toEqual({ tags: [], kind: null, sensitive: false });
  });

  it.each([
    ['at the start', '#work is busy', ['work']],
    ['after a space', 'busy at #work', ['work']],
    ['after a tab or newline', 'busy\t#work\n#home', ['work', 'home']],
    ['with accents', '#cumpleaños de #sofía', ['cumpleaños', 'sofía']],
    ['in other scripts', '#работа #日本 #हिन्दी', ['работа', '日本', 'हिन्दी']],
    ['with digits, _ and -', '#2026 #book_club #follow-up', ['2026', 'book_club', 'follow-up']],
  ])('reads a Tag %s', (_label, text, tags) => {
    expect(parseBullet(text).tags).toEqual(tags);
  });

  it.each([
    ['#work,', 'work'],
    ['#work.', 'work'],
    ['#work!?', 'work'],
    ['#work)', 'work'],
    ['#work: busy', 'work'],
    ['#work- busy', 'work'],
  ])('leaves trailing punctuation out of the Tag in %j', (text, tag) => {
    expect(parseBullet(text).tags).toEqual([tag]);
  });

  it.each(['learning C#', 'a#b', '(#work)', '##work', '#', '# work', '#-', '#!', '#️⃣ one'])(
    'finds no Tag in %j',
    (text) => {
      expect(parseBullet(text).tags).toEqual([]);
    },
  );

  it('ends a Tag at a second # inside the word', () => {
    expect(parseBullet('#work#home').tags).toEqual(['work']);
  });

  it.each([
    ['#FollowUp', 'followup'],
    ['#SITUATION', 'situation'],
  ])('matches %s case-insensitively', (text, tag) => {
    expect(parseBullet(text)).toMatchObject({ tags: [tag], kind: tag });
  });

  it('returns free-form Tags in lowercase', () => {
    expect(parseBullet('#Work #ÁNIMO').tags).toEqual(['work', 'ánimo']);
  });

  it('treats composed and decomposed accents as the same Tag', () => {
    expect(parseBullet('#caf\u00e9 #cafe\u0301').tags).toEqual(['caf\u00e9']);
  });

  it('returns each Tag once, in first-appearance order', () => {
    expect(parseBullet('#work #followup #Work #call #followup').tags).toEqual([
      'work',
      'followup',
      'call',
    ]);
  });

  it.each(['#followup #situation', '#situation #followup'])(
    'treats %j as a Follow-up, keeping both Tags',
    (text) => {
      const parsed = parseBullet(text);
      expect(parsed.kind).toBe('followup');
      expect([...parsed.tags].sort()).toEqual(['followup', 'situation']);
    },
  );

  it.each([
    ['#sensitive', null],
    ['#sensitive #followup', 'followup'],
    ['#situation #sensitive', 'situation'],
  ])('marks %j as Sensitive without changing its kind', (text, kind) => {
    expect(parseBullet(text)).toMatchObject({ sensitive: true, kind });
  });

  it('treats #person as an ordinary free-form Tag', () => {
    expect(parseBullet('#person Sofía')).toEqual({
      tags: ['person'],
      kind: null,
      sensitive: false,
    });
    expect(isFixedTag('person')).toBe(false);
  });
});

describe('fixed Tags', () => {
  it('lists the three fixed Tags', () => {
    expect(FIXED_TAGS).toEqual(['followup', 'situation', 'sensitive']);
    expect(FIXED_TAGS.every(isFixedTag)).toBe(true);
  });
});

describe('reconcileBulletState', () => {
  const none = { kind: null, state: null, doneAt: null } as const;
  const open = { kind: 'followup', state: 'open', doneAt: null } as const;
  const done = { kind: 'followup', state: 'done', doneAt: DONE_AT } as const;

  it.each([
    ['Open', open],
    ['Done', done],
    ['untracked', none],
  ])('clears the state of a previously %s Bullet that has no kind', (_label, previous) => {
    expect(reconcileBulletState(previous, null)).toEqual(none);
  });

  it.each(['followup', 'situation'] as const)('opens a Bullet that gains %s', (kind) => {
    expect(reconcileBulletState(none, kind)).toEqual({ kind, state: 'open', doneAt: null });
  });

  it('opens a new Bullet that has a kind', () => {
    expect(reconcileBulletState(null, 'followup')).toEqual(open);
  });

  it('leaves a new Bullet without a kind untracked', () => {
    expect(reconcileBulletState(null, null)).toEqual(none);
  });

  it('keeps the state and done date when the kind is unchanged', () => {
    expect(reconcileBulletState(open, 'followup')).toEqual(open);
    expect(reconcileBulletState(done, 'followup')).toEqual(done);
  });

  it('keeps the state and done date when switching between Follow-up and Situation', () => {
    expect(reconcileBulletState(done, 'situation')).toEqual({ ...done, kind: 'situation' });
    expect(reconcileBulletState({ ...done, kind: 'situation' }, 'followup')).toEqual(done);
    expect(reconcileBulletState(open, 'situation')).toEqual({ ...open, kind: 'situation' });
  });

  it('starts Open again when a kind is removed and later added back', () => {
    const cleared = reconcileBulletState(done, null);
    expect(reconcileBulletState(cleared, 'followup')).toEqual(open);
  });
});
