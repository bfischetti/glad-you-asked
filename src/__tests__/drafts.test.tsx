import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Alert, AppState, type AppStateStatus } from 'react-native';

import CaptureScreen from '../../app/capture';
import HomeScreen from '../../app/index';
import { initDatabase } from '@/db';
import { listDrafts } from '@/db/drafts';
import { addFriend } from '@/db/friends';
import { createMeetup, deleteMeetup } from '@/db/meetups';
import { getNote, listMeetupNotes, saveStandaloneNote } from '@/db/notes';
import { openTestDatabase } from '@/db/testing/node-sqlite';
import type { SqlDatabase } from '@/db/tx';
import { addNoteRoute, captureMeetupRoute, editNoteRoute } from '@/ui/captureRoute';

// The screens and the real notebook together: what one leaves behind is what the other opens.

const mockRouter = { push: jest.fn(), back: jest.fn(), dismissTo: jest.fn() };
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual<typeof import('react')>('react');
  return {
    Stack: { Screen: () => null },
    useRouter: () => mockRouter,
    useLocalSearchParams: () => mockParams,
    useFocusEffect: (effect: () => void | (() => void)) => useEffect(() => effect(), [effect]),
  };
});
let mockDb: SqlDatabase;
jest.mock('expo-sqlite', () => ({ useSQLiteContext: () => mockDb }));
let mockIds = 0;
jest.mock('expo-crypto', () => ({ randomUUID: () => `id-${++mockIds}` }));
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
jest.mock('@/notifications/reminders', () => ({ cancelReminders: async () => {} }));
jest.mock('@/backup/noteSaved', () => ({ noteSaved: jest.fn() }));
jest.mock('@/ui/haptics', () => ({ haptic: jest.fn() }));
const mockShowSnackbar = jest.fn();
jest.mock('@/ui/SnackbarHost', () => ({ useSnackbar: () => mockShowSnackbar }));

let ana: string;
let ben: string;
let phoneState: Set<(state: AppStateStatus) => void>;
let clock = 0;
const alert = jest.spyOn(Alert, 'alert');

beforeEach(async () => {
  jest.clearAllMocks();
  alert.mockImplementation(() => {});
  // Every look at the clock is a second later, so no tap counts as a double tap.
  jest.spyOn(performance, 'now').mockImplementation(() => (clock += 1000));
  phoneState = new Set();
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_, listener) => {
    phoneState.add(listener);
    return { remove: () => void phoneState.delete(listener) } as never;
  });
  mockDb = openTestDatabase().db;
  await initDatabase(mockDb);
  ana = (await addFriend(mockDb, 'Ana')).id;
  ben = (await addFriend(mockDb, 'Ben')).id;
});
afterEach(() => jest.mocked(performance.now).mockRestore());

const open = async (route: { params: Record<string, string | undefined> }) => {
  mockParams = JSON.parse(JSON.stringify(route.params));
  await render(<CaptureScreen />);
  await screen.findByTestId('bullet-0');
};
const type = (text: string, bullet = 0) =>
  fireEvent.changeText(screen.getByTestId(`bullet-${bullet}`), text);
const texts = () => screen.getAllByTestId(/^bullet-\d+$/).map((input) => input.props.value);
const press = (testID: string) => fireEvent.press(screen.getByTestId(testID));
const answer = (label: string) =>
  act(async () => alert.mock.lastCall![2]!.find((button) => button.text === label)!.onPress?.());

/** The app goes to the background, and the phone kills it there: nothing is written after that. */
const kill = async () => {
  await act(async () => [...phoneState].forEach((listener) => listener('background')));
  await screen.unmount();
  mockRouter.push.mockClear();
  mockShowSnackbar.mockClear();
};
const rows = () =>
  screen.queryAllByTestId(/^draft-row-/).map((row) => row.props.accessibilityLabel);
/** Home, then the Draft in this row. */
const continueFromHome = async (label: string) => {
  await render(<HomeScreen />);
  await fireEvent.press(await screen.findByLabelText(label));
  const route = mockRouter.push.mock.lastCall![0];
  await screen.unmount();
  await open(route);
};

