import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { ActionSheetIOS, Alert, Platform, ScrollView, Text } from 'react-native';

import BriefScreen from '../../app/friend/[id]';
import { listBriefNotes, setBulletDone } from '@/db/brief';
import {
  archiveFriend,
  countBeforeDelete,
  deleteFriend,
  getFriend,
  unarchiveFriend,
  type FriendListItem,
} from '@/db/friends';
import { hasUnfinishedEdit } from '@/db/drafts';
import { listImportantDates, type ImportantDate } from '@/db/importantDates';
import { deleteNote } from '@/db/notes';
import { listRelations } from '@/db/relations';
import type { BriefBullet, BriefNote } from '@/domain/brief';
import { friendDeleted, friendUnarchived, refreshDateReminders } from '@/notifications/reminders';
import { haptic } from '@/ui/haptics';
import { SnackbarHost, useSnackbar } from '@/ui/SnackbarHost';

const mockRouter = { push: jest.fn(), dismissTo: jest.fn() };
let mockParams: Record<string, string> = {};
const mockFocusEffects = new Set<() => void>();
const refocus = () => mockFocusEffects.forEach((effect) => effect());

jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual<typeof import('react')>('react');
  return {
    Stack: {
      Screen: ({ options }: { options: { headerRight?: () => React.ReactNode } }) =>
        options.headerRight?.() ?? null,
    },
    useRouter: () => mockRouter,
    useLocalSearchParams: () => mockParams,
    useFocusEffect: (effect: () => void | (() => void)) => {
      useEffect(() => {
        mockFocusEffects.add(effect);
        const blur = effect();
        return () => {
          mockFocusEffects.delete(effect);
          blur?.();
        };
      }, [effect]);
    },
  };
});
jest.mock('react-native-safe-area-context', () => {
  const { default: mock } = jest.requireActual('react-native-safe-area-context/jest/mock');
  return mock;
});
const mockDb = {};
jest.mock('expo-sqlite', () => ({ useSQLiteContext: () => mockDb }));
jest.mock('@/i18n/device', () => ({
  deviceFormatContext: () => ({ locale: 'en-GB', uses24hourClock: true, timeZone: 'UTC' }),
}));
jest.mock('@/ui/haptics', () => ({ haptic: jest.fn() }));
jest.mock('@/db/friends', () => ({
  getFriend: jest.fn(),
  archiveFriend: jest.fn(),
  unarchiveFriend: jest.fn(),
  countBeforeDelete: jest.fn(),
  deleteFriend: jest.fn(),
}));
jest.mock('@/notifications/reminders', () => ({
  friendDeleted: jest.fn(),
  friendUnarchived: jest.fn(async () => {}),
  refreshDateReminders: jest.fn(async () => {}),
}));
jest.mock('@/db/importantDates', () => ({ listImportantDates: jest.fn(async () => []) }));
jest.mock('@/db/relations', () => ({ listRelations: jest.fn(async () => []) }));
jest.mock('@/db/notes', () => ({ deleteNote: jest.fn() }));
jest.mock('@/db/drafts', () => ({ hasUnfinishedEdit: jest.fn(async () => false) }));
jest.mock('@/db/brief', () => ({ listBriefNotes: jest.fn(), setBulletDone: jest.fn() }));

const martin: FriendListItem = {
  id: 'f-1',
  name: 'Martín',
  archived: false,
  lastInTouch: '2026-12-22',
  hasNotes: true,
};

const plain = (id: string, text: string): BriefBullet => ({
  id,
  position: 0,
  text,
  kind: null,
  state: null,
  doneAt: null,
});
const open = (id: string, text: string) =>
  ({ id, position: 0, text, kind: 'followup', state: 'open', doneAt: null }) satisfies BriefBullet;
const done = (id: string, text: string, doneAt: string) =>
  ({ id, position: 0, text, kind: 'followup', state: 'done', doneAt }) satisfies BriefBullet;

const note = (id: string, spokeOn: string, ...bullets: BriefBullet[]): BriefNote => ({
  id,
  spokeOn,
  writtenAt: `${spokeOn}T12:00:00.000Z`,
  place: null,
  bullets: bullets.map((bullet, position) => ({ ...bullet, position })),
});

async function openBrief(notes: BriefNote[], friend: FriendListItem = martin) {
  jest.mocked(getFriend).mockResolvedValue(friend);
  jest.mocked(listBriefNotes).mockResolvedValue(notes);
  await render(<BriefScreen />, { wrapper: SnackbarHost });
  await screen.findByTestId('brief-followups');
}

const openItem = (id: string) => screen.queryByTestId(`open-item-${id}`);
const noteItem = (id: string) => screen.getByTestId(`note-item-${id}`);
const advance = (ms: number) => act(async () => jest.advanceTimersByTime(ms));

