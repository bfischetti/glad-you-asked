import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { ActionSheetIOS, Alert } from 'react-native';

import CombinedBriefScreen from '../../app/meetup/[id]/brief';
import { listBriefNotes, setBulletDone } from '@/db/brief';
import { getFriend, type FriendListItem } from '@/db/friends';
import { deleteMeetup, getMeetup, listMeetupNoteFriends } from '@/db/meetups';
import type { BriefBullet, BriefNote } from '@/domain/brief';
import { SnackbarHost } from '@/ui/SnackbarHost';

const mockRouter = { push: jest.fn(), dismissTo: jest.fn() };
const mockRedirect = jest.fn();
const mockFocusEffects = new Set<() => void>();
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual<typeof import('react')>('react');
  return {
    Stack: {
      Screen: ({ options }: { options: { headerRight?: () => React.ReactNode } }) =>
        options.headerRight?.() ?? null,
    },
    Redirect: ({ href }: { href: unknown }) => {
      mockRedirect(href);
      return null;
    },
    useRouter: () => mockRouter,
    useLocalSearchParams: () => ({ id: 'm-1' }),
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
  deviceFormatContext: () => ({ locale: 'en-GB', uses24hourClock: true }),
}));
jest.mock('@/ui/haptics', () => ({ haptic: jest.fn() }));
jest.mock('@/db/friends', () => ({ getFriend: jest.fn() }));
jest.mock('@/db/brief', () => ({ listBriefNotes: jest.fn(), setBulletDone: jest.fn() }));
jest.mock('@/db/meetups', () => ({
  getMeetup: jest.fn(),
  deleteMeetup: jest.fn(),
  listMeetupNoteFriends: jest.fn(),
}));
jest.mock('@/notifications/reminders', () => ({ cancelReminders: async () => {} }));

const open = (id: string, text: string, kind: 'followup' | 'situation' = 'followup') =>
  ({ id, position: 0, text, kind, state: 'open', doneAt: null }) satisfies BriefBullet;
const note = (id: string, spokeOn: string, ...bullets: BriefBullet[]): BriefNote => ({
  id,
  spokeOn,
  writtenAt: `${spokeOn}T12:00:00.000Z`,
  bullets: bullets.map((bullet, position) => ({ ...bullet, position })),
});
const friend = (name: string, archived = false): FriendListItem => ({
  id: `f-${name}`,
  name,
  archived,
  lastInTouch: null,
  hasNotes: true,
});

/** The notebook this screen reads. */
let friends: FriendListItem[] = [];
let notes: Record<string, BriefNote[]> = {};
let startsAt = new Date();

beforeEach(() => {
  jest.useFakeTimers({ now: new Date(2026, 11, 23, 15) });
  jest.clearAllMocks();
  startsAt = new Date(2026, 11, 23, 20);
  friends = [friend('Martín'), friend('Lucía'), friend('Ana', true)];
  notes = {
    'f-Martín': [
      note('n-1', '2026-12-12', open('b-1', "Mum's surgery #situation", 'situation')),
      note('n-2', '2026-12-10', open('b-2', 'IVF results #followup #sensitive')),
      note('n-3', '2026-07-04', open('b-3', 'The flat #followup')),
    ],
    'f-Lucía': [note('n-4', '2026-12-01', open('b-4', 'Visa #followup'))],
  };
  jest.mocked(getMeetup).mockImplementation(async () => ({
    id: 'm-1',
    startsAt,
    place: 'Bar Lucía',
    friends: friends.map(({ id, name }) => ({ id, name })),
  }));
  jest
    .mocked(getFriend)
    .mockImplementation(async (_, id) => friends.find((f) => f.id === id) ?? null);
  jest.mocked(listBriefNotes).mockImplementation(async (_, id) => notes[id] ?? []);
  jest.mocked(setBulletDone).mockResolvedValue();
});
afterEach(() => jest.useRealTimers());

const show = async () => {
  await render(<CombinedBriefScreen />, { wrapper: SnackbarHost });
  await screen.findByText('Bar Lucía');
};
const section = (name: string) => within(screen.getByTestId(`combined-section-f-${name}`));
const items = (name: string) =>
  section(name)
    .queryAllByRole('checkbox')
    .map((row) => row.props.accessibilityLabel);

it('has a section per Friend in the order added, Follow-ups before Situations', async () => {
  await show();
  expect(screen.getByText('Today, 20:00')).toBeOnTheScreen();
  expect(
    screen.getAllByTestId(/^combined-section-/).map((view) => view.props.testID.slice(19)),
  ).toEqual(['Martín', 'Lucía', 'Ana']);
  expect(items('Martín')).toEqual([
    'Follow-up: Sensitive: IVF results',
    'Follow-up: The flat, from 4 Jul',
    "Situation: Mum's surgery",
  ]);
  expect(items('Lucía')).toEqual(['Follow-up: Visa']);
  expect(section('Ana').getByText('Nothing to follow up.')).toBeOnTheScreen();
  expect(section('Ana').getByText(/archived/)).toBeOnTheScreen();
});

