import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Alert } from 'react-native';

import CaptureScreen from '../../app/capture';
import { noteSaved } from '@/backup/noteSaved';
import { getFriend } from '@/db/friends';
import { getMeetup } from '@/db/meetups';
import {
  deleteNote,
  listMeetupNotes,
  saveMeetupNote,
  updateNote,
  type NoteToEdit,
} from '@/db/notes';

const mockRouter = { back: jest.fn(), dismissTo: jest.fn() };
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => ({ meetupId: 'm-1' }),
}));
jest.mock('@/db/drafts', () => ({
  findDraft: async () => null,
  findDrafts: async () => [],
  keepDraft: async () => {},
  removeDraft: async () => {},
}));
const mockDb = {};
jest.mock('expo-sqlite', () => ({ useSQLiteContext: () => mockDb }));
jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual('react-native-safe-area-context'),
  useSafeAreaInsets: () => ({ top: 0, bottom: 34, left: 0, right: 0 }),
}));
jest.mock('@react-native-community/datetimepicker', () => ({
  __esModule: true,
  default: 'DateTimePicker',
  DateTimePickerAndroid: { open: jest.fn() },
}));
jest.mock('@/i18n/device', () => ({
  deviceFormatContext: () => ({ locale: 'en-GB', uses24hourClock: true }),
}));
const mockShowSnackbar = jest.fn();
jest.mock('@/ui/SnackbarHost', () => ({ useSnackbar: () => mockShowSnackbar }));
jest.mock('@/backup/noteSaved', () => ({ noteSaved: jest.fn() }));
jest.mock('@/ui/haptics', () => ({ haptic: jest.fn() }));
jest.mock('@/db/friends', () => ({ getFriend: jest.fn() }));
jest.mock('@/db/meetups', () => ({ getMeetup: jest.fn() }));
jest.mock('@/db/notes', () => ({
  deleteNote: jest.fn(),
  listMeetupNotes: jest.fn(),
  saveMeetupNote: jest.fn(),
  updateNote: jest.fn(),
}));
jest.mock('@/db/tags', () => ({ listTagUses: async () => [] }));

const martin = { id: 'f-1', name: 'Martín' };
const lucia = { id: 'f-2', name: 'Lucía' };
const friends = [martin, lucia];
const attending = (...attendees: typeof friends) =>
  jest.mocked(getMeetup).mockResolvedValue({
    id: 'm-1',
    startsAt: new Date(2024, 11, 28, 20),
    place: null,
    friends: attendees,
  });
const martinsNote: NoteToEdit = {
  id: 'n-1',
  friendId: 'f-1',
  spokeOn: '2024-12-28',
  standalone: false,
  bullets: [{ id: 'b-1', text: 'Visa #followup', done: false }],
};

/** Next, Save and Skip ignore a double tap just after a screen opens. */
let clock = 0;
const settle = () => (clock += 1000);
const press = async (testID: string) => {
  settle();
  await fireEvent.press(screen.getByTestId(testID));
};
const type = (text: string) => fireEvent.changeText(screen.getByTestId('bullet-0'), text);

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(performance, 'now').mockImplementation(() => clock);
  attending(martin, lucia);
  jest.mocked(listMeetupNotes).mockResolvedValue([]);
  jest.mocked(saveMeetupNote).mockResolvedValue('n-new');
  jest.mocked(updateNote).mockResolvedValue();
  jest.mocked(deleteNote).mockResolvedValue();
  jest.mocked(getFriend).mockImplementation(async (_, id) => ({
    ...friends.find((f) => f.id === id)!,
    archived: false,
    lastInTouch: null,
    hasNotes: false,
  }));
});
afterEach(() => jest.restoreAllMocks());