beforeEach(() => {
  jest.useFakeTimers({ now: new Date('2026-12-23T15:00:00Z') });
  jest.clearAllMocks();
  mockParams = { id: 'f-1', name: 'Martín' };
  jest.mocked(setBulletDone).mockResolvedValue(undefined);
});
afterEach(() => jest.useRealTimers());

describe('Brief', () => {
  it('shows the name and Last in touch, then each section in order', async () => {
    await openBrief([
      note('n-1', '2026-12-12', open('b-1', 'Ask about Rome #followup'), plain('b-2', 'New job')),
      note('n-2', '2026-12-02', plain('b-3', 'Moving #situation')),
    ]);
    expect(screen.getByText('Martín')).toBeOnTheScreen();
    expect(screen.getByText('in touch yesterday')).toBeOnTheScreen();
    expect(screen.getAllByRole('header').map((h) => h.props.children)).toEqual([
      'Martín',
      'Follow-ups',
      'Important dates',
      'Relations',
      'Notes',
    ]);
    expect(within(screen.getByTestId('brief-followups')).getByText('12 Dec')).toBeOnTheScreen();
    expect(screen.getByText('Spoke on 12 Dec')).toBeOnTheScreen();
    expect(openItem('b-1')).toHaveAccessibleName('Ask about Rome');
  });

  it('has no checkbox for #situation, which is an ordinary Tag', async () => {
    await openBrief([note('n-1', '2026-12-12', plain('b-1', 'Moving #situation'))]);
    expect(screen.queryAllByRole('checkbox')).toEqual([]);
    expect(screen.getByText('Nothing to follow up.')).toBeOnTheScreen();
    expect(screen.getByTestId('filter-tag-situation')).toBeOnTheScreen();
    expect(screen.queryByText(/Situations|ongoing/)).toBeNull();
  });

  it('fades a Follow-up from a Note more than 90 days old', async () => {
    await openBrief([
      note('n-1', '2026-07-04', open('b-1', 'Novel? #followup')),
      note('n-2', '2026-12-04', open('b-2', 'Rome? #followup')),
    ]);
    expect(within(openItem('b-1')!).getByText('from 4 Jul')).toBeOnTheScreen();
    expect(openItem('b-1')).toHaveAccessibleName('Novel?, from 4 Jul');
    expect(within(openItem('b-2')!).getByText('4 Dec')).toBeOnTheScreen();
  });

  it('marks a Sensitive Bullet in the open list and in its Note', async () => {
    await openBrief([note('n-1', '2026-12-12', open('b-1', 'IVF results #followup #sensitive'))]);
    for (const row of [openItem('b-1')!, noteItem('b-1')]) {
      expect(row).toHaveAccessibleName('Sensitive: IVF results');
      expect(
        within(row).getByTestId('sensitive-marker', { includeHiddenElements: true }),
      ).toBeTruthy();
    }
  });

  it('says so when there is nothing to follow up and no Notes', async () => {
    await openBrief([], { ...martin, lastInTouch: null, hasNotes: false });
    expect(screen.getByText('no notes yet')).toBeOnTheScreen();
    expect(screen.getByText('Nothing to follow up.')).toBeOnTheScreen();
    expect(screen.getByText('No notes about Martín yet.')).toBeOnTheScreen();
  });

  it("puts a Meetup's place in its Note's heading", async () => {
    await openBrief([{ ...note('n-1', '2026-12-02', plain('b-1', 'Hi')), place: 'Bar Lucía' }]);
    expect(screen.getByText('Spoke on 2 Dec · Bar Lucía')).toBeOnTheScreen();
  });

  describe('ticking', () => {
    const notes = [note('n-1', '2026-12-12', open('b-1', 'Ask about Rome #followup'))];

    it('strikes the item, lets it linger, then takes it off the open list', async () => {
      await openBrief(notes);
      await fireEvent.press(openItem('b-1')!);

      expect(setBulletDone).toHaveBeenCalledWith(mockDb, 'b-1', new Date('2026-12-23T15:00:00Z'));
      expect(openItem('b-1')).toBeChecked();
      expect(noteItem('b-1')).toBeChecked();
      expect(within(noteItem('b-1')).getByText('done 23 Dec')).toBeOnTheScreen();
      expect(screen.getByText('Follow-up done')).toBeOnTheScreen();
      expect(jest.mocked(haptic).mock.calls).toEqual([['selection']]);

      await advance(600);
      expect(openItem('b-1')).toBeNull();
      expect(screen.getByText('Nothing to follow up.')).toBeOnTheScreen();
      expect(noteItem('b-1')).toBeChecked();
    });

    it('goes back on the list with Undo', async () => {
      await openBrief(notes);
      await fireEvent.press(openItem('b-1')!);
      await advance(600);
      await fireEvent.press(screen.getByText('Undo'));
      expect(setBulletDone).toHaveBeenLastCalledWith(mockDb, 'b-1', null);
      expect(openItem('b-1')).not.toBeChecked();
      expect(screen.queryByTestId('snackbar')).toBeNull();
    });

    it('stays on the list when unticked while it lingers', async () => {
      await openBrief(notes);
      await fireEvent.press(openItem('b-1')!);
      await fireEvent.press(openItem('b-1')!);
      await advance(1000);
      expect(openItem('b-1')).not.toBeChecked();
    });

    it('opens a Done item again from its Note', async () => {
      await openBrief([
        note('n-1', '2026-12-12', done('b-1', 'Ask about Rome #followup', '2026-12-20T10:00:00Z')),
      ]);
      expect(openItem('b-1')).toBeNull();
      expect(within(noteItem('b-1')).getByText('done 20 Dec')).toBeOnTheScreen();
      await fireEvent.press(noteItem('b-1'));
      expect(setBulletDone).toHaveBeenCalledWith(mockDb, 'b-1', null);
      expect(openItem('b-1')).not.toBeChecked();
    });

    it('replaces "Note saved", so Undo is never underneath it', async () => {
      function Saved() {
        const showSnackbar = useSnackbar();
        return <Text onPress={() => showSnackbar('Note saved')}>save</Text>;
      }
      jest.mocked(getFriend).mockResolvedValue(martin);
      jest.mocked(listBriefNotes).mockResolvedValue(notes);
      await render(
        <>
          <BriefScreen />
          <Saved />
        </>,
        { wrapper: SnackbarHost },
      );
      await screen.findByTestId('brief-followups');
      await fireEvent.press(screen.getByText('save'));
      expect(screen.getByText('Note saved')).toBeOnTheScreen();

      await fireEvent.press(openItem('b-1')!);
      expect(screen.getAllByTestId('snackbar')).toHaveLength(1);
      expect(screen.queryByText('Note saved')).toBeNull();
      expect(screen.getByText('Undo')).toBeOnTheScreen();

      // Unticking takes back only "Follow-up done", not a message that came after it.
      await fireEvent.press(screen.getByText('save'));
      await fireEvent.press(openItem('b-1')!);
      expect(screen.getByText('Note saved')).toBeOnTheScreen();
    });

    it('takes Undo away when the Brief closes', async () => {
      jest.mocked(getFriend).mockResolvedValue(martin);
      jest.mocked(listBriefNotes).mockResolvedValue(notes);
      const { rerender } = await render(<BriefScreen />, { wrapper: SnackbarHost });
      await screen.findByTestId('brief-followups');
      await fireEvent.press(openItem('b-1')!);
      expect(screen.getByText('Undo')).toBeOnTheScreen();
      await rerender(<Text>Home</Text>);
      expect(screen.getByText('Home')).toBeOnTheScreen();
      expect(screen.queryByTestId('snackbar')).toBeNull();
    });

    it('reverts and says so when it could not be saved', async () => {
      await openBrief(notes);
      jest.mocked(setBulletDone).mockRejectedValueOnce(new Error('disk'));
      await fireEvent.press(openItem('b-1')!);
      await advance(1000);
      expect(openItem('b-1')).not.toBeChecked();
      expect(noteItem('b-1')).not.toBeChecked();
      expect(screen.getByText("Couldn't update. Try again.")).toBeOnTheScreen();
      expect(screen.queryByText('Undo')).toBeNull();
    });
  });

  it('shows 3 Notes in full, then 10 older ones at a time', async () => {
    const notes = Array.from({ length: 15 }, (_, i) =>
      note(`n-${i}`, `2026-11-${String(30 - i)}`, plain(`b-${i}`, `Bullet ${i}`)),
    );
    await openBrief(notes);
    const cards = () => screen.getAllByTestId('note-card').length;
    expect(cards()).toBe(3);
    await fireEvent.press(screen.getByText('Show more notes'));
    expect(cards()).toBe(13);
    expect(screen.getByText('Bullet 12')).toBeOnTheScreen();
    await fireEvent.press(screen.getByText('Show more notes'));
    expect(cards()).toBe(15);
    expect(screen.queryByText('Show more notes')).toBeNull();
  });

  it('long-press loads and highlights the source Note, even behind "Show more notes"', async () => {
    const recent = [1, 2, 3].map((i) => note(`n-${i}`, `2026-12-1${i}`, plain(`p-${i}`, 'Hi')));
    await openBrief([...recent, note('n-old', '2026-12-01', open('b-1', 'Rome #followup'))]);
    expect(screen.getAllByTestId('note-card')).toHaveLength(3);
    await fireEvent(openItem('b-1')!, 'longPress');
    expect(
      within(screen.getByTestId('note-card-highlighted')).getByText('Spoke on 1 Dec'),
    ).toBeOnTheScreen();
    expect(setBulletDone).not.toHaveBeenCalled();
    await advance(3000);
    expect(screen.queryByTestId('note-card-highlighted')).toBeNull();
  });

  describe('Tag filter', () => {
    const cards = () => screen.queryAllByTestId(/^note-card/);
    const chips = () =>
      screen.queryAllByTestId(/^filter-/).map((chip) => chip.props.accessibilityLabel);
    const day = (n: number) => `2026-12-${String(n).padStart(2, '0')}`;

    it('offers free-form Tags by use, and shows only the Notes with the one picked', async () => {
      await openBrief([
        note('n-1', day(12), plain('b-1', 'New job #work'), open('b-2', 'Visa #followup #home')),
        note('n-2', day(11), plain('b-3', 'Loves jazz')),
        note('n-3', day(10), plain('b-4', 'Boss is away #work'), plain('b-5', 'Not said')),
      ]);
      expect(chips()).toEqual(['All notes', 'Notes tagged work', 'Notes tagged home']);
      expect(screen.getByTestId('filter-all')).toBeSelected();

      await fireEvent.press(screen.getByTestId('filter-tag-work'));
      expect(screen.getByTestId('filter-tag-work')).toBeSelected();
      expect(screen.getByTestId('filter-all')).not.toBeSelected();
      expect(cards()).toHaveLength(2);
      expect(screen.queryByText('Loves jazz')).toBeNull();
      // The whole Note, not only the matching Bullet.
      expect(screen.getByText('Not said')).toBeOnTheScreen();

      await fireEvent.press(screen.getByTestId('filter-tag-home'));
      expect(cards()).toHaveLength(1);
      await fireEvent.press(screen.getByTestId('filter-all'));
      expect(cards()).toHaveLength(3);
    });

    it('leaves the open lists alone', async () => {
      await openBrief([
        note('n-1', day(12), plain('b-1', 'New job #work')),
        note('n-2', day(11), open('b-2', 'Rome #followup')),
        note('n-3', day(10), open('b-3', 'Paris #followup')),
      ]);
      await fireEvent.press(screen.getByTestId('filter-tag-work'));
      expect(cards()).toHaveLength(1);
      expect(openItem('b-2')).toBeOnTheScreen();
      expect(openItem('b-3')).toBeOnTheScreen();
    });

    it('is not there without free-form Tags', async () => {
      await openBrief([note('n-1', day(12), open('b-1', 'IVF #followup #sensitive'))]);
      expect(chips()).toEqual([]);
    });

    it('shows 3, then 10 more of the matching Notes, from the top again for each Tag', async () => {
      await openBrief(
        Array.from({ length: 28 }, (_, i) =>
          note(`n-${i}`, day(28 - i), plain(`b-${i}`, i % 2 ? 'Hi #work' : 'Hi #home')),
        ),
      );
      await fireEvent.press(screen.getByText('Show more notes'));
      expect(cards()).toHaveLength(13);
      await fireEvent.press(screen.getByTestId('filter-tag-work'));
      expect(cards()).toHaveLength(3);
      await fireEvent.press(screen.getByText('Show more notes'));
      expect(cards()).toHaveLength(13);
      await fireEvent.press(screen.getByText('Show more notes'));
      expect(cards()).toHaveLength(14);
      expect(screen.queryByText('Show more notes')).toBeNull();
    });

    it('keeps the Notes shown so far when the picked chip is tapped again', async () => {
      await openBrief(
        Array.from({ length: 20 }, (_, i) => note(`n-${i}`, day(28 - i), plain(`b-${i}`, '#work'))),
      );
      await fireEvent.press(screen.getByText('Show more notes'));
      await fireEvent.press(screen.getByTestId('filter-all'));
      expect(cards()).toHaveLength(13);
      await fireEvent.press(screen.getByTestId('filter-tag-work'));
      await fireEvent.press(screen.getByText('Show more notes'));
      await fireEvent.press(screen.getByTestId('filter-tag-work'));
      expect(cards()).toHaveLength(13);
    });

    it('clears when a long-press asks for a Note it hides, and scrolls once it is there', async () => {
      const scrollTo = jest.spyOn(
        (ScrollView as unknown as { prototype: { scrollTo: (to: object) => void } }).prototype,
        'scrollTo',
      );
      const layout = (y: number) =>
        fireEvent(cards().at(-1)!, 'layout', { nativeEvent: { layout: { y, height: 80 } } });
      await openBrief([
        note('n-1', day(12), plain('b-1', 'New job #work')),
        note('n-2', day(11), open('b-2', 'Rome #followup')),
      ]);
      await layout(300);
      await fireEvent.press(screen.getByTestId('filter-tag-work'));
      await fireEvent(openItem('b-2')!, 'longPress');
      expect(screen.getByTestId('filter-all')).toBeSelected();
      expect(
        within(screen.getByTestId('note-card-highlighted')).getByText('Spoke on 11 Dec'),
      ).toBeOnTheScreen();
      // Not to where it was before the filter: it may have moved.
      expect(scrollTo).not.toHaveBeenCalled();
      await layout(340);
      expect(scrollTo).toHaveBeenCalledWith({ y: 340, animated: true });
      scrollTo.mockRestore();
    });

    it('says so when the last Note with the Tag is gone, and can show all', async () => {
      const other = note('n-2', day(11), plain('b-2', 'Loves jazz'));
      await openBrief([note('n-1', day(12), plain('b-1', 'New job #work')), other]);
      await fireEvent.press(screen.getByTestId('filter-tag-work'));
      jest.mocked(listBriefNotes).mockResolvedValue([other]);
      await act(async () => refocus());
      expect(screen.getByText('No notes tagged #work.')).toBeOnTheScreen();
      await fireEvent.press(screen.getByText('Show all'));
      expect(screen.getByText('Loves jazz')).toBeOnTheScreen();
      expect(screen.queryByText('No notes tagged #work.')).toBeNull();
    });
  });

  it('opens Capture for this Friend from "Add note" and shows the new Note on return', async () => {
    await openBrief([]);
    await fireEvent.press(screen.getByText('Add note'));
    // What Capture does with the route is tested in brief-add-note.test.tsx.
    expect(mockRouter.push).toHaveBeenCalledTimes(1);
    jest
      .mocked(listBriefNotes)
      .mockResolvedValue([note('n-1', '2026-12-23', plain('b-1', 'Got the job'))]);
    await act(async () => refocus());
    expect(screen.getByText('Got the job')).toBeOnTheScreen();
  });

  it('shows the name at once while the Brief loads', async () => {
    jest.mocked(getFriend).mockReturnValue(new Promise(() => {}));
    jest.mocked(listBriefNotes).mockReturnValue(new Promise(() => {}));
    await render(<BriefScreen />, { wrapper: SnackbarHost });
    expect(screen.getByText('Martín')).toBeOnTheScreen();
    expect(screen.queryByTestId('brief-followups')).toBeNull();
  });

  it('says when the Friend is gone and leads Home', async () => {
    jest.mocked(getFriend).mockResolvedValue(null);
    jest.mocked(listBriefNotes).mockResolvedValue([]);
    await render(<BriefScreen />, { wrapper: SnackbarHost });
    expect(
      await screen.findByText("This friend isn't in your notebook any more."),
    ).toBeOnTheScreen();
    expect(screen.queryByText('Add note')).toBeNull();
    await fireEvent.press(screen.getByText('Go home'));
    expect(mockRouter.dismissTo).toHaveBeenCalledWith('/');
  });

  it('offers to try again when the Brief could not be read', async () => {
    jest.mocked(getFriend).mockResolvedValue(martin);
    jest.mocked(listBriefNotes).mockRejectedValueOnce(new Error('disk'));
    await render(<BriefScreen />, { wrapper: SnackbarHost });
    expect(await screen.findByText("Couldn't load Martín's brief.")).toBeOnTheScreen();
    jest.mocked(listBriefNotes).mockResolvedValue([]);
    await fireEvent.press(screen.getByText('Try again'));
    expect(await screen.findByText('Nothing to follow up.')).toBeOnTheScreen();
    expect(screen.queryByText("Couldn't load Martín's brief.")).toBeNull();
  });

  it('says when the Friend is Archived and can unarchive them', async () => {
    await openBrief([], { ...martin, archived: true });
    expect(screen.getByText('Martín is archived.')).toBeOnTheScreen();
    jest.mocked(unarchiveFriend).mockResolvedValue(undefined);
    jest.mocked(getFriend).mockResolvedValue(martin);
    await fireEvent.press(screen.getByText('Unarchive'));
    expect(unarchiveFriend).toHaveBeenCalledWith(mockDb, 'f-1');
    expect(screen.queryByText('Martín is archived.')).toBeNull();
    expect(screen.getByText('Martín is back on Home')).toBeOnTheScreen();
  });
});