it('shows a date only on a faded Follow-up, and no Relations or Notes', async () => {
  await show();
  expect(section('Martín').getByText('from 4 Jul')).toBeOnTheScreen();
  expect(screen.queryByText('10 Dec')).toBeNull();
  expect(screen.queryByText('Relations')).toBeNull();
  expect(screen.queryByText('Notes')).toBeNull();
});

it('ticks a Follow-up, which lingers and then goes, with Undo', async () => {
  await show();
  await fireEvent.press(screen.getByTestId('open-item-b-4'));
  expect(setBulletDone).toHaveBeenCalledWith(mockDb, 'b-4', expect.any(Date));
  expect(screen.getByTestId('open-item-b-4')).toBeChecked();
  await act(async () => jest.advanceTimersByTime(1000));
  expect(screen.queryByTestId('open-item-b-4')).toBeNull();
  expect(section('Lucía').getByText('Nothing to follow up.')).toBeOnTheScreen();
  await fireEvent.press(screen.getByText('Undo'));
  expect(setBulletDone).toHaveBeenLastCalledWith(mockDb, 'b-4', null);
  expect(screen.getByTestId('open-item-b-4')).not.toBeChecked();
});

it('puts the tick back when it could not be saved', async () => {
  jest.mocked(setBulletDone).mockRejectedValueOnce(new Error('disk'));
  await show();
  await fireEvent.press(screen.getByTestId('open-item-b-4'));
  expect(screen.getByTestId('open-item-b-4')).not.toBeChecked();
  expect(screen.getByText("Couldn't update. Try again.")).toBeOnTheScreen();
});

it("opens a Friend's Brief from their name", async () => {
  await show();
  await fireEvent.press(screen.getByRole('button', { name: "Open Lucía's brief" }));
  expect(mockRouter.push).toHaveBeenCalledWith({
    pathname: '/friend/[id]',
    params: { id: 'f-Lucía', name: 'Lucía', from: 'meetup' },
  });
});

it('goes on to the Brief when only one Friend is left', async () => {
  await show();
  expect(mockRedirect).not.toHaveBeenCalled();
  friends = [friend('Martín')];
  await act(async () => mockFocusEffects.forEach((effect) => effect()));
  expect(mockRedirect).toHaveBeenCalledWith({
    pathname: '/friend/[id]',
    params: { id: 'f-Martín', name: 'Martín' },
  });
});

describe('the menu', () => {
  const choose = async (label: string) => {
    const menu = jest.spyOn(ActionSheetIOS, 'showActionSheetWithOptions').mockReset();
    await fireEvent.press(screen.getByLabelText('More options'));
    const [{ options }, onPick] = menu.mock.calls[0]!;
    await act(async () => onPick(options.indexOf(label)));
  };

  it('edits the Meetup', async () => {
    await show();
    await choose('Edit meetup');
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/meetup/[id]/edit',
      params: { id: 'm-1' },
    });
  });

  it('deletes it after asking, and goes Home', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockReset();
    jest.mocked(listMeetupNoteFriends).mockResolvedValue([]);
    await show();
    await choose('Delete meetup');
    expect(deleteMeetup).not.toHaveBeenCalled();
    await act(async () => alert.mock.lastCall![2]!.find((b) => b.text === 'Delete')!.onPress!());
    expect(deleteMeetup).toHaveBeenCalledWith(mockDb, 'm-1');
    expect(mockRouter.dismissTo).toHaveBeenCalledWith('/');
  });

  it('is not there once the Meetup has started, which still shows with its date', async () => {
    startsAt = new Date(2026, 11, 22, 20);
    await show();
    expect(screen.getByText(/^Tue,? 22 Dec, 20:00$/)).toBeOnTheScreen();
    expect(screen.queryByLabelText('More options')).toBeNull();
  });
});

it('says so when the Meetup was deleted', async () => {
  jest.mocked(getMeetup).mockResolvedValue(null);
  await render(<CombinedBriefScreen />, { wrapper: SnackbarHost });
  expect(await screen.findByText('This meetup was deleted.')).toBeOnTheScreen();
  await fireEvent.press(screen.getByText('Go home'));
  expect(mockRouter.dismissTo).toHaveBeenCalledWith('/');
});

it('can try again when it could not be read', async () => {
  jest.mocked(getMeetup).mockRejectedValueOnce(new Error('disk'));
  await render(<CombinedBriefScreen />, { wrapper: SnackbarHost });
  await fireEvent.press(await screen.findByText('Try again'));
  expect(await screen.findByText('Today, 20:00')).toBeOnTheScreen();
});
