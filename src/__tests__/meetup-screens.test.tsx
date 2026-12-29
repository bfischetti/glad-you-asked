import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Alert, Linking } from 'react-native';

import EditMeetupScreen from '../../app/meetup/[id]/edit';
import NewMeetupScreen from '../../app/meetup/new';
import { addFriend, listFriends } from '@/db/friends';
import {
  createMeetup,
  deleteMeetup,
  getMeetup,
  listMeetupNoteFriends,
  MeetupNotUpcomingError,
  updateMeetup,
} from '@/db/meetups';
import { cancelReminders, scheduleReminders } from '@/notifications/reminders';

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
  deleteMeetup: jest.fn(),
  listMeetupNoteFriends: jest.fn(),
  getMeetup: jest.fn(),
  updateMeetup: jest.fn(),
}));
jest.mock('@/db/settings', () => ({
  getNotificationTimings: async () => ({ before: '2h', after: '3h' }),
}));
let mockPermission = 'on';
jest.mock('@/notifications/useReminderPermission', () => ({
  useReminderPermission: () => mockPermission,
}));
jest.mock('@/notifications/reminders', () => ({
  scheduleReminders: jest.fn(),
  cancelReminders: jest.fn(),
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
  jest.mocked(scheduleReminders).mockResolvedValue('scheduled');
  jest.mocked(cancelReminders).mockResolvedValue(undefined);
  mockPermission = 'on';
  jest.mocked(updateMeetup).mockResolvedValue(undefined);
  jest.mocked(deleteMeetup).mockResolvedValue(undefined);
  jest.mocked(listMeetupNoteFriends).mockResolvedValue([]);
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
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
    // Ready to search for the next Friend.
    expect(screen.getByTestId('meetup-search').props.value).toBe('');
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

  it('schedules reminders for the saved Meetup and says when they are off or failed', async () => {
    jest.mocked(scheduleReminders).mockResolvedValueOnce('off').mockResolvedValueOnce('failed');
    for (const message of [
      'Meetup saved. Reminders are off.',
      "Meetup saved, but its reminders couldn't be set.",
    ]) {
      const { unmount } = await render(<NewMeetupScreen />);
      await pickFriend('Ana');
      await fireEvent.press(save());
      expect(scheduleReminders).toHaveBeenLastCalledWith(mockDb, 'm-1');
      expect(mockShowSnackbar).toHaveBeenLastCalledWith(message);
      await unmount();
    }
    expect(mockRouter.back).toHaveBeenCalledTimes(2);
  });

  it('previews when the reminders come, following the chosen time', async () => {
    await render(<NewMeetupScreen />);
    expect(
      await screen.findByText('No reminder (too soon) · Note prompt at 22:00'),
    ).toBeOnTheScreen();
    await pick('time', at(20));
    expect(screen.getByText('Reminder at 18:00 · Note prompt at 23:00')).toBeOnTheScreen();
    await pick('time', at(21));
    expect(screen.getByText('Reminder at 19:00 · Note prompt tomorrow at 09:00')).toBeOnTheScreen();
  });

  it('says reminders are off instead, and leads to the phone settings', async () => {
    mockPermission = 'off';
    const open = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
    await render(<NewMeetupScreen />);
    expect(await screen.findByText(/^Reminders are off for this app/)).toBeOnTheScreen();
    expect(screen.queryByText(/Note prompt/)).toBeNull();
    await fireEvent.press(screen.getByText('Open phone settings'));
    expect(open).toHaveBeenCalled();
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

  /** The native dialog on screen: its texts, and pressing one of its buttons. */
  const dialog = () => {
    const [title, message, buttons] = jest.mocked(Alert.alert).mock.lastCall!;
    const press = (text: string) =>
      act(async () => buttons!.find((button) => button.text === text)!.onPress!());
    return { title, message, press };
  };

  it('says a removed Friend keeps their Note, and saves only once agreed', async () => {
    jest.mocked(getMeetup).mockResolvedValue(stored);
    jest.mocked(listMeetupNoteFriends).mockResolvedValue(['f-Martín', 'f-Lucía']);
    await render(<EditMeetupScreen />);
    await fireEvent.press(await screen.findByLabelText('Remove Martín'));
    await fireEvent.press(save());
    expect(dialog().title).toBe("Martín's note will be kept as a standalone note.");
    await dialog().press('Cancel');
    expect(updateMeetup).not.toHaveBeenCalled();
    expect(save()).toBeEnabled();

    await fireEvent.press(save());
    await dialog().press('Save');
    expect(updateMeetup).toHaveBeenCalledTimes(1);
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
  });

  it('counts the Notes when several Friends with one are removed', async () => {
    jest.mocked(getMeetup).mockResolvedValue(stored);
    jest.mocked(listMeetupNoteFriends).mockResolvedValue(['f-Martín', 'f-Lucía']);
    await render(<EditMeetupScreen />);
    await fireEvent.press(await screen.findByLabelText('Remove Martín'));
    await fireEvent.press(screen.getByLabelText('Remove Lucía'));
    await pickFriend('Ana');
    await fireEvent.press(save());
    expect(dialog().title).toBe('2 notes will be kept as standalone notes.');
  });

  it('removes a Friend without a Note without asking', async () => {
    jest.mocked(getMeetup).mockResolvedValue(stored);
    jest.mocked(listMeetupNoteFriends).mockResolvedValue(['f-Lucía']);
    await render(<EditMeetupScreen />);
    await fireEvent.press(await screen.findByLabelText('Remove Martín'));
    await fireEvent.press(save());
    expect(Alert.alert).not.toHaveBeenCalled();
    expect(updateMeetup).toHaveBeenCalledTimes(1);
  });

  it.each([
    [[], 'Its reminders will be cancelled.'],
    [['f-Lucía'], '1 note will be kept as a standalone note.'],
    [['f-Martín', 'f-Lucía'], '2 notes will be kept as standalone notes.'],
  ])('deletes once confirmed, saying what happens to its Notes (%#)', async (withNote, message) => {
    jest.mocked(getMeetup).mockResolvedValue(stored);
    jest.mocked(listMeetupNoteFriends).mockResolvedValue(withNote);
    await render(<EditMeetupScreen />);
    await fireEvent.press(await screen.findByText('Delete meetup'));
    expect(dialog()).toMatchObject({ title: 'Delete this meetup?', message });
    await dialog().press('Cancel');
    expect(deleteMeetup).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByText('Delete meetup'));
    await dialog().press('Delete');
    expect(deleteMeetup).toHaveBeenCalledWith(mockDb, 'm-1');
    expect(cancelReminders).toHaveBeenCalledWith('m-1');
    expect(mockShowSnackbar).toHaveBeenCalledWith('Meetup deleted');
    expect(mockRouter.dismissTo).toHaveBeenCalledWith('/');
  });

  it('opens one dialog on a double tap, and can ask again after Cancel', async () => {
    jest.mocked(getMeetup).mockResolvedValue(stored);
    await render(<EditMeetupScreen />);
    await screen.findByText('Delete meetup');
    const press = screen.getByTestId('meetup-delete').props.onClick;
    await act(async () => {
      press({ stopPropagation: () => {} });
      press({ stopPropagation: () => {} });
    });
    expect(Alert.alert).toHaveBeenCalledTimes(1);
    await dialog().press('Cancel');
    await fireEvent.press(screen.getByTestId('meetup-delete'));
    expect(Alert.alert).toHaveBeenCalledTimes(2);
  });

  it('stays open and says so when it could not be deleted', async () => {
    jest.mocked(getMeetup).mockResolvedValue(stored);
    jest.mocked(deleteMeetup).mockRejectedValue(new Error('disk'));
    await render(<EditMeetupScreen />);
    await fireEvent.press(await screen.findByText('Delete meetup'));
    await dialog().press('Delete');
    expect(mockShowSnackbar).toHaveBeenCalledWith("Couldn't update. Try again.");
    expect(mockRouter.dismissTo).not.toHaveBeenCalled();
  });
});