describe("the Friend's menu", () => {
  const choose = async (label: string) => {
    const menu = jest.spyOn(ActionSheetIOS, 'showActionSheetWithOptions').mockReset();
    await fireEvent.press(screen.getByLabelText('More options'));
    const [{ options }, onPick] = menu.mock.calls[0]!;
    await act(async () => onPick(options.indexOf(label)));
    return options;
  };

  it('archives at once and goes Home, with Undo', async () => {
    await openBrief([]);
    expect(await choose('Archive')).toEqual(['Rename', 'Archive', 'Delete', 'Cancel']);
    expect(archiveFriend).toHaveBeenCalledWith(mockDb, 'f-1');
    expect(refreshDateReminders).toHaveBeenCalledWith(mockDb);
    expect(mockRouter.dismissTo).toHaveBeenCalledWith('/');
    expect(screen.getByText('Martín archived')).toBeOnTheScreen();
    await fireEvent.press(screen.getByText('Undo'));
    expect(unarchiveFriend).toHaveBeenCalledWith(mockDb, 'f-1');
  });

  it('stays, and says so, when archiving fails', async () => {
    jest.mocked(archiveFriend).mockRejectedValueOnce(new Error('disk'));
    await openBrief([]);
    await choose('Archive');
    expect(screen.getByText("Couldn't update. Try again.")).toBeOnTheScreen();
    expect(refreshDateReminders).not.toHaveBeenCalled();
    expect(mockRouter.dismissTo).not.toHaveBeenCalled();
  });

  it('offers Unarchive instead for an Archived friend; its Undo archives again', async () => {
    await openBrief([], { ...martin, archived: true });
    jest.mocked(getFriend).mockResolvedValue(martin);
    expect(await choose('Unarchive')).toEqual(['Rename', 'Unarchive', 'Delete', 'Cancel']);
    expect(friendUnarchived).toHaveBeenCalledWith(mockDb, 'f-1');
    expect(screen.queryByText('Martín is archived.')).toBeNull();
    jest.mocked(getFriend).mockResolvedValue({ ...martin, archived: true });
    await fireEvent.press(screen.getByText('Undo'));
    expect(archiveFriend).toHaveBeenCalledWith(mockDb, 'f-1');
    expect(screen.getByText('Martín is archived.')).toBeOnTheScreen();
  });

  it('opens Rename', async () => {
    const menu = jest.spyOn(ActionSheetIOS, 'showActionSheetWithOptions').mockReset();
    await openBrief([]);
    await fireEvent.press(screen.getByLabelText('More options'));
    const [{ title, options }, onPick] = menu.mock.calls[0]!;
    expect(title).toBe('Martín');
    await act(async () => onPick(options.indexOf('Rename')));
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/friend/[id]/rename',
      params: { id: 'f-1' },
    });
  });

  describe('Delete', () => {
    const alert = jest.spyOn(Alert, 'alert');
    const meetups = { deletedMeetupIds: ['m-1'], keptMeetupIds: ['m-2'] };
    beforeEach(() => {
      alert.mockReset();
      jest
        .mocked(countBeforeDelete)
        .mockResolvedValue({ notes: 14, importantDates: 0, upcomingMeetups: 2, drafts: 0 });
      jest.mocked(deleteFriend).mockResolvedValue(meetups);
      jest.mocked(friendDeleted).mockResolvedValue();
    });
    const answer = (label: string) =>
      act(async () => alert.mock.lastCall![2]!.find(({ text }) => text === label)!.onPress!());

    it.each([
      [
        14,
        2,
        'Delete Martín and 14 notes?',
        /^Their relations, important dates .+ undone\.\n.+ 2 upcoming meetups\.$/,
      ],
      [
        1,
        1,
        'Delete Martín and 1 note?',
        /^Their relations, important dates .+ undone\.\n.+ 1 upcoming meetup\.$/,
      ],
      [0, 0, 'Delete Martín?', /^This can't be undone\.$/],
    ])('asks first, with %i Notes and %i Meetups', async (notes, upcomingMeetups, title, body) => {
      jest
        .mocked(countBeforeDelete)
        .mockResolvedValue({ notes, importantDates: 0, upcomingMeetups, drafts: 0 });
      await openBrief([]);
      await choose('Delete');
      expect(alert.mock.lastCall![0]).toBe(title);
      expect(alert.mock.lastCall![1]).toMatch(body);
      await answer('Cancel');
      expect(deleteFriend).not.toHaveBeenCalled();
      expect(mockRouter.dismissTo).not.toHaveBeenCalled();
    });

    it('says that Important dates go too, also without Notes', async () => {
      jest
        .mocked(countBeforeDelete)
        .mockResolvedValue({ notes: 0, importantDates: 1, upcomingMeetups: 0, drafts: 0 });
      await openBrief([]);
      await choose('Delete');
      expect(alert.mock.lastCall!.slice(0, 2)).toEqual([
        'Delete Martín?',
        "Their relations, important dates and follow-ups go too. This can't be undone.",
      ]);
    });

    it.each([
      [1, 'Your draft about them goes too.'],
      [2, 'Your 2 drafts about them go too.'],
    ])('says that Drafts go too (%i)', async (drafts, line) => {
      jest
        .mocked(countBeforeDelete)
        .mockResolvedValue({ notes: 0, importantDates: 0, upcomingMeetups: 0, drafts });
      await openBrief([]);
      await choose('Delete');
      expect(alert.mock.lastCall![1]).toBe(`This can't be undone.\n${line}`);
    });

    it('deletes them, updates the notifications and goes Home', async () => {
      await openBrief([]);
      await choose('Delete');
      await answer('Delete');
      expect(deleteFriend).toHaveBeenCalledWith(mockDb, 'f-1');
      expect(friendDeleted).toHaveBeenCalledWith(mockDb, meetups);
      expect(mockRouter.dismissTo).toHaveBeenCalledWith('/');
      expect(screen.getByText('Martín deleted')).toBeOnTheScreen();
      expect(screen.queryByText('Undo')).toBeNull();
    });

    it('stays, and says so, when deleting fails', async () => {
      jest.mocked(deleteFriend).mockRejectedValueOnce(new Error('disk'));
      await openBrief([]);
      await choose('Delete');
      await answer('Delete');
      expect(screen.getByText("Couldn't update. Try again.")).toBeOnTheScreen();
      expect(friendDeleted).not.toHaveBeenCalled();
      expect(mockRouter.dismissTo).not.toHaveBeenCalled();
    });
  });

  it('opens below the button on Android, where a dialog has no room for it', async () => {
    const os = jest.replaceProperty(Platform, 'OS', 'android');
    await openBrief([]);
    await fireEvent.press(screen.getByLabelText('More options'));
    expect(screen.getAllByRole('menuitem')).toHaveLength(3);
    await fireEvent.press(screen.getByTestId('menu-backdrop'));
    expect(screen.queryByRole('menuitem')).toBeNull();
    await fireEvent.press(screen.getByLabelText('More options'));
    await fireEvent.press(screen.getByText('Archive'));
    expect(screen.queryByRole('menuitem')).toBeNull();
    expect(archiveFriend).toHaveBeenCalledWith(mockDb, 'f-1');
    os.restore();
  });

  it('is not there for a Friend who is gone', async () => {
    jest.mocked(getFriend).mockResolvedValue(null);
    await render(<BriefScreen />, { wrapper: SnackbarHost });
    await screen.findByText("This friend isn't in your notebook any more.");
    expect(screen.queryByLabelText('More options')).toBeNull();
  });
});

