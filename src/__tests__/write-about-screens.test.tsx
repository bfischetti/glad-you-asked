import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Platform, ScrollView, TextInput } from 'react-native';

import CaptureScreen from '../../app/capture';
import { noteSaved } from '@/backup/noteSaved';
import WriteAboutScreen from '../../app/write';
import { addFriend, getFriend, listFriends, unarchiveFriend } from '@/db/friends';
import { friendUnarchived } from '@/notifications/reminders';
import { saveStandaloneNote } from '@/db/notes';
import { listTagUses } from '@/db/tags';
import { toLocalDate } from '@/domain/localDate';
import { haptic } from '@/ui/haptics';

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
let mockParams: Record<string, string> = {};

jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => mockParams,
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
jest.mock('@/notifications/reminders', () => ({
  friendUnarchived: jest.fn(async () => {}),
  refreshDateReminders: jest.fn(async () => {}),
}));
jest.mock('@/db/friends', () => ({
  listFriends: jest.fn(),
  getFriend: jest.fn(),
  addFriend: jest.fn(),
  unarchiveFriend: jest.fn(),
}));
const mockShowSnackbar = jest.fn();
jest.mock('@/ui/SnackbarHost', () => ({ useSnackbar: () => mockShowSnackbar }));
jest.mock('@/backup/noteSaved', () => ({ noteSaved: jest.fn() }));
jest.mock('@/ui/haptics', () => ({ haptic: jest.fn() }));
jest.mock('@/db/notes', () => ({ saveStandaloneNote: jest.fn() }));
jest.mock('@/db/tags', () => ({ listTagUses: jest.fn() }));

const martin = {
  id: 'f-martin',
  name: 'Martín',
  archived: false,
  lastInTouch: null,
  hasNotes: false,
};
const ana = { ...martin, id: 'f-ana', name: 'Ana' };
const lucia = { id: 'f-lucia', name: 'Lucía', archived: true, lastInTouch: null, hasNotes: true };

const today = toLocalDate(new Date());
const yesterday = toLocalDate(new Date(Date.now() - 24 * 3600 * 1000));

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = {};
});