it('asks about each Friend in turn and ties their Notes to the Meetup', async () => {
  await render(<CaptureScreen />);
  expect(await screen.findByText('What do you remember about Martín?')).toBeOnTheScreen();
  expect(screen.getByText('1 of 2')).toBeOnTheScreen();
  expect(screen.getByTestId('capture-skip')).toBeOnTheScreen();
  await type('Visa #followup');
  await press('capture-save');
  expect(saveMeetupNote).toHaveBeenCalledWith(mockDb, {
    meetupId: 'm-1',
    friendId: 'f-1',
    bullets: ['Visa #followup'],
  });

  expect(await screen.findByText('What do you remember about Lucía?')).toBeOnTheScreen();
  // The backup waits for the last Note, or it would miss this one.
  expect(noteSaved).not.toHaveBeenCalled();
  await type('New job');
  await press('capture-save');
  expect(mockShowSnackbar).toHaveBeenCalledWith('2 notes saved');
  expect(noteSaved).toHaveBeenCalledTimes(1);
  expect(mockRouter.back).toHaveBeenCalledTimes(1);
});

it("shows the Meetup's date without letting it change", async () => {
  await render(<CaptureScreen />);
  await screen.findByText('What do you remember about Martín?');
  expect(screen.getByText(/^Spoke on .*28 Dec/)).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: /^Spoke on/ })).toBeNull();
});

it('opens the Note a Friend already has, and changes that one', async () => {
  jest.mocked(listMeetupNotes).mockResolvedValue([martinsNote]);
  await render(<CaptureScreen />);
  expect(await screen.findByText('Martín')).toBeOnTheScreen();
  expect(screen.getByTestId('bullet-0').props.value).toBe('Visa #followup');
  await type('Visa came through');
  await press('capture-save');
  expect(updateNote).toHaveBeenCalledWith(mockDb, 'n-1', {
    spokeOn: '2024-12-28',
    bullets: [{ id: 'b-1', text: 'Visa came through' }],
  });
  expect(saveMeetupNote).not.toHaveBeenCalled();
  expect(await screen.findByText('What do you remember about Lucía?')).toBeOnTheScreen();
});

it('goes on to the next Friend after deleting an emptied Note', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  jest.mocked(listMeetupNotes).mockResolvedValue([martinsNote]);
  await render(<CaptureScreen />);
  await screen.findByText('Martín');
  await type('');
  await press('capture-delete');
  await act(async () => alert.mock.lastCall![2]!.find((b) => b.text === 'Delete')!.onPress!());
  expect(deleteNote).toHaveBeenCalledWith(mockDb, 'n-1');
  expect(await screen.findByText('What do you remember about Lucía?')).toBeOnTheScreen();
});

it('keeps the first Note when the owner quits after it', async () => {
  await render(<CaptureScreen />);
  await screen.findByText('What do you remember about Martín?');
  await type('Visa');
  await press('capture-save');
  await screen.findByText('What do you remember about Lucía?');
  await fireEvent.press(screen.getByText('Cancel'));
  expect(saveMeetupNote).toHaveBeenCalledTimes(1);
  expect(mockShowSnackbar).toHaveBeenCalledWith('1 note saved');
  expect(mockRouter.back).toHaveBeenCalledTimes(1);
  expect(noteSaved).toHaveBeenCalledTimes(1);
});

it('backs up nothing when the owner quits before saving a Note', async () => {
  await render(<CaptureScreen />);
  await screen.findByText('What do you remember about Martín?');
  await fireEvent.press(screen.getByText('Cancel'));
  expect(mockRouter.back).toHaveBeenCalledTimes(1);
  expect(noteSaved).not.toHaveBeenCalled();
});

it.each(['capture-save', 'capture-skip'])(
  'ignores the second half of a double tap on %s',
  async (button) => {
    await render(<CaptureScreen />);
    await screen.findByText('What do you remember about Martín?');
    await press(button);
    await screen.findByText('What do you remember about Lucía?');
    clock += 120;
    await fireEvent.press(screen.getByTestId(button));
    expect(screen.getByText('2 of 2')).toBeOnTheScreen();
    expect(mockRouter.back).not.toHaveBeenCalled();
    await press(button);
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
  },
);