describe("a Note's menu", () => {
  const menu = jest.spyOn(ActionSheetIOS, 'showActionSheetWithOptions');
  const alert = jest.spyOn(Alert, 'alert');
  beforeEach(() => {
    menu.mockReset();
    alert.mockReset();
    mockParams = { id: 'f-1' };
    jest.mocked(getFriend).mockResolvedValue(martin);
    jest
      .mocked(listBriefNotes)
      .mockResolvedValue([note('n-1', '2026-12-12', plain('b-1', 'Loves jazz'))]);
  });

  const choose = async (label: string) => {
    await render(
      <SnackbarHost>
        <BriefScreen />
      </SnackbarHost>,
    );
    await fireEvent.press(await screen.findByLabelText(/^More options, Spoke on 12 Dec/));
    const [{ options }, onPick] = menu.mock.calls[0]!;
    await act(async () => onPick(options.indexOf(label)));
  };

  it('opens it in Capture', async () => {
    await choose('Edit note');
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/capture',
      params: { noteId: 'n-1' },
    });
  });

  it('opens a menu on Android, with Delete last', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    await render(<BriefScreen />);
    await fireEvent.press(await screen.findByTestId('note-more-n-1'));
    const items = screen.getAllByRole('menuitem');
    expect(items).toHaveLength(2);
    expect(items[1]).toHaveTextContent('Delete note');
    expect(alert).not.toHaveBeenCalled();
    await fireEvent.press(items[0]!);
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/capture',
      params: { noteId: 'n-1' },
    });
    expect(screen.queryByRole('menuitem')).toBeNull();
    jest.replaceProperty(Platform, 'OS', 'ios');
  });

  it('says that an unfinished edit goes too', async () => {
    jest.mocked(hasUnfinishedEdit).mockResolvedValueOnce(true);
    await choose('Delete note');
    expect(alert.mock.lastCall![1]).toBe('Its follow-ups and your draft go too.');
  });

  it('deletes it only after asking, and it leaves the Brief', async () => {
    await choose('Delete note');
    const [title, message, buttons] = alert.mock.calls[0]!;
    expect([title, message]).toEqual(['Delete this note?', 'Its follow-ups go too.']);
    expect(deleteNote).not.toHaveBeenCalled();
    jest.mocked(deleteNote).mockResolvedValue();
    jest.mocked(listBriefNotes).mockResolvedValue([]);
    await act(async () => buttons!.find(({ text }) => text === 'Delete')!.onPress!());
    expect(deleteNote).toHaveBeenCalledWith(mockDb, 'n-1');
    expect(await screen.findByText('Note deleted')).toBeOnTheScreen();
    expect(screen.queryByText('Loves jazz')).toBeNull();
  });
});