describe('Write about…', () => {
  it('finds Martín for "martin", offers to add below, and hides Archived friends', async () => {
    jest.mocked(listFriends).mockResolvedValue([martin, lucia]);
    await render(<WriteAboutScreen />);
    await fireEvent.changeText(screen.getByTestId('write-search'), 'martin');
    expect(await screen.findByText('Martín')).toBeOnTheScreen();
    expect(screen.getByText('Add another “martin”')).toBeOnTheScreen();
    expect(screen.getByTestId('write-add')).toHaveAccessibleName('Add another “martin”');

    await fireEvent.changeText(screen.getByTestId('write-search'), 'luc');
    expect(screen.queryByText('Lucía')).toBeNull();
  });

  it('adds a new Friend and opens Capture for them', async () => {
    jest.mocked(listFriends).mockResolvedValue([martin]);
    jest.mocked(addFriend).mockResolvedValue({ ...martin, id: 'f-ana', name: 'Ana' });
    await render(<WriteAboutScreen />);
    expect(await screen.findByText('Martín')).toBeOnTheScreen();

    await fireEvent.changeText(screen.getByTestId('write-search'), 'Ana');
    await fireEvent.press(screen.getByText('Add “Ana”'));
    expect(await screen.findByLabelText('Remove Ana')).toBeOnTheScreen();
    expect(screen.getByTestId('write-search').props.value).toBe('');
    expect(mockRouter.replace).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByTestId('write-go'));
    expect(mockRouter.replace).toHaveBeenCalledWith({
      pathname: '/capture',
      params: { friendIds: 'f-ana', spokeOn: today },
    });
    expect(addFriend).toHaveBeenCalledWith(expect.anything(), 'Ana');
  });

  it('adds the Friend only once when Add is tapped twice', async () => {
    jest.mocked(listFriends).mockResolvedValue([]);
    let finish: (f: typeof martin) => void = () => {};
    jest.mocked(addFriend).mockReturnValue(new Promise((resolve) => (finish = resolve)));
    await render(<WriteAboutScreen />);
    await screen.findByText('Type a name to add your first friend.');

    await fireEvent.changeText(screen.getByTestId('write-search'), 'Ana');
    await fireEvent.press(screen.getByText('Add “Ana”'));
    await fireEvent.press(screen.getByText('Add “Ana”'));
    await fireEvent(screen.getByTestId('write-search'), 'submitEditing');
    finish({ ...martin, id: 'f-ana', name: 'Ana' });

    expect(await screen.findAllByLabelText('Remove Ana')).toHaveLength(1);
    expect(addFriend).toHaveBeenCalledTimes(1);
  });

  it('says Friends could not be read instead of inviting a first Friend', async () => {
    jest.mocked(listFriends).mockRejectedValue(new Error('disk'));
    await render(<WriteAboutScreen />);
    expect(await screen.findByText("Couldn't open your notebook.")).toBeOnTheScreen();
    expect(screen.queryByText('Type a name to add your first friend.')).toBeNull();
  });

  it('opens Capture for an existing Friend', async () => {
    jest.mocked(listFriends).mockResolvedValue([martin]);
    await render(<WriteAboutScreen />);
    await waitFor(() => expect(screen.getByText('Martín')).toBeOnTheScreen());
    expect(screen.getByTestId('write-go')).toBeDisabled();
    await fireEvent.press(screen.getByText('Martín'));
    expect(screen.getByText('Write')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('write-go'));
    expect(mockRouter.replace).toHaveBeenCalledWith({
      pathname: '/capture',
      params: { friendIds: 'f-martin', spokeOn: today },
    });
  });

  it('picks several Friends, in order, with one Spoke on date for all', async () => {
    jest.mocked(listFriends).mockResolvedValue([ana, martin]);
    await render(<WriteAboutScreen />);
    await fireEvent.changeText(screen.getByTestId('write-search'), 'mart');
    await fireEvent.press(await screen.findByText('Martín'));
    // The search is ready for the next Friend.
    expect(screen.getByTestId('write-search').props.value).toBe('');
    await fireEvent.press(screen.getByLabelText(/^Ana, /));
    expect(screen.getByLabelText('Remove Martín')).toBeOnTheScreen();
    expect(screen.getByLabelText('Remove Ana')).toBeOnTheScreen();
    expect(jest.mocked(haptic).mock.calls).toEqual([['selection'], ['selection']]);

    await fireEvent(screen.getByTestId('spoke-on'), 'press');
    await fireEvent(
      screen.getByTestId('date-picker'),
      'change',
      {},
      new Date(`${yesterday}T12:00`),
    );
    expect(screen.getByText('Spoke on Yesterday')).toBeOnTheScreen();

    await fireEvent.press(screen.getByText('Write (2)'));
    expect(mockRouter.replace).toHaveBeenCalledWith({
      pathname: '/capture',
      params: { friendIds: 'f-martin,f-ana', spokeOn: yesterday },
    });
  });

  it('unpicks a Friend from the row or the chip', async () => {
    jest.mocked(listFriends).mockResolvedValue([ana, martin]);
    await render(<WriteAboutScreen />);
    await fireEvent.press(await screen.findByLabelText(/^Ana, /));
    await fireEvent.press(screen.getByLabelText(/^Martín, /));
    await fireEvent.press(screen.getByLabelText(/^Ana, .*, picked$/));
    expect(screen.queryByLabelText('Remove Ana')).toBeNull();
    await fireEvent.press(screen.getByLabelText('Remove Martín'));
    expect(screen.queryByLabelText('Remove Martín')).toBeNull();
    expect(screen.getByTestId('write-go')).toBeDisabled();
  });

  it('unarchives and picks an Archived friend with exactly the typed name', async () => {
    jest.mocked(listFriends).mockResolvedValue([lucia]);
    jest.mocked(unarchiveFriend).mockResolvedValue(undefined);
    await render(<WriteAboutScreen />);
    await fireEvent.changeText(screen.getByTestId('write-search'), 'lucia');
    await fireEvent.press(await screen.findByText('“Lucía” is archived · Unarchive'));
    expect(await screen.findByLabelText('Remove Lucía')).toBeOnTheScreen();
    expect(unarchiveFriend).toHaveBeenCalledWith(expect.anything(), 'f-lucia');
    expect(friendUnarchived).toHaveBeenCalledWith(expect.anything(), 'f-lucia');
    expect(screen.getByLabelText(/^Lucía, .*, picked$/)).toBeOnTheScreen();
  });

  it('goes straight to Capture on Return, but only while nothing is picked', async () => {
    jest.mocked(listFriends).mockResolvedValue([ana, martin]);
    await render(<WriteAboutScreen />);
    await fireEvent.press(await screen.findByLabelText(/^Ana, /));
    await fireEvent.changeText(screen.getByTestId('write-search'), 'martin');
    await fireEvent(screen.getByTestId('write-search'), 'submitEditing');
    expect(mockRouter.replace).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByLabelText('Remove Ana'));
    await fireEvent(screen.getByTestId('write-search'), 'submitEditing');
    expect(mockRouter.replace).toHaveBeenCalledWith({
      pathname: '/capture',
      params: { friendIds: 'f-martin', spokeOn: today },
    });
  });

  it('explains how to start when there are no Friends', async () => {
    jest.mocked(listFriends).mockResolvedValue([]);
    await render(<WriteAboutScreen />);
    expect(await screen.findByText('Type a name to add your first friend.')).toBeOnTheScreen();
  });
});