it('continues a new Note from Home where it was left, and saves it once', async () => {
  await open(addNoteRoute(ana));
  expect(screen.queryByTestId('capture-draft-from')).toBeNull();
  await type('Loves jazz');
  await fireEvent(screen.getByTestId('bullet-0'), 'selectionChange', {
    nativeEvent: { selection: { start: 10, end: 10 } },
  });
  await fireEvent(screen.getByTestId('bullet-0'), 'submitEditing');
  await type('Ask about Rome #followup', 1);
  await fireEvent(screen.getByTestId('spoke-on'), 'press');
  await fireEvent(screen.getByTestId('date-picker'), 'change', {}, new Date(2025, 11, 12, 12));
  await kill();

  await continueFromHome('Ana, draft from today');
  expect(texts()).toEqual(['Loves jazz', 'Ask about Rome #followup']);
  expect(screen.getByText('Spoke on 12 Dec 2025')).toBeOnTheScreen();
  expect(screen.getByText('Draft from today')).toBeOnTheScreen();
  await press('capture-save');
  await waitFor(() => expect(mockRouter.back).toHaveBeenCalledTimes(1));
  expect(mockShowSnackbar).toHaveBeenCalledWith('Note saved');
  await screen.unmount();

  expect(await listDrafts(mockDb)).toEqual([]);
  await render(<HomeScreen />);
  expect(await screen.findByLabelText(/^Ana, in touch/)).toBeOnTheScreen();
  expect(screen.queryByText('Continue writing')).toBeNull();
});

it('keeps nothing without text, whatever the date', async () => {
  await open(addNoteRoute(ana));
  await type('Lo');
  await type('');
  await fireEvent(screen.getByTestId('spoke-on'), 'press');
  await fireEvent(screen.getByTestId('date-picker'), 'change', {}, new Date(2025, 11, 12, 12));
  await kill();
  expect(await listDrafts(mockDb)).toEqual([]);
});

it('opens the Draft from "Add note" too, and discards all of it only when told to', async () => {
  await open(addNoteRoute(ana));
  await type('Half a thought');
  await kill();
  await open(addNoteRoute(ben));
  expect(texts()).toEqual(['']);
  await screen.unmount();

  await open(addNoteRoute(ana));
  expect(texts()).toEqual(['Half a thought']);
  await type('Half a thought and a half');
  await press('modal-close');
  expect(alert.mock.lastCall![0]).toBe('Keep this as a draft?');
  await answer('Keep writing');
  expect(await listDrafts(mockDb)).toHaveLength(1);
  await press('modal-close');
  await answer('Discard');
  await waitFor(() => expect(mockRouter.back).toHaveBeenCalledTimes(1));
  await kill();
  expect(await listDrafts(mockDb)).toEqual([]);
});

it('keeps the Draft on Cancel: without asking if it was not changed, or when chosen', async () => {
  await open(addNoteRoute(ana));
  await type('Half a thought');
  await press('modal-close');
  await answer('Keep draft');
  await waitFor(() => expect(mockRouter.back).toHaveBeenCalledTimes(1));
  expect(mockShowSnackbar.mock.calls).toEqual([['Draft kept']]);
  await kill();
  const [kept] = await listDrafts(mockDb);
  alert.mockClear();

  await open(addNoteRoute(ana));
  // Typed and deleted again is no change.
  await type('Half a thought!');
  await type('Half a thought');
  await press('modal-close');
  await waitFor(() => expect(mockRouter.back).toHaveBeenCalledTimes(2));
  expect(alert).not.toHaveBeenCalled();
  expect(mockShowSnackbar).not.toHaveBeenCalled();
  await screen.unmount();
  expect((await listDrafts(mockDb)).map(({ id }) => id)).toEqual([kept!.id]);
  await open(addNoteRoute(ana));
  expect(texts()).toEqual(['Half a thought']);
});