describe('Relations', () => {
  const none = { relation: null, note: null };
  beforeEach(() => {
    mockParams = { id: 'f-1' };
    jest.mocked(getFriend).mockResolvedValue(martin);
    jest
      .mocked(listBriefNotes)
      .mockResolvedValue([note('n-1', '2026-12-12', plain('b-1', 'Met Luis #person'))]);
  });
  afterEach(() => jest.mocked(listRelations).mockResolvedValue([]));

  it('shows them in order between Follow-ups and Notes, and opens one to edit', async () => {
    jest.mocked(listRelations).mockResolvedValue([
      { id: 'r-1', name: 'Sofía', relation: 'daughter', note: 'born 2022' },
      { id: 'r-2', name: 'Bruno', ...none },
    ]);
    await render(<BriefScreen />);
    const section = within(await screen.findByTestId('brief-relations'));
    expect(section.getByText('Sofía · daughter')).toBeOnTheScreen();
    expect(section.getByText('born 2022')).toBeOnTheScreen();
    expect(section.getAllByRole('button').map((row) => row.props.accessibilityLabel)).toEqual([
      'Add relation',
      'Sofía, daughter, born 2022',
      'Bruno',
    ]);
    const headings = screen.getAllByRole('header').map((heading) => heading.props.children);
    expect(headings.slice(-4)).toEqual(['Follow-ups', 'Important dates', 'Relations', 'Notes']);
    await fireEvent.press(section.getByText('Sofía · daughter'));
    expect(mockRouter.push).toHaveBeenLastCalledWith({
      pathname: '/relation',
      params: { friendId: 'f-1', relationId: 'r-1' },
    });
  });

  it('has room for "+ Add" below the title when large text needs it', async () => {
    await openBrief([]);
    expect(screen.getByTestId('heading-relations')).toHaveStyle({ flexWrap: 'wrap' });
  });

  it('suggests nothing from Notes, and offers to add the first', async () => {
    await render(<BriefScreen />);
    const section = within(await screen.findByTestId('brief-relations'));
    expect(
      section.getByText("No relations yet. Add the people in Martín's life you want to remember."),
    ).toBeOnTheScreen();
    expect(section.queryByText(/Luis/)).toBeNull();
    await fireEvent.press(section.getByLabelText('Add relation'));
    expect(mockRouter.push).toHaveBeenLastCalledWith({
      pathname: '/relation',
      params: { friendId: 'f-1' },
    });
  });
});