it('counts only the Notes really saved, and starts each Friend with no text', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  await render(<CaptureScreen />);
  await screen.findByText('What do you remember about Martín?');
  await type('Never saved');
  await press('capture-skip');
  await act(async () => alert.mock.lastCall![2]!.find((b) => b.text === 'Discard')!.onPress!());
  await screen.findByText('What do you remember about Lucía?');
  expect(screen.getByTestId('bullet-0').props.value).toBe('');
  await type('New job');
  await press('capture-save');
  expect(jest.mocked(saveMeetupNote).mock.calls.map(([, note]) => note.friendId)).toEqual(['f-2']);
  expect(mockShowSnackbar.mock.calls).toEqual([['1 note saved']]);
});

it('says nothing when every Friend was skipped or left empty', async () => {
  // What the repository answers when every Bullet is empty.
  jest.mocked(saveMeetupNote).mockResolvedValue(null);
  await render(<CaptureScreen />);
  await screen.findByText('What do you remember about Martín?');
  await press('capture-skip');
  await screen.findByText('What do you remember about Lucía?');
  await press('capture-save');
  expect(mockRouter.back).toHaveBeenCalledTimes(1);
  expect(mockShowSnackbar).not.toHaveBeenCalled();
});

it('stays on the Friend whose Note could not be saved', async () => {
  jest.mocked(saveMeetupNote).mockRejectedValue(new Error('disk'));
  await render(<CaptureScreen />);
  await screen.findByText('What do you remember about Martín?');
  await type('New job');
  await press('capture-save');
  expect(
    await screen.findByText("Couldn't save this note. Your text is still here."),
  ).toBeOnTheScreen();
  expect(screen.getByText('What do you remember about Martín?')).toBeOnTheScreen();
});

it('has no counter or Skip for one Friend', async () => {
  attending(lucia);
  await render(<CaptureScreen />);
  await screen.findByText('What do you remember about Lucía?');
  expect(screen.queryByTestId('capture-skip')).toBeNull();
  await type('New job');
  await press('capture-save');
  expect(mockShowSnackbar).toHaveBeenCalledWith('Note saved');
});

it('goes Home when the Meetup is gone or nobody attends it any more', async () => {
  jest.mocked(getMeetup).mockResolvedValueOnce(null);
  const { unmount } = await render(<CaptureScreen />);
  expect(mockRouter.dismissTo).toHaveBeenCalledWith('/');
  await unmount();
  attending();
  await render(<CaptureScreen />);
  expect(mockRouter.dismissTo).toHaveBeenCalledTimes(2);
});

it('closes once on a double tap on Cancel, while loading or after an error', async () => {
  let fail = (_: Error) => {};
  jest.mocked(getMeetup).mockReturnValueOnce(new Promise((_, reject) => (fail = reject)));
  const { unmount } = await render(<CaptureScreen />);
  await fireEvent.press(screen.getByTestId('modal-close'));
  await fireEvent.press(screen.getByTestId('modal-close'));
  expect(mockRouter.back).toHaveBeenCalledTimes(1);
  await act(async () => fail(new Error('disk')));
  await fireEvent.press(screen.getByTestId('modal-close'));
  expect(mockRouter.back).toHaveBeenCalledTimes(1);
  await unmount();
});

it('closes once if the Meetup finishes loading between two taps on Cancel', async () => {
  const meetup = await jest.mocked(getMeetup)(mockDb as never, 'm-1');
  let finish = (_: typeof meetup) => {};
  jest.mocked(getMeetup).mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
  await render(<CaptureScreen />);
  await fireEvent.press(screen.getByTestId('modal-close'));
  await act(async () => finish(meetup));
  await fireEvent.press(screen.getByTestId('modal-close'));
  expect(mockRouter.back).toHaveBeenCalledTimes(1);
});

it('does not go Home once closed, if the Meetup turns out to be gone', async () => {
  let finish = (_: null) => {};
  jest.mocked(getMeetup).mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
  await render(<CaptureScreen />);
  await fireEvent.press(screen.getByTestId('modal-close'));
  await act(async () => finish(null));
  expect(mockRouter.dismissTo).not.toHaveBeenCalled();
});

it('can try again when it could not be read', async () => {
  jest.mocked(getMeetup).mockRejectedValueOnce(new Error('disk'));
  await render(<CaptureScreen />);
  await fireEvent.press(await screen.findByText('Try again'));
  expect(await screen.findByText('What do you remember about Martín?')).toBeOnTheScreen();
});
