import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Alert } from 'react-native';

import CaptureScreen from '../../app/capture';
import { noteSaved } from '@/backup/noteSaved';
import { getFriend } from '@/db/friends';
import { deleteNote, getNote, updateNote, type NoteToEdit } from '@/db/notes';
import { listTagUses } from '@/db/tags';
import { lock, unlock } from '@/security/appLock';

const mockRouter = { back: jest.fn(), dismissTo: jest.fn() };
const mockParams = { noteId: 'n-1' };

jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => mockParams,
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
jest.mock('@/db/friends', () => ({ getFriend: jest.fn() }));
jest.mock('@/db/notes', () => ({
  getNote: jest.fn(),
  updateNote: jest.fn(),
  deleteNote: jest.fn(),
}));
jest.mock('@/db/tags', () => ({ listTagUses: jest.fn() }));
const mockShowSnackbar = jest.fn();
jest.mock('@/ui/SnackbarHost', () => ({ useSnackbar: () => mockShowSnackbar }));
jest.mock('@/backup/noteSaved', () => ({ noteSaved: jest.fn() }));
jest.mock('@/ui/haptics', () => ({ haptic: jest.fn() }));

const stored: NoteToEdit = {
  id: 'n-1',
  friendId: 'f-1',
  spokeOn: '2026-01-12',
  standalone: true,
  bullets: [
    { id: 'b-1', text: 'Loves jazz', done: false },
    { id: 'b-2', text: 'Rome #followup', done: false },
  ],
};

const alert = jest.spyOn(Alert, 'alert');
let clock: jest.SpyInstance;
let time = 0;
beforeEach(() => {
  jest.clearAllMocks();
  alert.mockImplementation(() => {});
  // Every look at the clock is a second later, so no tap counts as a double tap.
  clock = jest.spyOn(performance, 'now').mockImplementation(() => (time += 1000));
  jest.mocked(getNote).mockResolvedValue(stored);
  jest.mocked(updateNote).mockResolvedValue();
  jest.mocked(deleteNote).mockResolvedValue();
  jest.mocked(listTagUses).mockResolvedValue([]);
  jest.mocked(getFriend).mockResolvedValue({
    id: 'f-1',
    name: 'Martín',
    archived: false,
    lastInTouch: '2026-01-12',
    hasNotes: true,
  });
});
afterEach(() => clock.mockImplementation(() => Date.now()));

const open = async () => {
  await render(<CaptureScreen />);
  await screen.findByTestId('bullet-0');
};
const answer = (text: string) =>
  act(async () =>
    alert.mock.calls
      .at(-1)![2]!
      .find((button) => button.text === text)!
      .onPress?.(),
  );

it("shows the Note's Bullets and date under the Friend's name", async () => {
  await open();
  expect(await screen.findByText('Martín')).toBeOnTheScreen();
  expect(screen.queryByText(/What do you remember/)).toBeNull();
  expect(screen.getByTestId('bullet-0').props.value).toBe('Loves jazz');
  expect(screen.getByTestId('bullet-1').props.value).toBe('Rome #followup');
  expect(screen.getByText(/^Spoke on .*12 Jan/)).toBeOnTheScreen();
});

it('saves which Bullet each text is, with new ones added by Return', async () => {
  await open();
  await fireEvent(screen.getByTestId('bullet-0'), 'selectionChange', {
    nativeEvent: { selection: { start: 10, end: 10 } },
  });
  await fireEvent(screen.getByTestId('bullet-0'), 'submitEditing');
  await fireEvent.changeText(screen.getByTestId('bullet-1'), 'New job #followup');
  await fireEvent.press(screen.getByTestId('capture-save'));
  await waitFor(() => expect(mockRouter.back).toHaveBeenCalled());
  expect(updateNote).toHaveBeenCalledWith(mockDb, 'n-1', {
    spokeOn: '2026-01-12',
    bullets: [
      { id: 'b-1', text: 'Loves jazz' },
      { id: null, text: 'New job #followup' },
      { id: 'b-2', text: 'Rome #followup' },
    ],
  });
  expect(mockShowSnackbar).toHaveBeenCalledWith('Note saved');
  expect(noteSaved).toHaveBeenCalledWith(mockDb);
});

it('keeps the text when saving fails', async () => {
  jest.mocked(updateNote).mockRejectedValue(new Error('disk'));
  await open();
  await fireEvent.changeText(screen.getByTestId('bullet-0'), 'Loves blues');
  await fireEvent.press(screen.getByTestId('capture-save'));
  expect(
    await screen.findByText("Couldn't save this note. Your text is still here."),
  ).toBeOnTheScreen();
  expect(screen.getByTestId('bullet-0').props.value).toBe('Loves blues');
  expect(mockRouter.back).not.toHaveBeenCalled();
  expect(noteSaved).not.toHaveBeenCalled();
});

