import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { ActionSheetIOS, Alert, AppState, Platform } from 'react-native';

import HomeScreen from '../../app/index';
import { listDrafts, type DraftListItem } from '@/db/drafts';
import { listFriends, type FriendListItem } from '@/db/friends';
import { listActiveImportantDates, type FriendsImportantDate } from '@/db/importantDates';
import {
  deleteMeetup,
  listMeetupNoteFriends,
  listUpcomingMeetups,
  type Meetup,
} from '@/db/meetups';
import { toLocalDate } from '@/domain/localDate';

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
let mockRefocus: () => void = () => {};

jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual<object>('react-native-safe-area-context'),
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual<typeof import('react')>('react');
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    // Renders the native header's title and right button in place.
    Stack: {
      Screen: ({ options }: { options: { title: string; headerRight: () => React.ReactNode } }) => (
        <View accessibilityLabel={options.title}>{options.headerRight()}</View>
      ),
    },
    useRouter: () => mockRouter,
    // Runs on mount like a first focus; tests call mockRefocus() to return to Home.
    useFocusEffect: (effect: () => void | (() => void)) => {
      mockRefocus = () => void effect();
      useEffect(() => effect(), [effect]);
    },
  };
});
const mockDb = {};
jest.mock('expo-sqlite', () => ({ useSQLiteContext: () => mockDb }));
jest.mock('@/db/friends', () => ({
  listFriends: jest.fn(),
  archiveFriend: jest.fn(),
  unarchiveFriend: jest.fn(),
}));
jest.mock('@/db/meetups', () => ({
  listUpcomingMeetups: jest.fn(),
  listMeetupNoteFriends: jest.fn(),
  deleteMeetup: jest.fn(),
}));
jest.mock('@/db/importantDates', () => ({ listActiveImportantDates: jest.fn(async () => []) }));
jest.mock('@/db/drafts', () => ({ listDrafts: jest.fn(async () => []) }));
jest.mock('@/notifications/reminders', () => ({ cancelReminders: async () => {} }));
jest.mock('@/ui/haptics', () => ({ haptic: jest.fn() }));
jest.mock('@/i18n/device', () => ({
  deviceFormatContext: () => ({ locale: 'en-GB', uses24hourClock: true }),
}));

const daysAgo = (n: number) => toLocalDate(new Date(Date.now() - n * 24 * 60 * 60 * 1000));

const friend = (
  name: string,
  lastInTouch: string | null,
  extra: Partial<FriendListItem> = {},
): FriendListItem => ({
  id: `f-${name}`,
  name,
  archived: false,
  lastInTouch,
  hasNotes: lastInTouch !== null,
  ...extra,
});

/** Each Friend row as read out, "name, second line", top to bottom. */
function friendRows() {
  return screen.getAllByTestId(/^friend-row-/).map((row) => row.props.accessibilityLabel);
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(listUpcomingMeetups).mockResolvedValue([]);
  jest.mocked(listDrafts).mockResolvedValue([]);
});