it.each(['Cancel', 'the phone'])(
  'drops the Draft of a new Note once all its text is deleted, closed by %s',
  async (by) => {
    await open(addNoteRoute(ana));
    await type('Half a thought');
    await kill();
    await open(addNoteRoute(ana));
    await type('');
    if (by === 'Cancel') {
      await press('modal-close');
      await waitFor(() => expect(mockRouter.back).toHaveBeenCalledTimes(1));
      expect(alert).not.toHaveBeenCalled();
    } else await kill();
    await waitFor(async () => expect(await listDrafts(mockDb)).toEqual([]));
  },
);

describe('editing a saved Note', () => {
  const save = async () =>
    (await saveStandaloneNote(mockDb, {
      friendId: ana,
      spokeOn: '2025-12-12',
      bullets: ['Visa #followup', 'Loves jazz'],
    }))!;

  it('leaves it as it was until the edit is continued and saved', async () => {
    const noteId = await save();
    const before = await getNote(mockDb, noteId);
    await open(editNoteRoute(noteId));
    await type('Visa came through', 0);
    await kill();
    expect(await getNote(mockDb, noteId)).toEqual(before);
    // It is no new Note about her.
    await open(addNoteRoute(ana));
    expect(texts()).toEqual(['']);
    await screen.unmount();

    await continueFromHome('Ana, draft from today, editing the note from 12 Dec 2025');
    expect(texts()).toEqual(['Visa came through', 'Loves jazz']);
    await press('capture-save');
    await waitFor(() => expect(mockRouter.back).toHaveBeenCalledTimes(1));
    // The same Bullets, not new ones.
    expect((await getNote(mockDb, noteId))!.bullets).toEqual([
      { ...before!.bullets[0], text: 'Visa came through' },
      before!.bullets[1],
    ]);
    expect(await listDrafts(mockDb)).toEqual([]);
  });

  it('keeps an edit that cleared all the text, or only changed the date', async () => {
    const noteId = await save();
    await open(editNoteRoute(noteId));
    await type('', 0);
    await type('', 1);
    // Clearing it is a change too.
    await press('modal-close');
    await answer('Keep draft');
    await waitFor(() => expect(mockRouter.back).toHaveBeenCalledTimes(1));
    await screen.unmount();
    await open(editNoteRoute(noteId));
    expect(texts()).toEqual(['']);
    expect(screen.getByTestId('capture-delete')).toBeOnTheScreen();
    await fireEvent(screen.getByTestId('spoke-on'), 'press');
    await fireEvent(screen.getByTestId('date-picker'), 'change', {}, new Date(2025, 11, 2, 12));
    await press('modal-close');
    expect(alert.mock.lastCall![0]).toBe('Keep your changes as a draft?');
    await answer('Discard');
    await kill();

    await open(editNoteRoute(noteId));
    expect(texts()).toEqual(['Visa #followup', 'Loves jazz']);
    await fireEvent(screen.getByTestId('spoke-on'), 'press');
    await fireEvent(screen.getByTestId('date-picker'), 'change', {}, new Date(2025, 11, 1, 12));
    await kill();
    await open(editNoteRoute(noteId));
    expect(screen.getByText('Spoke on 1 Dec 2025')).toBeOnTheScreen();
  });

  it('keeps nothing once it is as the saved Note again', async () => {
    const noteId = await save();
    await open(editNoteRoute(noteId));
    await type('Loves blues', 1);
    await kill();
    await open(editNoteRoute(noteId));
    await type('Loves jazz', 1);
    await kill();
    expect(await listDrafts(mockDb)).toEqual([]);
  });
});

