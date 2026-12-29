import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Alert, Platform, ScrollView, TextInput } from 'react-native';

import CaptureScreen from '../../app/capture';
import { noteSaved } from '@/backup/noteSaved';
import WriteAboutScreen from '../../app/write';
import { keepDraft as keepDraftInNotebook } from '@/db/drafts';
import { addFriend, getFriend, listFriends, unarchiveFriend } from '@/db/friends';
import { friendUnarchived } from '@/notifications/reminders';
import { saveStandaloneNote } from '@/db/notes';
import { listTagUses } from '@/db/tags';
import { toLocalDate } from '@/domain/localDate';
import { haptic } from '@/ui/haptics';

const mockRouter = { push: jest.fn(), back: jest.fn(), dismissTo: jest.fn() };
let mockParams: Record<string, string> = {};

let mockRefocus: () => void = () => {};
let mockTransitionEnd: (event: { data: { closing: boolean } }) => void = () => {};
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual<typeof import('react')>('react');
  const navigation = {
    addListener: (_: string, listener: typeof mockTransitionEnd) => {
      mockTransitionEnd = listener;
      return () => {};
    },
  };
  return {
    useRouter: () => mockRouter,
    useLocalSearchParams: () => mockParams,
    useNavigation: () => navigation,
    // Runs on mount like a first focus; tests call mockRefocus() to come back to the screen.
    useFocusEffect: (effect: () => void) => {
      mockRefocus = effect;
      useEffect(() => effect(), [effect]);
    },
  };
});
jest.mock('@/db/drafts', () => ({
  findDraft: async () => null,
  findDrafts: async () => [],
  keepDraft: jest.fn(async () => {}),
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

  const capture = (friendId: string) => ({
    pathname: '/capture',
    params: { friendId, from: 'write' },
  });
  const comeBack = () => act(() => mockRefocus());

  it('opens Capture on one tap, and only once on a double tap', async () => {
    jest.mocked(listFriends).mockResolvedValue([ana, martin]);
    await render(<WriteAboutScreen />);
    await fireEvent.press(await screen.findByText('Martín'));
    await fireEvent.press(screen.getByText('Martín'));
    await fireEvent.press(screen.getByText('Ana'));
    expect(mockRouter.push.mock.calls).toEqual([[capture('f-martin')]]);
    expect(jest.mocked(haptic).mock.calls).toEqual([['selection']]);
  });

  it('offers no way to pick several, and no date', async () => {
    jest.mocked(listFriends).mockResolvedValue([ana, martin]);
    await render(<WriteAboutScreen />);
    await fireEvent.press(await screen.findByText('Martín'));
    expect(screen.queryByLabelText(/picked|Remove/)).toBeNull();
    expect(screen.queryByText(/^Spoke on/)).toBeNull();
    expect(screen.queryByText('Write')).toBeNull();
  });

  it('adds a new Friend and opens Capture for them', async () => {
    jest.mocked(listFriends).mockResolvedValue([martin]);
    jest.mocked(addFriend).mockResolvedValue(ana);
    await render(<WriteAboutScreen />);
    expect(await screen.findByText('Martín')).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByTestId('write-search'), 'Ana');
    await fireEvent.press(screen.getByText('Add “Ana”'));
    await waitFor(() => expect(mockRouter.push.mock.calls).toEqual([[capture('f-ana')]]));
    expect(addFriend).toHaveBeenCalledWith(expect.anything(), 'Ana');
  });

  it('adds the Friend only once when Add is tapped twice, also while Capture opens', async () => {
    jest.mocked(listFriends).mockResolvedValue([]);
    let finish: (f: typeof martin) => void = () => {};
    jest.mocked(addFriend).mockReturnValue(new Promise((resolve) => (finish = resolve)));
    await render(<WriteAboutScreen />);
    await screen.findByText('Type a name to add your first friend.');

    await fireEvent.changeText(screen.getByTestId('write-search'), 'Ana');
    await fireEvent.press(screen.getByText('Add “Ana”'));
    await fireEvent.press(screen.getByText('Add “Ana”'));
    await fireEvent(screen.getByTestId('write-search'), 'submitEditing');
    await act(async () => finish(ana));
    // She is in the list now, so the row says "another".
    await fireEvent.press(screen.getByText('Add another “Ana”'));
    await fireEvent(screen.getByTestId('write-search'), 'submitEditing');
    expect(addFriend).toHaveBeenCalledTimes(1);
    expect(mockRouter.push).toHaveBeenCalledTimes(1);
  });

  it('keeps the search for coming back, with the Friend just added', async () => {
    jest.mocked(listFriends).mockResolvedValue([]);
    jest.mocked(addFriend).mockResolvedValue(ana);
    const focus = jest.spyOn(TextInput.prototype, 'focus');
    await render(<WriteAboutScreen />);
    await fireEvent.changeText(screen.getByTestId('write-search'), 'Ana');
    await fireEvent.press(await screen.findByText('Add “Ana”'));
    await waitFor(() => expect(mockRouter.push).toHaveBeenCalledTimes(1));

    await comeBack();
    expect(screen.getByTestId('write-search').props.value).toBe('Ana');
    expect(focus).toHaveBeenCalledTimes(1);
    // Again once the screen is back, for Android's keyboard, and not after that.
    await act(() => mockTransitionEnd({ data: { closing: false } }));
    await act(() => mockTransitionEnd({ data: { closing: false } }));
    expect(focus).toHaveBeenCalledTimes(2);

    await fireEvent.press(screen.getByLabelText(/^Ana, /));
    expect(mockRouter.push).toHaveBeenCalledTimes(2);
  });

  it('says Friends could not be read instead of inviting a first Friend', async () => {
    jest.mocked(listFriends).mockRejectedValue(new Error('disk'));
    await render(<WriteAboutScreen />);
    expect(await screen.findByText("Couldn't open your notebook.")).toBeOnTheScreen();
    expect(screen.queryByText('Type a name to add your first friend.')).toBeNull();
  });

  it('unarchives an Archived friend with exactly the typed name and opens Capture', async () => {
    jest.mocked(listFriends).mockResolvedValue([lucia]);
    jest.mocked(unarchiveFriend).mockResolvedValue(undefined);
    await render(<WriteAboutScreen />);
    await fireEvent.changeText(screen.getByTestId('write-search'), 'lucia');
    await fireEvent.press(await screen.findByText('“Lucía” is archived · Unarchive'));
    await waitFor(() => expect(mockRouter.push.mock.calls).toEqual([[capture('f-lucia')]]));
    expect(unarchiveFriend).toHaveBeenCalledWith(expect.anything(), 'f-lucia');
    expect(friendUnarchived).toHaveBeenCalledWith(expect.anything(), 'f-lucia');
  });

  it('stays when the Friend could not be added, ready to try again', async () => {
    jest.mocked(listFriends).mockResolvedValue([]);
    jest.mocked(addFriend).mockRejectedValueOnce(new Error('disk')).mockResolvedValueOnce(ana);
    await render(<WriteAboutScreen />);
    await fireEvent.changeText(screen.getByTestId('write-search'), 'Ana');
    await fireEvent.press(await screen.findByText('Add “Ana”'));
    expect(await screen.findByText("Couldn't add Ana. Try again.")).toBeOnTheScreen();
    expect(mockRouter.push).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByText('Add “Ana”'));
    await waitFor(() => expect(mockRouter.push).toHaveBeenCalledTimes(1));
  });

  it('opens or adds on Return when it is clear who is meant, and else does nothing', async () => {
    jest.mocked(listFriends).mockResolvedValue([ana, martin]);
    jest.mocked(addFriend).mockResolvedValue({ ...ana, id: 'f-ben', name: 'Ben' });
    await render(<WriteAboutScreen />);
    await screen.findByText('Ana');
    const typeAndReturn = async (text: string) => {
      await fireEvent.changeText(screen.getByTestId('write-search'), text);
      await fireEvent(screen.getByTestId('write-search'), 'submitEditing');
    };
    await typeAndReturn('');
    await typeAndReturn('mart');
    expect(mockRouter.push).not.toHaveBeenCalled();
    await typeAndReturn('martin');
    expect(mockRouter.push.mock.calls).toEqual([[capture('f-martin')]]);
    await comeBack();
    await typeAndReturn('Ben');
    await waitFor(() => expect(mockRouter.push).toHaveBeenLastCalledWith(capture('f-ben')));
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
    mockParams = { friendId: 'f-martin', from: 'write' };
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

    await waitFor(() => expect(mockRouter.dismissTo.mock.calls).toEqual([['/']]));
    expect(mockRouter.back).not.toHaveBeenCalled();
    expect(saveStandaloneNote).toHaveBeenCalledWith(expect.anything(), {
      friendId: 'f-martin',
      spokeOn: toLocalDate(new Date()),
      bullets: ['Loves jazz', 'Ask about Rome #followup'],
    });
    expect(mockShowSnackbar).toHaveBeenCalledWith('Note saved');
    expect(jest.mocked(haptic).mock.calls).toEqual([['success']]);
    expect(noteSaved).toHaveBeenCalledTimes(1);
  });

  it('goes back to the search when there was no Note to save', async () => {
    // What the repository answers when every Bullet is empty.
    jest.mocked(saveStandaloneNote).mockResolvedValue(null);
    await render(<CaptureScreen />);
    await tapAfterPause(screen.getByTestId('capture-save'));
    await waitFor(() => expect(mockRouter.back).toHaveBeenCalledTimes(1));
    expect(mockRouter.dismissTo).not.toHaveBeenCalled();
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
    expect(mockRouter.dismissTo).not.toHaveBeenCalled();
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

    await waitFor(() => expect(mockRouter.dismissTo).toHaveBeenCalledTimes(1));
    expect(saveStandaloneNote).toHaveBeenCalledTimes(1);
  });

  it('goes back to the search without asking when nothing is written', async () => {
    await render(<CaptureScreen />);
    // Typed and deleted again, and another date: still nothing written.
    await fireEvent.changeText(await screen.findByTestId('bullet-0'), 'Lo');
    await fireEvent.changeText(screen.getByTestId('bullet-0'), '');
    await fireEvent(screen.getByTestId('spoke-on'), 'press');
    await fireEvent(screen.getByTestId('date-picker'), 'change', {}, new Date(2024, 0, 2, 12));
    await fireEvent.press(screen.getByTestId('modal-close'));
    await fireEvent.press(screen.getByTestId('modal-close'));
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
    expect(mockRouter.dismissTo).not.toHaveBeenCalled();
    expect(saveStandaloneNote).not.toHaveBeenCalled();
  });

  it.each([
    ['Home from "Write about…"', { from: 'write' }, 'dismissTo'],
    ['the Brief from there', {}, 'back'],
  ] as const)('asks before discarding, then goes to %s', async (_, from, leaves) => {
    mockParams = { friendId: 'f-martin', ...from };
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const answer = (text: string) =>
      act(async () => alert.mock.lastCall![2]!.find((b) => b.text === text)!.onPress?.());
    await render(<CaptureScreen />);
    await fireEvent.changeText(await screen.findByTestId('bullet-0'), 'Half a thought');
    await fireEvent.press(screen.getByTestId('modal-close'));
    expect(alert.mock.lastCall![0]).toBe('Keep this as a draft?');
    await answer('Keep writing');
    expect(screen.getByTestId('bullet-0').props.value).toBe('Half a thought');
    await fireEvent.press(screen.getByTestId('modal-close'));
    await answer('Discard');
    expect(mockRouter[leaves]).toHaveBeenCalledTimes(1);
    expect(mockRouter[leaves === 'back' ? 'dismissTo' : 'back']).not.toHaveBeenCalled();
    expect(saveStandaloneNote).not.toHaveBeenCalled();
    alert.mockRestore();
  });

  it('keeps a Draft and goes Home', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const keepDraft = () =>
      act(async () => alert.mock.lastCall![2]!.find((b) => b.text === 'Keep draft')!.onPress!());
    await render(<CaptureScreen />);
    await fireEvent.changeText(await screen.findByTestId('bullet-0'), 'Half a thought');
    await fireEvent.press(screen.getByTestId('modal-close'));

    // Leaving now would lose the text.
    jest.mocked(keepDraftInNotebook).mockRejectedValueOnce(new Error('disk'));
    await keepDraft();
    const error = "Couldn't keep this draft. Your text is still here.";
    expect(await screen.findByText(error)).toBeOnTheScreen();
    expect(mockRouter.dismissTo).not.toHaveBeenCalled();
    expect(screen.getByTestId('bullet-0').props.value).toBe('Half a thought');

    await fireEvent.press(screen.getByText('Try again'));
    await waitFor(() => expect(mockRouter.dismissTo.mock.calls).toEqual([['/']]));
    expect(mockShowSnackbar.mock.calls).toEqual([['Draft kept']]);
    expect(saveStandaloneNote).not.toHaveBeenCalled();
    alert.mockRestore();
  });

  it('puts Discard apart from the other two in the dialog of Android', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    await render(<CaptureScreen />);
    await fireEvent.changeText(await screen.findByTestId('bullet-0'), 'Half a thought');
    await fireEvent.press(screen.getByTestId('modal-close'));
    // The neutral, the negative and the positive button.
    expect(alert.mock.lastCall![2]!.map(({ text }) => text)).toEqual([
      'Discard',
      'Keep writing',
      'Keep draft',
    ]);
    alert.mockRestore();
    jest.replaceProperty(Platform, 'OS', 'ios');
  });

  it('saves with a date picked in Capture', async () => {
    jest.mocked(saveStandaloneNote).mockResolvedValue('n-1');
    await render(<CaptureScreen />);
    await fireEvent.changeText(await screen.findByTestId('bullet-0'), 'Loves jazz');
    await fireEvent(screen.getByTestId('spoke-on'), 'press');
    await fireEvent(
      screen.getByTestId('date-picker'),
      'change',
      {},
      new Date(`${yesterday}T12:00`),
    );
    expect(screen.getByText('Spoke on Yesterday')).toBeOnTheScreen();
    await tapAfterPause(screen.getByTestId('capture-save'));
    expect(saveStandaloneNote).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ spokeOn: yesterday }),
    );
  });

  it('ignores the second half of a double tap on the Friend, and has no counter', async () => {
    await render(<CaptureScreen />);
    await fireEvent.press(await screen.findByText('Save'));
    expect(mockRouter.back).not.toHaveBeenCalled();
    expect(saveStandaloneNote).not.toHaveBeenCalled();
    expect(screen.queryByText('Skip')).toBeNull();
    expect(screen.queryByText(/ of /)).toBeNull();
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
