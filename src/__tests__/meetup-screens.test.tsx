import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import EditMeetupScreen from '../../app/meetup/[id]/edit';
import NewMeetupScreen from '../../app/meetup/new';
import { addFriend, listFriends } from '@/db/friends';
import { createMeetup, getMeetup, MeetupNotUpcomingError, updateMeetup } from '@/db/meetups';

const mockRouter = { push: jest.fn(), back: jest.fn(), dismissTo: jest.fn() };
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => ({ id: 'm-1' }),
}));
const mockDb = {};
jest.mock('expo-sqlite', () => ({ useSQLiteContext: () => mockDb }));
jest.mock('react-native-safe-area-context', () => {
  const { default: mock } = jest.requireActual('react-native-safe-area-context/jest/mock');
  return mock;
});
jest.mock('@react-native-community/datetimepicker', () => ({
  __esModule: true,
  default: 'DateTimePicker',
  DateTimePickerAndroid: { open: jest.fn() },
}));
jest.mock('@/i18n/device', () => ({
  deviceFormatContext: () => ({ locale: 'en-GB', uses24hourClock: true }),
}));
jest.mock('@/db/friends', () => ({
  listFriends: jest.fn(),
  addFriend: jest.fn(),
  unarchiveFriend: jest.fn(),
}));
jest.mock('@/db/meetups', () => ({
  ...jest.requireActual('@/db/meetups'),
  createMeetup: jest.fn(),
  getMeetup: jest.fn(),
  updateMeetup: jest.fn(),
}));
const mockShowSnackbar = jest.fn();
jest.mock('@/ui/SnackbarHost', () => ({ useSnackbar: () => mockShowSnackbar }));
jest.mock('@/ui/haptics', () => ({ haptic: jest.fn() }));

const friend = (name: string) => ({
  id: `f-${name}`,
  name,
  archived: false,
  lastInTouch: null,
  hasNotes: false,
});
const at = (hour: number, minute = 0, day = 23) => new Date(2026, 11, day, hour, minute);
const PAST =
  'Meetups are for the future. To write about a past conversation, use Write about… on Home.';

const save = () => screen.getByTestId('meetup-save');
const search = (text: string) => fireEvent.changeText(screen.getByTestId('meetup-search'), text);
/** What the native picker does: it hands over a full date, of which one part counts. */
const pick = (mode: 'date' | 'time', value: Date) =>
  fireEvent(screen.getByTestId(`meetup-${mode}`), 'change', { type: 'set' }, value);

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers({ now: at(17, 20) });
  jest.mocked(listFriends).mockResolvedValue([friend('Martín'), friend('Lucía'), friend('Ana')]);
  jest.mocked(createMeetup).mockResolvedValue('m-1');
  jest.mocked(updateMeetup).mockResolvedValue(undefined);
});
afterEach(() => jest.useRealTimers());

async function pickFriend(name: string) {
  await search(name);
  await fireEvent.press(await screen.findByText(name));
}