describe('Important dates', () => {
  const date = (id: string, extra: Partial<ImportantDate>): ImportantDate => {
    const base = { id, kind: 'other', label: null, month: 3, day: 14, year: null } as const;
    return { ...base, ...extra };
  };
  const day = (inDays: number) => {
    const then = new Date();
    then.setDate(then.getDate() + inDays);
    return { month: then.getMonth() + 1, day: then.getDate(), year: then.getFullYear() - 28 };
  };
  const rows = () => screen.getAllByTestId(/^date-row-/).map((r) => r.props.accessibilityLabel);

  it('invites to add one', async () => {
    await openBrief([]);
    expect(
      screen.getByText(
        "No important dates yet. Add Martín's birthday to get a reminder on the day.",
      ),
    ).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Add important date' }));
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/important-date',
      params: { friendId: 'f-1' },
    });
  });

  it('lists them soonest first, and opens one to edit', async () => {
    jest
      .mocked(listImportantDates)
      .mockResolvedValueOnce([
        date('d-1', { label: 'Moved in', ...day(60) }),
        date('d-2', { label: 'Exam', ...day(5), year: null }),
        date('d-3', { kind: 'birthday', ...day(1) }),
      ]);
    await openBrief([]);
    expect(rows()).toEqual([
      expect.stringMatching(/^Birthday, \d+ \w+, tomorrow, turns 28$/),
      expect.stringMatching(/^Exam, \d+ \w+, in 5 days$/),
      expect.stringMatching(/^Moved in, \d+ \w+, 28 years$/),
    ]);
    expect(screen.getByText('tomorrow · turns 28')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('date-row-1'));
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/important-date',
      params: { friendId: 'f-1', dateId: 'd-2' },
    });
  });

  it('scrolls to them once when opened from a reminder, and again for the next', async () => {
    const scrollTo = jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation(() => {});
    try {
      const layOut = async () => {
        await fireEvent(screen.getByTestId('brief-dates'), 'layout', {
          nativeEvent: { layout: { y: 300 } },
        });
        await fireEvent(screen.getByTestId('brief-scroll'), 'contentSizeChange', 400, 900);
      };
      mockParams = { id: 'f-1', scrollToDates: '1' };
      jest.mocked(getFriend).mockResolvedValue(martin);
      jest.mocked(listBriefNotes).mockResolvedValue([]);
      const { rerender } = await render(<BriefScreen />);
      await screen.findByTestId('brief-dates');
      expect(scrollTo).not.toHaveBeenCalled();
      await layOut();
      await layOut();
      expect(scrollTo).toHaveBeenCalledTimes(1);
      expect(scrollTo).toHaveBeenCalledWith({ y: 300, animated: true });
      mockParams = { id: 'f-1', scrollToDates: '2' };
      await rerender(<BriefScreen />);
      expect(scrollTo).toHaveBeenCalledTimes(2);
    } finally {
      scrollTo.mockRestore();
      mockParams = {};
    }
  });
});
