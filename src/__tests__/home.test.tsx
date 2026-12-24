import { act, fireEvent, render, screen } from '@testing-library/react-native';

import HomeScreen from '../../app/index';
import { listFriends, type FriendListItem } from '@/db/friends';
import { toLocalDate } from '@/domain/localDate';

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
let mockRefocus: () => void = () => {};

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
    useFocusEffect: (effect: () => void) => {
      mockRefocus = effect;
      useEffect(() => effect(), [effect]);
    },
  };
});
const mockDb = {};
jest.mock('expo-sqlite', () => ({ useSQLiteContext: () => mockDb }));
jest.mock('@/db/friends', () => ({ listFriends: jest.fn() }));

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