it('lets a Standalone note change its date, but not a Meetup note', async () => {
  await open();
  expect(screen.getByLabelText(/Change date$/)).toBeOnTheScreen();
  await screen.unmount();
  jest.mocked(getNote).mockResolvedValue({ ...stored, standalone: false });
  await open();
  expect(screen.getByText(/^Spoke on .*12 Jan/)).toBeOnTheScreen();
  expect(screen.queryByLabelText(/Change date$/)).toBeNull();
});

it('offers to delete the Note once no Bullet has text', async () => {
  await open();
  await fireEvent.changeText(screen.getByTestId('bullet-0'), '');
  await fireEvent.changeText(screen.getByTestId('bullet-1'), ' ');
  expect(screen.queryByTestId('capture-save')).toBeNull();
  await fireEvent.press(screen.getByText('Delete note'));
  expect(alert.mock.calls[0]?.[0]).toBe('Delete this note?');
  await answer('Cancel');
  expect(deleteNote).not.toHaveBeenCalled();
  expect(mockRouter.back).not.toHaveBeenCalled();

  await fireEvent.press(screen.getByText('Delete note'));
  await answer('Delete');
  expect(deleteNote).toHaveBeenCalledWith(mockDb, 'n-1');
  expect(updateNote).not.toHaveBeenCalled();
  expect(mockRouter.back).toHaveBeenCalledTimes(1);
  expect(mockShowSnackbar).toHaveBeenCalledWith('Note deleted');
});

it('asks before discarding changes, and only then', async () => {
  await open();
  await fireEvent.press(screen.getByTestId('modal-close'));
  expect(mockRouter.back).toHaveBeenCalledTimes(1);
  expect(alert).not.toHaveBeenCalled();

  await fireEvent.changeText(screen.getByTestId('bullet-0'), 'Loves blues');
  await fireEvent.press(screen.getByTestId('modal-close'));
  expect(alert.mock.calls[0]?.[0]).toBe('Keep your changes as a draft?');
  expect(mockRouter.back).toHaveBeenCalledTimes(1);
});

it('discards nothing from a dialog that is still up on iOS after the app locked', async () => {
  await open();
  await fireEvent.changeText(screen.getByTestId('bullet-0'), 'Loves blues');
  await fireEvent.press(screen.getByTestId('modal-close'));
  await act(async () => lock());
  await answer('Discard');
  expect(mockRouter.back).not.toHaveBeenCalled();
  await act(async () => unlock());
  await answer('Discard');
  expect(mockRouter.back).toHaveBeenCalledTimes(1);
});

it('says so when the Note is gone', async () => {
  jest.mocked(getNote).mockResolvedValue(null);
  await render(<CaptureScreen />);
  expect(await screen.findByText("This note isn't in your notebook any more.")).toBeOnTheScreen();
});

it('keeps an Open Follow-up when it is joined to a Done one', async () => {
  jest.mocked(getNote).mockResolvedValue({
    ...stored,
    bullets: [
      { id: 'b-1', text: 'Rome #followup ', done: true },
      { id: 'b-2', text: 'Job #followup', done: false },
    ],
  });
  await open();
  await fireEvent(screen.getByTestId('bullet-1'), 'selectionChange', {
    nativeEvent: { selection: { start: 0, end: 0 } },
  });
  await fireEvent(screen.getByTestId('bullet-1'), 'keyPress', {
    nativeEvent: { key: 'Backspace' },
  });
  await fireEvent.press(screen.getByTestId('capture-save'));
  expect(updateNote).toHaveBeenCalledWith(mockDb, 'n-1', {
    spokeOn: '2026-01-12',
    bullets: [{ id: 'b-2', text: 'Rome #followup Job #followup' }],
  });
});

it('closes only once on a double tap on Cancel, or Cancel right after Save', async () => {
  await open();
  await fireEvent.press(screen.getByTestId('modal-close'));
  await fireEvent.press(screen.getByTestId('modal-close'));
  expect(mockRouter.back).toHaveBeenCalledTimes(1);
  await screen.unmount();

  mockRouter.back.mockClear();
  await open();
  await fireEvent.press(screen.getByTestId('capture-save'));
  await fireEvent.press(screen.getByTestId('modal-close'));
  expect(mockRouter.back).toHaveBeenCalledTimes(1);
});

it('drops the error once there is no text left to save', async () => {
  jest.mocked(updateNote).mockRejectedValue(new Error('disk'));
  await open();
  await fireEvent.press(screen.getByTestId('capture-save'));
  expect(await screen.findByText(/Couldn't save this note/)).toBeOnTheScreen();
  await fireEvent.changeText(screen.getByTestId('bullet-0'), '');
  await fireEvent.changeText(screen.getByTestId('bullet-1'), '');
  expect(screen.queryByText(/Couldn't save this note/)).toBeNull();
});
