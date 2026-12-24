import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import CaptureScreen from '../../app/capture';
import WriteAboutScreen from '../../app/write';
import { addFriend, getFriend, listFriends } from '@/db/friends';
import { saveStandaloneNote } from '@/db/notes';
import { listTagUses } from '@/db/tags';
import { toLocalDate } from '@/domain/localDate';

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
  default: () => null,
  DateTimePickerAndroid: { open: jest.fn() },
}));
jest.mock('@/i18n/device', () => ({
  deviceFormatContext: () => ({ locale: 'en-GB', uses24hourClock: true }),
}));
jest.mock('@/db/friends', () => ({
  listFriends: jest.fn(),
  getFriend: jest.fn(),
  addFriend: jest.fn(),
  unarchiveFriend: jest.fn(),
}));
jest.mock('@/db/notes', () => ({ saveStandaloneNote: jest.fn() }));
jest.mock('@/db/tags', () => ({ listTagUses: jest.fn() }));

const martin = {
  id: 'f-martin',
  name: 'Martín',
  archived: false,
  lastInTouch: null,
  hasNotes: false,
};
const lucia = { id: 'f-lucia', name: 'Lucía', archived: true, lastInTouch: null, hasNotes: true };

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

    await waitFor(() =>
      expect(mockRouter.replace).toHaveBeenCalledWith({
        pathname: '/capture',
        params: { friendId: 'f-ana' },
      }),
    );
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

    await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledTimes(1));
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
    await fireEvent.press(screen.getByText('Martín'));
    expect(mockRouter.replace).toHaveBeenCalledWith({
      pathname: '/capture',
      params: { friendId: 'f-martin' },
    });
  });

  it('explains how to start when there are no Friends', async () => {
    jest.mocked(listFriends).mockResolvedValue([]);
    await render(<WriteAboutScreen />);
    expect(await screen.findByText('Type a name to add your first friend.')).toBeOnTheScreen();
  });
});

describe('Capture', () => {
  beforeEach(() => {
    mockParams = { friendId: 'f-martin' };
    jest.mocked(getFriend).mockResolvedValue(martin);
    jest.mocked(listTagUses).mockResolvedValue([]);
  });

  it('asks about the Friend and defaults Spoke on to today', async () => {
    await render(<CaptureScreen />);
    expect(await screen.findByText('What do you remember about Martín?')).toBeOnTheScreen();
    expect(screen.getByText('Spoke on Today')).toBeOnTheScreen();
  });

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
    await fireEvent.press(screen.getByTestId('capture-save'));

    await waitFor(() => expect(mockRouter.back).toHaveBeenCalled());
    expect(saveStandaloneNote).toHaveBeenCalledWith(expect.anything(), {
      friendId: 'f-martin',
      spokeOn: toLocalDate(new Date()),
      bullets: ['Loves jazz', 'Ask about Rome #followup'],
    });
  });

  it('keeps the text and shows an error when saving fails', async () => {
    jest.mocked(saveStandaloneNote).mockRejectedValue(new Error('disk'));
    await render(<CaptureScreen />);
    await fireEvent.changeText(screen.getByTestId('bullet-0'), 'Loves jazz');
    await fireEvent.press(screen.getByTestId('capture-save'));

    expect(
      await screen.findByText("Couldn't save this note. Your text is still here."),
    ).toBeOnTheScreen();
    expect(mockRouter.back).not.toHaveBeenCalled();
    expect(screen.getByTestId('bullet-0').props.value).toBe('Loves jazz');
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
    await fireEvent.press(screen.getByTestId('capture-save'));
    await fireEvent.press(screen.getByTestId('capture-save'));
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
      expect(chips()).toEqual(['chip-followup', 'chip-situation', 'chip-sensitive']);
    });

    it('adds the most used free-form Tags after them', async () => {
      jest.mocked(listTagUses).mockResolvedValue([
        { tag: 'call', uses: 1 },
        { tag: 'work', uses: 4 },
      ]);
      await render(<CaptureScreen />);
      expect(await screen.findByText('#work')).toBeOnTheScreen();
      expect(chips().slice(3)).toEqual(['chip-work', 'chip-call']);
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

      await fireEvent(screen.getByTestId('bullet-0'), 'focus');
      expect(screen.getByTestId('chip-followup')).not.toBeSelected();
    });
  });
});
