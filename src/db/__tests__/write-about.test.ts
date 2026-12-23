/** @jest-environment node */
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { initDatabase } from '..';
import type { RepoDeps } from '../deps';
import { addFriend, getFriend, listFriends, unarchiveFriend } from '../friends';
import { saveStandaloneNote } from '../notes';
import { openTestDatabase } from '../testing/node-sqlite';

function fakeDeps(now = new Date(2026, 11, 23, 15, 0)): RepoDeps & { setNow(d: Date): void } {
  let n = 0;
  let current = now;
  return {
    now: () => current,
    newId: () => `id-${++n}`,
    setNow: (d) => {
      current = d;
    },
  };
}

async function notebook(path?: string) {
  const { db, raw } = openTestDatabase(path);
  await initDatabase(db);
  return { db, raw };
}

describe('addFriend', () => {
  it('creates a Friend with a tidy name and no Notes', async () => {
    const { db } = await notebook();
    const deps = fakeDeps();
    const ana = await addFriend(db, '  Ana   María ', deps);
    expect(ana).toEqual({
      id: 'id-1',
      name: 'Ana María',
      archived: false,
      lastInTouch: null,
      hasNotes: false,
    });
    expect(await getFriend(db, 'id-1')).toEqual(ana);
  });

  it('stores created_at as ISO-8601 UTC', async () => {
    const { db, raw } = await notebook();
    await addFriend(db, 'Ana', fakeDeps());
    const row = raw.prepare('SELECT created_at FROM friend').get() as { created_at: string };
    expect(row.created_at).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/);
  });

  it('rejects an empty name', async () => {
    const { db } = await notebook();
    await expect(addFriend(db, '   ', fakeDeps())).rejects.toThrow(/name/);
  });

  it('allows two Friends with the same name', async () => {
    const { db } = await notebook();
    const deps = fakeDeps();
    await addFriend(db, 'Martín', deps);
    await addFriend(db, 'Martín', deps);
    expect((await listFriends(db, deps)).map((f) => f.name)).toEqual(['Martín', 'Martín']);
  });
});

describe('listFriends', () => {
  it('includes Archived friends, marked, so search can offer to unarchive them', async () => {
    const { db, raw } = await notebook();
    const deps = fakeDeps();
    const ana = await addFriend(db, 'Ana', deps);
    raw
      .prepare('UPDATE friend SET archived_at = ? WHERE id = ?')
      .run(deps.now().toISOString(), ana.id);
    expect(await listFriends(db, deps)).toEqual([{ ...ana, archived: true }]);

    await unarchiveFriend(db, ana.id);
    expect(await listFriends(db, deps)).toEqual([ana]);
  });

  it('computes Last in touch from Standalone notes and past Meetups', async () => {
    const { db, raw } = await notebook();
    const deps = fakeDeps(new Date(2026, 11, 23, 15, 0));
    const ana = await addFriend(db, 'Ana', deps);
    const leo = await addFriend(db, 'Leo', deps);
    await saveStandaloneNote(db, { friendId: ana.id, spokeOn: '2026-12-01', bullets: ['x'] }, deps);
    const iso = (d: Date) => d.toISOString();
    const now = deps.now();
    raw
      .prepare('INSERT INTO meetup (id, starts_at, place, created_at) VALUES (?, ?, NULL, ?)')
      .run('m-past', iso(new Date(2026, 11, 20, 20, 0)), iso(now));
    raw
      .prepare('INSERT INTO meetup (id, starts_at, place, created_at) VALUES (?, ?, NULL, ?)')
      .run('m-future', iso(new Date(2026, 11, 30, 20, 0)), iso(now));
    for (const m of ['m-past', 'm-future']) {
      raw
        .prepare('INSERT INTO meetup_friend (meetup_id, friend_id, position) VALUES (?, ?, 0)')
        .run(m, leo.id);
    }

    const byName = Object.fromEntries((await listFriends(db, deps)).map((f) => [f.name, f]));
    expect(byName.Ana).toMatchObject({ lastInTouch: '2026-12-01', hasNotes: true });
    expect(byName.Leo).toMatchObject({ lastInTouch: '2026-12-20', hasNotes: false });
  });
});

describe('saveStandaloneNote', () => {
  it('stores a Standalone note with its Spoke on date, Bullet positions, Tags and Open state', async () => {
    const { db, raw } = await notebook();
    const deps = fakeDeps();
    const ana = await addFriend(db, 'Ana', deps);

    const noteId = await saveStandaloneNote(
      db,
      {
        friendId: ana.id,
        spokeOn: '2026-12-20',
        bullets: ['New job at the port', '', 'Ask how the move went #followup #flat', '  '],
      },
      deps,
    );

    expect(raw.prepare('SELECT * FROM note').all()).toEqual([
      {
        id: noteId,
        friend_id: ana.id,
        meetup_id: null,
        spoke_on: '2026-12-20',
        written_at: deps.now().toISOString(),
        updated_at: deps.now().toISOString(),
      },
    ]);
    expect(
      raw
        .prepare('SELECT position, text, kind, state, done_at FROM bullet ORDER BY position')
        .all(),
    ).toEqual([
      { position: 0, text: 'New job at the port', kind: null, state: null, done_at: null },
      {
        position: 1,
        text: 'Ask how the move went #followup #flat',
        kind: 'followup',
        state: 'open',
        done_at: null,
      },
    ]);
    expect(raw.prepare('SELECT tag FROM bullet_tag ORDER BY tag').all()).toEqual([
      { tag: 'flat' },
      { tag: 'followup' },
    ]);
  });

  it('saves nothing when every Bullet is empty, and the Friend stays', async () => {
    const { db, raw } = await notebook();
    const deps = fakeDeps();
    const ana = await addFriend(db, 'Ana', deps);

    const noteId = await saveStandaloneNote(
      db,
      { friendId: ana.id, spokeOn: '2026-12-23', bullets: ['', '   '] },
      deps,
    );

    expect(noteId).toBeNull();
    expect(raw.prepare('SELECT count(*) AS n FROM note').get()).toEqual({ n: 0 });
    expect(await getFriend(db, ana.id)).not.toBeNull();
  });

  it('refuses a Spoke on date in the future', async () => {
    const { db, raw } = await notebook();
    const deps = fakeDeps(new Date(2026, 11, 23, 15, 0));
    const ana = await addFriend(db, 'Ana', deps);
    await expect(
      saveStandaloneNote(db, { friendId: ana.id, spokeOn: '2026-12-24', bullets: ['x'] }, deps),
    ).rejects.toThrow(/future/);
    expect(raw.prepare('SELECT count(*) AS n FROM note').get()).toEqual({ n: 0 });
  });

  it('keeps the Note when the app is closed and opened again', async () => {
    const path = join(mkdtempSync(join(tmpdir(), 'gya-')), 'notebook.db');
    const deps = fakeDeps();
    const first = await notebook(path);
    const ana = await addFriend(first.db, 'Ana', deps);
    await saveStandaloneNote(
      first.db,
      { friendId: ana.id, spokeOn: '2026-12-23', bullets: ['Loves jazz'] },
      deps,
    );
    first.raw.close();

    const reopened = await notebook(path);
    expect(reopened.raw.prepare('SELECT text FROM bullet').all()).toEqual([{ text: 'Loves jazz' }]);
    expect((await listFriends(reopened.db, deps))[0]?.lastInTouch).toBe('2026-12-23');
    reopened.raw.close();
  });
});