describe('Plan a meetup', () => {
  it('saves the Friends in the order picked, the default time and the place', async () => {
    await render(<NewMeetupScreen />);
    expect(save()).toBeDisabled();
    await pickFriend('Lucía');
    await pickFriend('Martín');
    expect(screen.getAllByLabelText(/^Remove /).map((c) => c.props.accessibilityLabel)).toEqual([
      'Remove Lucía',
      'Remove Martín',
    ]);
    await fireEvent.changeText(screen.getByTestId('meetup-place'), 'Bar Lucía');
    await fireEvent.press(save());
    expect(createMeetup).toHaveBeenCalledWith(mockDb, {
      startsAt: at(19),
      place: 'Bar Lucía',
      friendIds: ['f-Lucía', 'f-Martín'],
    });
    expect(mockShowSnackbar).toHaveBeenCalledWith('Meetup saved');
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
  });

  it('can add a new Friend, and disables Save again once nobody is picked', async () => {
    jest.mocked(addFriend).mockResolvedValue(friend('Ben'));
    await render(<NewMeetupScreen />);
    await search('Ben');
    await fireEvent.press(await screen.findByText('Add “Ben”'));
    expect(addFriend).toHaveBeenCalledWith(mockDb, 'Ben');
    expect(save()).toBeEnabled();
    await fireEvent.press(screen.getByLabelText('Remove Ben'));
    expect(save()).toBeDisabled();
  });

  it('picks the exact match on Return, and never takes out one already picked', async () => {
    await render(<NewMeetupScreen />);
    for (let i = 0; i < 2; i++) {
      await search('ana');
      await screen.findByText('Add another “ana”');
      await fireEvent(screen.getByTestId('meetup-search'), 'submitEditing');
      expect(screen.getByLabelText('Remove Ana')).toBeOnTheScreen();
    }
  });

  it('refuses a time that is not in the future, and says why', async () => {
    await render(<NewMeetupScreen />);
    await pickFriend('Ana');
    await pick('time', at(17, 20));
    expect(screen.getByText(PAST)).toBeOnTheScreen();
    expect(save()).toBeDisabled();

    await pick('date', at(0, 0, 28));
    expect(screen.queryByText(PAST)).toBeNull();
    await fireEvent.press(save());
    expect(jest.mocked(createMeetup).mock.lastCall?.[1].startsAt).toEqual(at(17, 20, 28));
  });

  it('notices the chosen time passing while the form is open', async () => {
    await render(<NewMeetupScreen />);
    await pickFriend('Ana');
    await pick('time', at(17, 21));
    expect(save()).toBeEnabled();
    await act(async () => jest.advanceTimersByTime(61_000));
    expect(screen.getByText(PAST)).toBeOnTheScreen();
    expect(save()).toBeDisabled();
  });

  it('saves once on a double tap', async () => {
    jest.mocked(createMeetup).mockReturnValue(new Promise(() => {}));
    await render(<NewMeetupScreen />);
    await pickFriend('Ana');
    const press = save().props.onClick;
    await act(async () => {
      press({ stopPropagation: () => {} });
      press({ stopPropagation: () => {} });
    });
    expect(createMeetup).toHaveBeenCalledTimes(1);
  });

  it('keeps the form with an error when saving fails', async () => {
    jest.mocked(createMeetup).mockRejectedValueOnce(new Error('disk'));
    await render(<NewMeetupScreen />);
    await pickFriend('Ana');
    await fireEvent.press(save());
    expect(await screen.findByText("Couldn't save this meetup. Try again.")).toBeOnTheScreen();
    expect(mockRouter.back).not.toHaveBeenCalled();
    await fireEvent.press(save());
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
  });

  it('helps when there are no Friends yet', async () => {
    jest.mocked(listFriends).mockResolvedValue([]);
    await render(<NewMeetupScreen />);
    expect(await screen.findByText('Type a name to add a friend.')).toBeOnTheScreen();
    expect(DateTimePickerAndroid.open).not.toHaveBeenCalled();
  });
});

describe('Edit meetup', () => {
  const stored = {
    id: 'm-1',
    startsAt: at(20, 0, 28),
    place: 'Bar',
    friends: [
      { id: 'f-Martín', name: 'Martín' },
      { id: 'f-Lucía', name: 'Lucía' },
    ],
  };

  it('starts from the Meetup and saves added and removed Friends in order', async () => {
    jest.mocked(getMeetup).mockResolvedValue(stored);
    await render(<EditMeetupScreen />);
    await fireEvent.press(await screen.findByLabelText('Remove Martín'));
    await pickFriend('Ana');
    await fireEvent.press(screen.getByText('Save changes'));
    expect(updateMeetup).toHaveBeenCalledWith(mockDb, 'm-1', {
      startsAt: at(20, 0, 28),
      place: 'Bar',
      friendIds: ['f-Lucía', 'f-Ana'],
    });
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
  });

  it('says so when the Meetup has started or is gone', async () => {
    jest.mocked(getMeetup).mockResolvedValue({ ...stored, startsAt: at(12) });
    await render(<EditMeetupScreen />);
    expect(await screen.findByText('This meetup has already happened.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByText('Go home'));
    expect(mockRouter.dismissTo).toHaveBeenCalledWith('/');
  });

  it('says so when it starts while being edited', async () => {
    jest.mocked(getMeetup).mockResolvedValue(stored);
    jest.mocked(updateMeetup).mockRejectedValue(new MeetupNotUpcomingError('started'));
    await render(<EditMeetupScreen />);
    await screen.findByLabelText('Remove Martín');
    await fireEvent.press(save());
    expect(await screen.findByText('This meetup has already happened.')).toBeOnTheScreen();
  });

  it('can try again when it could not be read', async () => {
    jest.mocked(getMeetup).mockRejectedValueOnce(new Error('disk')).mockResolvedValue(stored);
    await render(<EditMeetupScreen />);
    await fireEvent.press(await screen.findByText('Try again'));
    expect(await screen.findByLabelText('Remove Martín')).toBeOnTheScreen();
  });
});