describe('Home', () => {
  it('shows the app name and opens Settings from the header', async () => {
    jest.mocked(listFriends).mockResolvedValue([]);
    await render(<HomeScreen />);
    expect(await screen.findByLabelText('Glad You Asked')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Settings' }));
    expect(mockRouter.push).toHaveBeenCalledWith('/settings');
  });

  it('lists Friends most recently in touch first, with "no notes yet" at the bottom', async () => {
    jest
      .mocked(listFriends)
      .mockResolvedValue([
        friend('Sam', null),
        friend('Lucía', daysAgo(21)),
        friend('Martín', daysAgo(1)),
        friend('Old', daysAgo(400)),
      ]);
    await render(<HomeScreen />);
    await screen.findByText('Friends');

    expect(friendRows()).toEqual([
      'Martín, in touch yesterday',
      'Lucía, in touch 3 weeks ago',
      'Old, in touch over a year ago',
      'Sam, no notes yet',
    ]);
  });

  it('shows both "in touch …" and "no notes yet" after a past Meetup without a Note', async () => {
    jest.mocked(listFriends).mockResolvedValue([friend('Ben', daysAgo(0), { hasNotes: false })]);
    await render(<HomeScreen />);
    expect(await screen.findByText('in touch today · no notes yet')).toBeOnTheScreen();
  });

  it("opens a Friend's Brief from their row", async () => {
    jest.mocked(listFriends).mockResolvedValue([friend('Ana', daysAgo(1))]);
    await render(<HomeScreen />);
    await fireEvent.press(await screen.findByText('Ana'));
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/friend/[id]',
      params: { id: 'f-Ana', name: 'Ana' },
    });
  });

  describe('Drafts', () => {
    const draft = (id: string, name: string, extra: Partial<DraftListItem> = {}) => ({
      id,
      friend: { id: `f-${name}`, name },
      changedAt: new Date(),
      spokeOn: daysAgo(0),
      editsNoteFrom: null,
      meetupOn: null,
      ...extra,
    });

    it('offers to continue them, the first three until asked for all', async () => {
      jest.mocked(listFriends).mockResolvedValue([friend('Ana', null)]);
      jest
        .mocked(listDrafts)
        .mockResolvedValue([1, 2, 3, 4].map((n) => draft(`d-${n}`, `Ana ${n}`)));
      await render(<HomeScreen />);
      expect(await screen.findByRole('header', { name: 'Continue writing' })).toBeOnTheScreen();
      expect(screen.getAllByTestId(/^draft-row-/)).toHaveLength(3);
      // Not in touch, and with no Note, until it is saved.
      expect(friendRows()).toEqual(['Ana, no notes yet']);
      await fireEvent.press(screen.getByText('Show all (4)'));
      await fireEvent.press(screen.getByLabelText('Ana 4, draft from today'));
      expect(mockRouter.push).toHaveBeenCalledWith({
        pathname: '/capture',
        params: { draftId: 'd-4' },
      });
    });

    it('shows them when every Friend is archived, instead of the empty notebook', async () => {
      jest.mocked(listFriends).mockResolvedValue([friend('Ana', null, { archived: true })]);
      jest.mocked(listDrafts).mockResolvedValue([draft('d-1', 'Ana')]);
      await render(<HomeScreen />);
      expect(await screen.findByTestId('draft-row-0')).toBeOnTheScreen();
      expect(screen.queryByText('Who did you talk to lately?')).toBeNull();
      expect(screen.queryByText('Friends')).toBeNull();
      expect(screen.getByText('Show archived (1)')).toBeOnTheScreen();
      expect(screen.getByText('Plan a meetup')).toBeOnTheScreen();
    });
  });

  it('leaves Archived friends out', async () => {
    jest
      .mocked(listFriends)
      .mockResolvedValue([
        friend('Ana', daysAgo(2)),
        friend('Gone', daysAgo(1), { archived: true }),
      ]);
    await render(<HomeScreen />);
    await screen.findByText('Ana');
    expect(screen.queryByText('Gone')).toBeNull();
    await fireEvent.press(screen.getByText('Show archived (1)'));
    expect(mockRouter.push).toHaveBeenCalledWith('/archived');
  });

  it('has no "Show archived" without Archived friends', async () => {
    jest.mocked(listFriends).mockResolvedValue([friend('Ana', daysAgo(2))]);
    await render(<HomeScreen />);
    await screen.findByText('Ana');
    expect(screen.queryByTestId('show-archived')).toBeNull();
  });

  it('still leads to Archived friends when every Friend is archived', async () => {
    jest.mocked(listFriends).mockResolvedValue([friend('Gone', null, { archived: true })]);
    await render(<HomeScreen />);
    expect(await screen.findByText('Who did you talk to lately?')).toBeOnTheScreen();
    expect(screen.getByText('Show archived (1)')).toBeOnTheScreen();
  });

  it('invites writing when there are no Friends', async () => {
    jest.mocked(listFriends).mockResolvedValue([]);
    await render(<HomeScreen />);
    expect(await screen.findByText('Who did you talk to lately?')).toBeOnTheScreen();
    expect(
      screen.getByText(
        "Write a few lines about a friend while it's fresh. Next time you see them, it'll be here.",
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByText('Friends')).toBeNull();
  });

  it('keeps "Write about…" as the primary action', async () => {
    jest.mocked(listFriends).mockResolvedValue([]);
    await render(<HomeScreen />);
    await fireEvent.press(await screen.findByText('Write about…'));
    expect(mockRouter.push).toHaveBeenCalledWith('/write');
  });

  it('reflects a Note just saved when Home is shown again', async () => {
    jest.mocked(listFriends).mockResolvedValueOnce([friend('Ana', null)]);
    await render(<HomeScreen />);
    expect(await screen.findByText('no notes yet')).toBeOnTheScreen();

    jest.mocked(listFriends).mockResolvedValueOnce([friend('Ana', daysAgo(0))]);
    await act(async () => mockRefocus());
    expect(await screen.findByText('in touch today')).toBeOnTheScreen();
  });

  it('says the notebook could not be opened, disables writing, and can try again', async () => {
    jest.mocked(listFriends).mockRejectedValueOnce(new Error('disk'));
    await render(<HomeScreen />);
    expect(await screen.findByText("Couldn't open your notebook.")).toBeOnTheScreen();
    expect(screen.getByTestId('write-about').props.accessibilityState).toMatchObject({
      disabled: true,
    });

    jest.mocked(listFriends).mockResolvedValueOnce([friend('Ana', daysAgo(0))]);
    await fireEvent.press(screen.getByText('Try again'));
    expect(await screen.findByText('Ana')).toBeOnTheScreen();
  });
});