/** Real time plus the pauses tests make between taps. */
let paused = 0;
const realNow = Date.now;
let clock: jest.SpyInstance;
beforeEach(() => {
  paused = 0;
  clock = jest.spyOn(performance, 'now').mockImplementation(() => realNow() + paused);
});
// React Native's Jest setup already mocks it, so there is no original to restore.
afterEach(() => clock.mockImplementation(realNow));

/** A tap someone means, not the second half of a double tap. */
const tapAfterPause = async (element: Parameters<typeof fireEvent.press>[0]) => {
  paused += 1000;
  await fireEvent.press(element);
};

describe('Capture', () => {
  beforeEach(() => {
    mockParams = { friendIds: 'f-martin', spokeOn: today };
    jest.mocked(getFriend).mockResolvedValue(martin);
    jest.mocked(listTagUses).mockResolvedValue([]);
  });

  it('asks about the Friend and defaults Spoke on to today', async () => {
    await render(<CaptureScreen />);
    expect(await screen.findByText('What do you remember about Martín?')).toBeOnTheScreen();
    expect(screen.getByText('Spoke on Today')).toBeOnTheScreen();
  });

  it('suggests what to write only while the one Bullet is empty', async () => {
    const hint = () =>
      screen.queryByText('What did you talk about?', { includeHiddenElements: true });
    await render(<CaptureScreen />);
    expect(hint()).toBeOnTheScreen();
    // The placeholder sets the height, so the input's box holds it when it wraps.
    expect(screen.getByTestId('bullet-0')).toHaveStyle({ position: 'absolute' });
    await fireEvent.changeText(screen.getByTestId('bullet-0'), 'L');
    expect(hint()).toBeNull();
    expect(screen.getByTestId('bullet-0')).not.toHaveStyle({ position: 'absolute' });
    await fireEvent.changeText(screen.getByTestId('bullet-0'), '');
    expect(hint()).toBeOnTheScreen();
    await fireEvent(screen.getByTestId('bullet-0'), 'submitEditing');
    expect(hint()).toBeNull();
  });

  it('scrolls to a Bullet added below the bar', async () => {
    const scrollTo = jest.spyOn(
      (ScrollView as unknown as { prototype: { scrollTo: (to: object) => void } }).prototype,
      'scrollTo',
    );
    const layout = (id: string, y: number, height: number) =>
      fireEvent(screen.getByTestId(id), 'layout', {
        nativeEvent: { layout: { x: 0, y, width: 300, height } },
      });
    await render(<CaptureScreen />);
    await layout('capture-scroll', 0, 200);
    await layout('bullet-row-0', 120, 48);
    await fireEvent(screen.getByTestId('bullet-0'), 'focus');
    expect(scrollTo).not.toHaveBeenCalled();
    await fireEvent(screen.getByTestId('bullet-0'), 'submitEditing');
    await fireEvent(screen.getByTestId('bullet-1'), 'focus');
    await layout('bullet-row-1', 172, 48);
    await fireEvent(screen.getByTestId('capture-scroll'), 'contentSizeChange', 300, 260);
    expect(scrollTo).toHaveBeenCalledWith({ y: 20, animated: true });
    scrollTo.mockClear();

    // It wraps. The phone reports the content's new size before the row's.
    await fireEvent(screen.getByTestId('capture-scroll'), 'contentSizeChange', 300, 282);
    await layout('bullet-row-1', 172, 70);
    expect(scrollTo).toHaveBeenCalledWith({ y: 42, animated: true });
    scrollTo.mockClear();

    // Another Bullet's size is no reason to scroll.
    await layout('bullet-row-0', 120, 47);
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it.each(['ios', 'android'] as const)(
    'opens with the cursor in the Bullet and the keyboard up on %s',
    async (os) => {
      const platform = jest.replaceProperty(Platform, 'OS', os);
      const focus = jest.spyOn(TextInput.prototype, 'focus');
      await render(<CaptureScreen />);
      await screen.findByText('What do you remember about Martín?');
      // On Android only autoFocus waits until the keyboard can open.
      expect(screen.getByTestId('bullet-0').props.autoFocus).toBe(true);
      expect(focus).toHaveBeenCalledTimes(os === 'android' ? 0 : 1);

      await fireEvent.changeText(screen.getByTestId('bullet-0'), 'One');
      await fireEvent(screen.getByTestId('bullet-0'), 'submitEditing');
      expect(screen.getByTestId('bullet-0').props.autoFocus).toBe(false);
      expect(screen.getByTestId('bullet-1').props.autoFocus).toBe(false);
      platform.restore();
      focus.mockRestore();
    },
  );

  it('starts a new Bullet below on Return', async () => {
    await render(<CaptureScreen />);
    await fireEvent.changeText(screen.getByTestId('bullet-0'), 'Loves jazz');
    await fireEvent(screen.getByTestId('bullet-0'), 'selectionChange', {
      nativeEvent: { selection: { start: 10, end: 10 } },
    });
    await fireEvent(screen.getByTestId('bullet-0'), 'submitEditing');
    expect(screen.getByTestId('bullet-1')).toBeOnTheScreen();
    expect(screen.getByTestId('bullet-0').props.value).toBe('Loves jazz');
  });

  it('saves the Bullets as a Standalone note for today and closes', async () => {
    jest.mocked(saveStandaloneNote).mockResolvedValue('n-1');
    await render(<CaptureScreen />);
    await fireEvent.changeText(screen.getByTestId('bullet-0'), 'Loves jazz');
    await fireEvent(screen.getByTestId('bullet-0'), 'selectionChange', {
      nativeEvent: { selection: { start: 10, end: 10 } },
    });
    await fireEvent(screen.getByTestId('bullet-0'), 'submitEditing');
    await fireEvent.changeText(screen.getByTestId('bullet-1'), 'Ask about Rome #followup');
    await tapAfterPause(screen.getByTestId('capture-save'));

    await waitFor(() => expect(mockRouter.back).toHaveBeenCalled());
    expect(saveStandaloneNote).toHaveBeenCalledWith(expect.anything(), {
      friendId: 'f-martin',
      spokeOn: toLocalDate(new Date()),
      bullets: ['Loves jazz', 'Ask about Rome #followup'],
    });
    expect(mockShowSnackbar).toHaveBeenCalledWith('Note saved');
    expect(jest.mocked(haptic).mock.calls).toEqual([['success']]);
    expect(noteSaved).toHaveBeenCalledTimes(1);
  });

  it('says nothing when there was no Note to save', async () => {
    // What the repository answers when every Bullet is empty.
    jest.mocked(saveStandaloneNote).mockResolvedValue(null);
    await render(<CaptureScreen />);
    await tapAfterPause(screen.getByTestId('capture-save'));
    await waitFor(() => expect(mockRouter.back).toHaveBeenCalled());
    expect(mockShowSnackbar).not.toHaveBeenCalled();
    expect(haptic).not.toHaveBeenCalled();
    expect(noteSaved).not.toHaveBeenCalled();
  });

  it('keeps the text and shows an error when saving fails', async () => {
    jest.mocked(saveStandaloneNote).mockRejectedValue(new Error('disk'));
    await render(<CaptureScreen />);
    await fireEvent.changeText(screen.getByTestId('bullet-0'), 'Loves jazz');
    await tapAfterPause(screen.getByTestId('capture-save'));

    expect(
      await screen.findByText("Couldn't save this note. Your text is still here."),
    ).toBeOnTheScreen();
    expect(mockRouter.back).not.toHaveBeenCalled();
    expect(screen.getByTestId('bullet-0').props.value).toBe('Loves jazz');
    expect(mockShowSnackbar).not.toHaveBeenCalled();
    expect(jest.mocked(haptic).mock.calls).toEqual([['error']]);
    expect(noteSaved).not.toHaveBeenCalled();
  });

  it("deletes a selected Bullet's text on Backspace without touching the others", async () => {
    await render(<CaptureScreen />);
    const type = async (index: number, text: string) => {
      await fireEvent.changeText(screen.getByTestId(`bullet-${index}`), text);
      await fireEvent(screen.getByTestId(`bullet-${index}`), 'selectionChange', {
        nativeEvent: { selection: { start: text.length, end: text.length } },
      });
    };
    await type(0, 'first');
    await fireEvent(screen.getByTestId('bullet-0'), 'submitEditing');
    await type(1, 'second');
    await fireEvent(screen.getByTestId('bullet-1'), 'submitEditing');
    await type(2, 'third');

    // Select all of "second", then Backspace: the key press, then the text change.
    await fireEvent(screen.getByTestId('bullet-1'), 'selectionChange', {
      nativeEvent: { selection: { start: 0, end: 6 } },
    });
    await fireEvent(screen.getByTestId('bullet-1'), 'keyPress', {
      nativeEvent: { key: 'Backspace' },
    });
    await fireEvent.changeText(screen.getByTestId('bullet-1'), '');

    expect([0, 1, 2].map((i) => screen.getByTestId(`bullet-${i}`).props.value)).toEqual([
      'first',
      '',
      'third',
    ]);
  });

  describe("Backspace after deleting a Bullet's only letter", () => {
    let now = 0;
    beforeEach(() => {
      now = 1_000_000;
      jest.spyOn(Date, 'now').mockImplementation(() => now);
    });
    afterEach(() => jest.restoreAllMocks());

    const select = (index: number, at: number) =>
      fireEvent(screen.getByTestId(`bullet-${index}`), 'selectionChange', {
        nativeEvent: { selection: { start: at, end: at } },
      });
    const key = (index: number) =>
      fireEvent(screen.getByTestId(`bullet-${index}`), 'keyPress', {
        nativeEvent: { key: 'Backspace' },
      });
    const values = () =>
      screen.getAllByTestId(/^bullet-\d+$/).map((input) => input.props.value as string);

    async function firstThenA() {
      await render(<CaptureScreen />);
      await fireEvent.changeText(screen.getByTestId('bullet-0'), 'first');
      await select(0, 5);
      await fireEvent(screen.getByTestId('bullet-0'), 'submitEditing');
      await select(1, 0);
      now += 1000;
      await fireEvent.changeText(screen.getByTestId('bullet-1'), 'a');
      await select(1, 1);
      now += 1000;
    }

    it('keeps the Bullet when Android sends the text change before the key', async () => {
      await firstThenA();
      await fireEvent.changeText(screen.getByTestId('bullet-1'), '');
      await select(1, 0);
      now += 5;
      await key(1);
      expect(values()).toEqual(['first', '']);

      // A second Backspace on the now-empty Bullet removes it.
      now += 1000;
      await key(1);
      expect(values()).toEqual(['first']);
    });

    it('keeps the Bullet when iOS sends the key before the text change', async () => {
      await firstThenA();
      await key(1);
      await fireEvent.changeText(screen.getByTestId('bullet-1'), '');
      await select(1, 0);
      expect(values()).toEqual(['first', '']);

      now += 1000;
      await key(1);
      expect(values()).toEqual(['first']);
    });
  });

  it('saves only once when Save is tapped twice', async () => {
    let finish: (id: string) => void = () => {};
    jest.mocked(saveStandaloneNote).mockReturnValue(new Promise((resolve) => (finish = resolve)));
    await render(<CaptureScreen />);
    await fireEvent.changeText(screen.getByTestId('bullet-0'), 'Loves jazz');
    await tapAfterPause(screen.getByTestId('capture-save'));
    await tapAfterPause(screen.getByTestId('capture-save'));
    finish('n-1');

    await waitFor(() => expect(mockRouter.back).toHaveBeenCalledTimes(1));
    expect(saveStandaloneNote).toHaveBeenCalledTimes(1);
  });

  it('closes without asking when nothing was typed', async () => {
    await render(<CaptureScreen />);
    await fireEvent.press(await screen.findByTestId('modal-close'));
    expect(mockRouter.back).toHaveBeenCalled();
    expect(saveStandaloneNote).not.toHaveBeenCalled();
  });

  describe('tag chips', () => {
    const chips = () => screen.getAllByTestId(/^chip-/).map((chip) => chip.props.testID);
    const cursorAt = (bullet: string, position: number) =>
      fireEvent(screen.getByTestId(bullet), 'selectionChange', {
        nativeEvent: { selection: { start: position, end: position } },
      });

    it('shows only the fixed Tags when there are no free-form ones, or they fail to load', async () => {
      jest.mocked(listTagUses).mockRejectedValue(new Error('disk'));
      await render(<CaptureScreen />);
      expect(await screen.findByText('What do you remember about Martín?')).toBeOnTheScreen();
      expect(chips()).toEqual(['chip-followup', 'chip-sensitive']);
    });

    it('adds the most used free-form Tags after them', async () => {
      jest.mocked(listTagUses).mockResolvedValue([
        { tag: 'call', uses: 1 },
        { tag: 'work', uses: 4 },
      ]);
      await render(<CaptureScreen />);
      expect(await screen.findByText('#work')).toBeOnTheScreen();
      expect(chips().slice(2)).toEqual(['chip-work', 'chip-call']);
    });

    it('puts the Tag at the cursor of the focused Bullet and marks the chip selected', async () => {
      await render(<CaptureScreen />);
      await fireEvent.changeText(screen.getByTestId('bullet-0'), 'Loves jazz');
      await cursorAt('bullet-0', 10);
      await fireEvent(screen.getByTestId('bullet-0'), 'submitEditing');
      await fireEvent(screen.getByTestId('bullet-1'), 'focus');
      await fireEvent.changeText(screen.getByTestId('bullet-1'), 'Ask about Rome');
      await cursorAt('bullet-1', 14);
      expect(screen.getByTestId('chip-followup')).not.toBeSelected();

      await fireEvent.press(screen.getByTestId('chip-followup'));
      expect(screen.getByTestId('bullet-1').props.value).toBe('Ask about Rome #followup ');
      expect(screen.getByTestId('bullet-0').props.value).toBe('Loves jazz');
      expect(screen.getByTestId('chip-followup')).toBeSelected();

      await fireEvent.press(screen.getByTestId('chip-followup'));
      expect(screen.getByTestId('bullet-1').props.value).toBe('Ask about Rome #followup ');
      // Only the tap that added the Tag is felt.
      expect(jest.mocked(haptic).mock.calls).toEqual([['selection']]);

      await fireEvent(screen.getByTestId('bullet-0'), 'focus');
      expect(screen.getByTestId('chip-followup')).not.toBeSelected();
    });
  });
});

describe('Capture for several Friends', () => {
  const friends = [martin, { ...lucia, archived: false }, ana];

  beforeEach(() => {
    mockParams = { friendIds: 'f-martin,f-lucia,f-ana', spokeOn: yesterday };
    jest
      .mocked(getFriend)
      .mockImplementation(async (_db, id) => friends.find((f) => f.id === id) ?? null);
    jest.mocked(saveStandaloneNote).mockResolvedValue('n-1');
  });

  const write = (text: string) => fireEvent.changeText(screen.getByTestId('bullet-0'), text);

  it('opens one screen per Friend, saves what was written and skips the rest', async () => {
    await render(<CaptureScreen />);
    expect(await screen.findByText('What do you remember about Martín?')).toBeOnTheScreen();
    expect(screen.getByLabelText('Friend 1 of 3')).toBeOnTheScreen();
    expect(screen.getByText('Applies to all 3 notes')).toBeOnTheScreen();
    await write('New job');
    await tapAfterPause(screen.getByText('Next'));

    expect(await screen.findByText('What do you remember about Lucía?')).toBeOnTheScreen();
    expect(screen.getByText('2 of 3')).toBeOnTheScreen();
    expect(screen.getByTestId('bullet-0').props.value).toBe('');
    await write('Never saved');
    await tapAfterPause(screen.getByText('Skip'));

    expect(await screen.findByText('What do you remember about Ana?')).toBeOnTheScreen();
    await write('Moving');
    expect(mockRouter.back).not.toHaveBeenCalled();
    await tapAfterPause(screen.getByText('Save'));

    await waitFor(() => expect(mockRouter.back).toHaveBeenCalledTimes(1));
    expect(jest.mocked(saveStandaloneNote).mock.calls.map(([, note]) => note)).toEqual([
      { friendId: 'f-martin', spokeOn: yesterday, bullets: ['New job'] },
      { friendId: 'f-ana', spokeOn: yesterday, bullets: ['Moving'] },
    ]);
  });

  it('uses a date changed midway for the remaining Friends', async () => {
    await render(<CaptureScreen />);
    await tapAfterPause(await screen.findByText('Skip'));
    await screen.findByText('What do you remember about Lucía?');
    // Notes already behind us keep their date, so it no longer applies to all.
    expect(screen.queryByText('Applies to all 3 notes')).toBeNull();
    await fireEvent(screen.getByTestId('spoke-on'), 'press');
    await fireEvent(screen.getByTestId('date-picker'), 'change', {}, new Date());
    await tapAfterPause(screen.getByText('Skip'));
    await screen.findByText('What do you remember about Ana?');
    expect(screen.getByText('Spoke on Today')).toBeOnTheScreen();
  });

  it.each(['Next', 'Skip'])('ignores the second half of a double tap on %s', async (button) => {
    await render(<CaptureScreen />);
    await screen.findByText('What do you remember about Martín?');
    await write('New job');
    await tapAfterPause(screen.getByText(button));
    await screen.findByText('What do you remember about Lucía?');
    paused += 120;
    await fireEvent.press(screen.getByText(button));
    expect(screen.getByText('2 of 3')).toBeOnTheScreen();

    await tapAfterPause(screen.getByText(button));
    expect(await screen.findByText('What do you remember about Ana?')).toBeOnTheScreen();
  });

  it('ignores the second half of a double tap on Write, for one Friend or several', async () => {
    await render(<CaptureScreen />);
    await fireEvent.press(await screen.findByText('Next'));
    expect(screen.getByText('1 of 3')).toBeOnTheScreen();
    await screen.unmount();

    mockParams = { friendIds: 'f-martin', spokeOn: today };
    await render(<CaptureScreen />);
    await fireEvent.press(await screen.findByText('Save'));
    expect(mockRouter.back).not.toHaveBeenCalled();
    expect(saveStandaloneNote).not.toHaveBeenCalled();
  });

  it('counts only the Notes really saved, not skipped or empty ones', async () => {
    jest.mocked(saveStandaloneNote).mockResolvedValueOnce('n-1').mockResolvedValueOnce(null);
    await render(<CaptureScreen />);
    await screen.findByText('What do you remember about Martín?');
    await write('New job');
    await tapAfterPause(screen.getByText('Next'));
    await screen.findByText('What do you remember about Lucía?');
    await tapAfterPause(screen.getByText('Next'));
    await screen.findByText('What do you remember about Ana?');
    await write('Moving');
    await tapAfterPause(screen.getByText('Save'));
    await waitFor(() => expect(mockShowSnackbar.mock.calls).toEqual([['2 notes saved']]));
    expect(jest.mocked(haptic).mock.calls).toEqual([['success'], ['success']]);
  });

  it('says nothing when every Friend was skipped', async () => {
    mockParams = { friendIds: 'f-martin,f-ana', spokeOn: today };
    await render(<CaptureScreen />);
    await tapAfterPause(await screen.findByText('Skip'));
    await screen.findByText('What do you remember about Ana?');
    await tapAfterPause(screen.getByText('Skip'));
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
    expect(mockShowSnackbar).not.toHaveBeenCalled();
  });

  it('says nothing on Cancel before any Note was saved', async () => {
    await render(<CaptureScreen />);
    await screen.findByText('What do you remember about Martín?');
    await fireEvent.press(screen.getByTestId('modal-close'));
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
    expect(mockShowSnackbar).not.toHaveBeenCalled();
  });

  it('closes after skipping the last Friend', async () => {
    mockParams = { friendIds: 'f-martin,f-ana', spokeOn: today };
    await render(<CaptureScreen />);
    await tapAfterPause(await screen.findByText('Skip'));
    await screen.findByText('What do you remember about Ana?');
    await tapAfterPause(screen.getByText('Skip'));
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
    expect(saveStandaloneNote).not.toHaveBeenCalled();
  });

  it('stops for good on Cancel, keeping the Notes saved so far', async () => {
    await render(<CaptureScreen />);
    await screen.findByText('What do you remember about Martín?');
    await write('New job');
    await tapAfterPause(screen.getByText('Next'));
    await screen.findByText('What do you remember about Lucía?');
    await fireEvent.press(screen.getByTestId('modal-close'));
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
    expect(saveStandaloneNote).toHaveBeenCalledTimes(1);
    expect(mockShowSnackbar.mock.calls).toEqual([['1 note saved']]);
  });

  it('stays on the Friend whose Note could not be saved', async () => {
    jest.mocked(saveStandaloneNote).mockRejectedValue(new Error('disk'));
    await render(<CaptureScreen />);
    await screen.findByText('What do you remember about Martín?');
    await write('New job');
    await tapAfterPause(screen.getByText('Next'));
    expect(
      await screen.findByText("Couldn't save this note. Your text is still here."),
    ).toBeOnTheScreen();
    expect(screen.getByText('What do you remember about Martín?')).toBeOnTheScreen();
  });

  it('has no counter or Skip for a single Friend', async () => {
    mockParams = { friendIds: 'f-martin', spokeOn: today };
    await render(<CaptureScreen />);
    await screen.findByText('What do you remember about Martín?');
    expect(screen.queryByText('Skip')).toBeNull();
    expect(screen.queryByText(/ of /)).toBeNull();
    expect(screen.queryByText(/Applies to all/)).toBeNull();
  });
});