describe('after a Meetup', () => {
  let meetupId: string;
  beforeEach(async () => {
    const yesterday = new Date(Date.now() - 24 * 3600 * 1000);
    const lastWeek = new Date(Date.now() - 7 * 24 * 3600 * 1000);
    meetupId = await createMeetup(
      mockDb,
      { startsAt: yesterday, place: null, friendIds: [ana, ben] },
      { now: () => lastWeek, newId: () => 'm-1' },
    );
  });
  const benAsked = () => screen.findByText('What do you remember about Ben?');

  it('continues just the one Note from Home, tied to the Meetup', async () => {
    await open(captureMeetupRoute(meetupId));
    await type('Visa');
    await press('capture-save');
    await benAsked();
    await type('New job');
    await kill();

    await render(<HomeScreen />);
    await screen.findByText('Continue writing');
    expect(rows()).toEqual([expect.stringMatching(/^Ben, draft from today, meetup on /)]);
    await press('draft-row-0');
    const route = mockRouter.push.mock.lastCall![0];
    await screen.unmount();
    await open(route);
    expect(texts()).toEqual(['New job']);
    expect(screen.queryByText(/ of /)).toBeNull();
    expect(screen.queryByTestId('capture-skip')).toBeNull();
    await press('capture-save');
    await waitFor(() => expect(mockRouter.back).toHaveBeenCalledTimes(1));
    const notes = await listMeetupNotes(mockDb, meetupId);
    expect(notes.map(({ friendId }) => friendId).sort()).toEqual([ana, ben].sort());
    expect(await listDrafts(mockDb)).toEqual([]);
  });

  it('keeps a Draft on Skip as on Cancel, and goes on to the next Friend', async () => {
    await open(captureMeetupRoute(meetupId));
    await type('Half a thought');
    await press('capture-skip');
    await answer('Keep draft');
    await benAsked();
    await press('capture-skip');
    // Not when one of the Notes was saved, which matters more.
    await waitFor(() => expect(mockShowSnackbar.mock.calls).toEqual([['Draft kept']]));
    await kill();

    // Not changed, so nothing to ask.
    alert.mockClear();
    await open(captureMeetupRoute(meetupId));
    expect(texts()).toEqual(['Half a thought']);
    await press('capture-skip');
    await benAsked();
    expect(alert).not.toHaveBeenCalled();
    await type('New job');
    await press('capture-save');
    await waitFor(() => expect(mockShowSnackbar.mock.calls).toEqual([['1 note saved']]));
    await screen.unmount();
    expect(await listDrafts(mockDb)).toHaveLength(1);
  });

  it('asks before Skip loses something, and goes on to the next Friend', async () => {
    await open(captureMeetupRoute(meetupId));
    await type('Half a thought');
    await press('capture-skip');
    expect(alert.mock.lastCall![0]).toBe('Keep this as a draft?');
    await answer('Keep writing');
    expect(screen.getByText('1 of 2')).toBeOnTheScreen();
    await press('capture-skip');
    await answer('Discard');
    await benAsked();
    expect(texts()).toEqual(['']);
    expect(await listDrafts(mockDb)).toEqual([]);

    alert.mockClear();
    await press('capture-skip');
    await waitFor(() => expect(mockRouter.back).toHaveBeenCalledTimes(1));
    expect(alert).not.toHaveBeenCalled();
  });

  it('stays as a Standalone one when the Meetup is deleted, next to one she already has', async () => {
    await open(addNoteRoute(ana));
    await type('Moving');
    await kill();
    await open(captureMeetupRoute(meetupId));
    await type('Visa');
    await kill();
    await deleteMeetup(mockDb, meetupId);

    await render(<HomeScreen />);
    await screen.findByText('Continue writing');
    // Told apart by their dates.
    expect(rows()).toEqual([
      expect.stringMatching(/^Ana, draft from today, spoke on /),
      expect.stringMatching(/^Ana, draft from today, spoke on /),
    ]);
    await press('draft-row-1');
    const route = mockRouter.push.mock.lastCall![0];
    await screen.unmount();
    // Home opens the one tapped, "Add note" the one changed last.
    await open(route);
    expect(texts()).toEqual(['Moving']);
    await screen.unmount();
    await open(addNoteRoute(ana));
    expect(texts()).toEqual(['Visa']);
    expect(screen.getByText('Spoke on Yesterday')).toBeOnTheScreen();
  });
});

it('goes Home when the Draft is gone', async () => {
  mockParams = { draftId: 'gone' };
  await render(<CaptureScreen />);
  await waitFor(() => expect(mockRouter.dismissTo).toHaveBeenCalledWith('/'));
});