describe('Upcoming', () => {
  const now = new Date(2026, 11, 23, 15, 0, 30);
  const meetup = (id: string, startsAt: Date, names: string[], place: string | null = null) =>
    ({
      id,
      startsAt,
      place,
      friends: names.map((name) => ({ id: `f-${name}`, name })),
    }) satisfies Meetup;
  const tonight = meetup('m-1', new Date(2026, 11, 23, 20), ['Martín'], 'Bar Lucía');
  const group = meetup('m-2', new Date(2026, 11, 26, 13, 30), ['Martín', 'Lucía', 'Ana']);

  const rows = () => screen.getAllByTestId(/^upcoming-/).map((row) => row.props.accessibilityLabel);
  const advance = (ms: number) => act(async () => jest.advanceTimersByTime(ms));

  beforeEach(() => {
    jest.useFakeTimers({ now });
    jest.mocked(listFriends).mockResolvedValue([friend('Martín', '2026-12-23')]);
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('lists Meetups above Friends with their day, time, Friends and place', async () => {
    jest.mocked(listUpcomingMeetups).mockResolvedValue([tonight, group]);
    await render(<HomeScreen />);
    await screen.findByText('Upcoming');
    expect(rows()).toEqual(['Today, 20:00, Martín, Bar Lucía', 'Sat 26, 13:30, Martín, Lucía +1']);
    expect(within(screen.getByTestId('upcoming-m-2')).getByText('+1')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Plan a meetup' }));
    expect(mockRouter.push).toHaveBeenCalledWith('/meetup/new');
  });

  it("opens the Friend's Brief for one Friend, and the Combined brief for several", async () => {
    jest.mocked(listUpcomingMeetups).mockResolvedValue([tonight, group]);
    await render(<HomeScreen />);
    await fireEvent.press(await screen.findByTestId('upcoming-m-1'));
    expect(mockRouter.push).toHaveBeenLastCalledWith({
      pathname: '/friend/[id]',
      params: { id: 'f-Martín', name: 'Martín' },
    });
    await fireEvent.press(screen.getByTestId('upcoming-m-2'));
    expect(mockRouter.push).toHaveBeenLastCalledWith({
      pathname: '/meetup/[id]/brief',
      params: { id: 'm-2' },
    });
  });

  it('edits from the long-press menu, or the screen reader action', async () => {
    const sheet = jest.spyOn(ActionSheetIOS, 'showActionSheetWithOptions').mockReturnValue();
    jest.mocked(listUpcomingMeetups).mockResolvedValue([tonight]);
    await render(<HomeScreen />);
    const row = await screen.findByTestId('upcoming-m-1');
    const edit = { pathname: '/meetup/[id]/edit', params: { id: 'm-1' } };
    await fireEvent(row, 'longPress', { nativeEvent: { pageY: 300 } });
    expect(sheet.mock.lastCall![0]).toMatchObject({
      options: ['Edit meetup', 'Delete meetup', 'Cancel'],
      destructiveButtonIndex: [1],
      cancelButtonIndex: 2,
    });
    sheet.mock.lastCall![1](2);
    expect(mockRouter.push).not.toHaveBeenCalled();
    sheet.mock.lastCall![1](0);
    expect(mockRouter.push).toHaveBeenLastCalledWith(edit);
    mockRouter.push.mockClear();
    await fireEvent(row, 'accessibilityAction', { nativeEvent: { actionName: 'edit' } });
    expect(mockRouter.push).toHaveBeenLastCalledWith(edit);
  });

  it('deletes from the long-press menu on Android, then leaves Upcoming', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const press = (text: string) =>
      act(async () => alert.mock.lastCall![2]!.find((b) => b.text === text)!.onPress!());
    jest.mocked(listUpcomingMeetups).mockResolvedValue([tonight]);
    jest.mocked(listMeetupNoteFriends).mockResolvedValue([]);
    jest.mocked(deleteMeetup).mockResolvedValue(undefined);
    await render(<HomeScreen />);
    await fireEvent(await screen.findByTestId('upcoming-m-1'), 'longPress', {
      nativeEvent: { pageY: 300 },
    });
    await fireEvent.press(screen.getByRole('menuitem', { name: 'Delete meetup' }));
    expect(alert.mock.lastCall![0]).toBe('Delete this meetup?');
    expect(deleteMeetup).not.toHaveBeenCalled();
    jest.mocked(listUpcomingMeetups).mockResolvedValue([]);
    await press('Delete');
    expect(deleteMeetup).toHaveBeenCalledWith(mockDb, 'm-1');
    expect(screen.queryByText('Upcoming')).toBeNull();
  });

  it('folds more than five behind "Show all"', async () => {
    jest
      .mocked(listUpcomingMeetups)
      .mockResolvedValue(
        [0, 1, 2, 3, 4, 5].map((n) => meetup(`m-${n}`, new Date(2026, 11, 24 + n, 20), ['Ana'])),
      );
    await render(<HomeScreen />);
    await screen.findByText('Upcoming');
    expect(rows()).toHaveLength(5);
    await fireEvent.press(screen.getByText('Show all (6)'));
    expect(rows()).toHaveLength(6);
  });

  describe('with Important dates', () => {
    const date = (name: string, day: number, extra: Partial<FriendsImportantDate> = {}) =>
      ({
        id: `d-${name}`,
        kind: 'birthday',
        label: null,
        month: 12,
        day,
        year: null,
        friend: { id: `f-${name}`, name },
        ...extra,
      }) satisfies FriendsImportantDate;
    const job = { kind: 'other', label: 'Started new job', year: 2023 } as const;

    it('lists them among the Meetups, before those of the same day', async () => {
      jest.mocked(listUpcomingMeetups).mockResolvedValue([tonight, group]);
      jest
        .mocked(listActiveImportantDates)
        .mockResolvedValueOnce([
          date('Sam', 26, job),
          date('Zoe', 23),
          date('Martín', 23, { year: 1991 }),
          date('Yesterday', 22),
          date('Late', 7, { month: 1 }),
          date('Soon', 6, { month: 1 }),
        ]);
      await render(<HomeScreen />);
      await screen.findByText('Upcoming');
      const all = [
        "Today, Martín's birthday, turns 35",
        "Today, Zoe's birthday",
        'Today, 20:00, Martín, Bar Lucía',
        'Sat 26, Sam, Started new job, 3 years',
        'Sat 26, 13:30, Martín, Lucía +1',
        "6 Jan, Soon's birthday",
      ];
      expect(rows()).toEqual(all.slice(0, 5));
      await fireEvent.press(screen.getByText('Show all (6)'));
      expect(rows()).toEqual(all);
      expect(screen.getByText('Started new job · 3 years')).toBeOnTheScreen();
    });

    it('never cuts the title of a Birthday, whose end says what it is', async () => {
      const name = 'Maximiliano Bartholomew Featherstonehaugh-Cholmondeley';
      jest
        .mocked(listActiveImportantDates)
        .mockResolvedValueOnce([date(name, 25), date('Sam', 26, job)]);
      await render(<HomeScreen />);
      expect((await screen.findByText(`${name}'s birthday`)).props.numberOfLines).toBeUndefined();
      expect(within(screen.getByTestId('upcoming-date-1')).getByText('Sam')).toHaveProp(
        'numberOfLines',
        2,
      );
    });

    it('opens the Brief at its dates; with a date alone, planning is in the heading', async () => {
      jest.mocked(listActiveImportantDates).mockResolvedValueOnce([date('Martín', 25)]);
      await render(<HomeScreen />);
      await fireEvent.press(await screen.findByTestId('upcoming-date-0'));
      expect(mockRouter.push).toHaveBeenCalledWith({
        pathname: '/friend/[id]',
        params: { id: 'f-Martín', name: 'Martín', scrollToDates: expect.any(String) },
      });
      expect(screen.queryByText('Plan a meetup')).toBeNull();
      expect(screen.getAllByTestId('plan-meetup')).toHaveLength(1);
    });
  });

  it('has no Upcoming section without Meetups; planning moves below Friends', async () => {
    await render(<HomeScreen />);
    await screen.findByText('Friends');
    expect(screen.queryByText('Upcoming')).toBeNull();
    await fireEvent.press(screen.getByText('Plan a meetup'));
    expect(mockRouter.push).toHaveBeenCalledWith('/meetup/new');
  });

  it('offers a Meetup instead of a Note in an empty notebook', async () => {
    jest.mocked(listFriends).mockResolvedValue([]);
    await render(<HomeScreen />);
    await fireEvent.press(await screen.findByText('Plan a meetup instead'));
    expect(mockRouter.push).toHaveBeenCalledWith('/meetup/new');
  });

  it('drops a Meetup within a minute of its start, while Home stays open', async () => {
    jest
      .mocked(listUpcomingMeetups)
      .mockResolvedValue([meetup('m-1', new Date(2026, 11, 23, 15, 1), ['Ana'])]);
    await render(<HomeScreen />);
    await screen.findByText('Upcoming');
    jest.mocked(listUpcomingMeetups).mockResolvedValue([]);
    await advance(31_000);
    expect(screen.queryByText('Upcoming')).toBeNull();
  });

  it('turns "in touch today" into yesterday at midnight, while Home stays open', async () => {
    jest.setSystemTime(new Date(2026, 11, 23, 23, 59, 30));
    await render(<HomeScreen />);
    expect(await screen.findByText('in touch today')).toBeOnTheScreen();
    await advance(31_000);
    expect(screen.getByText('in touch yesterday')).toBeOnTheScreen();
  });

  it('refreshes when the app comes back to the foreground, and stops once closed', async () => {
    const remove = jest.fn();
    const listen = jest
      .spyOn(AppState, 'addEventListener')
      .mockReturnValue({ remove } as unknown as ReturnType<typeof AppState.addEventListener>);
    const { unmount } = await render(<HomeScreen />);
    expect(await screen.findByText('in touch today')).toBeOnTheScreen();
    const onChange = listen.mock.lastCall![1];

    jest.setSystemTime(new Date(2026, 11, 25, 9));
    await act(async () => onChange('background'));
    expect(screen.getByText('in touch today')).toBeOnTheScreen();
    await act(async () => onChange('active'));
    expect(screen.getByText('in touch 2 days ago')).toBeOnTheScreen();

    await unmount();
    expect(remove).toHaveBeenCalled();
    jest.mocked(listFriends).mockClear();
    await advance(120_000);
    expect(listFriends).not.toHaveBeenCalled();
    listen.mockRestore();
  });
});
