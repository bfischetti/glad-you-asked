import { act, fireEvent, render, screen } from '@testing-library/react-native';
import {
  Alert,
  Animated,
  AppState,
  BackHandler,
  Platform,
  StyleSheet,
  TextInput,
} from 'react-native';

import type { SqlDatabase } from '@/db/tx';
import { confirm } from '@/ui/dialogs';

import { isLocked, keepCovered, loadAppLock, unlock, whenUncovered } from '../appLock';
import { AppLockGate } from '../AppLockGate';
import { authenticate, openPasscodeSettings } from '../authenticate';

jest.mock('../authenticate', () => ({ authenticate: jest.fn(), openPasscodeSettings: jest.fn() }));
const mockAlerts = jest.fn();
jest.mock('../hideAlerts', () => ({
  hideAlerts: () => {
    mockAlerts('hide');
    return () => mockAlerts('show');
  },
}));
jest.mock('../hideInAppSwitcher', () => ({ hideInAppSwitcher: jest.fn(() => () => {}) }));
let mockStored = 'on';
jest.mock('@/db/settings', () => ({ getAppLock: async () => mockStored === 'on' }));
jest.mock('react-native-screens', () => ({
  FullWindowOverlay: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

type Answer = Awaited<ReturnType<typeof authenticate>>;
let phoneState: (state: 'active' | 'inactive' | 'background') => Promise<void>;
const later = (ms: number) => act(async () => jest.advanceTimersByTime(ms));
const phoneSays = (answer: Answer) => jest.mocked(authenticate).mockResolvedValue(answer);

/** The app starts, with a Note half written. */
async function start(stored: 'on' | 'off' = 'on') {
  mockStored = stored;
  await loadAppLock({} as SqlDatabase);
  const listen = jest.spyOn(AppState, 'addEventListener');
  await render(
    <AppLockGate>
      <TextInput testID="note" defaultValue="Loves ja" />
    </AppLockGate>,
  );
  phoneState = (state) =>
    act(async () => {
      listen.mock.calls
        .filter(([event]) => event === 'change')
        .at(-1)![1](state);
    });
}
/** Started and unlocked. */
async function open() {
  phoneSays('allowed');
  await start();
  await later(1000);
  jest.mocked(authenticate).mockClear();
}
const leaveFor = async (ms: number) => {
  await phoneState('inactive');
  await phoneState('background');
  await later(ms);
  await phoneState('active');
};
const note = () => screen.queryByTestId('note');
const hiddenNote = () => screen.queryByTestId('note', { includeHiddenElements: true });
/** What the eye sees. `toBeVisible` also fails for what is only hidden from screen readers. */
const opacity = () => StyleSheet.flatten(hiddenNote()!.parent!.props.style).opacity ?? 1;

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  AppState.currentState = 'active';
  phoneSays('refused');
});
afterEach(() => {
  unlock();
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe.each(['ios', 'android'] as const)('App lock on %s', (os) => {
  beforeEach(() => void jest.replaceProperty(Platform, 'OS', os));

  it('does nothing while it is off', async () => {
    await start('off');
    await phoneState('inactive');
    expect(note()).toBeOnTheScreen();
    await leaveFor(3_600_000);
    expect(note()).toBeOnTheScreen();
    expect(authenticate).not.toHaveBeenCalled();
  });

  it('starts locked, asks once by itself, and again only with the button', async () => {
    await start();
    expect(screen.getByTestId('lock-screen')).toBeOnTheScreen();
    expect(note()).toBeNull();
    expect(authenticate).toHaveBeenCalledTimes(1);
    expect(authenticate).toHaveBeenCalledWith('Unlock your notebook');
    // The prompt closes.
    await phoneState('inactive');
    await phoneState('active');
    expect(authenticate).toHaveBeenCalledTimes(1);
    phoneSays('allowed');
    await fireEvent.press(screen.getByTestId('lock-unlock'));
    await later(1000);
    expect(screen.queryByTestId('lock-screen')).toBeNull();
    expect(note()).toBeOnTheScreen();
  });

  it('locks after more than a minute away, and keeps what is underneath', async () => {
    await open();
    await fireEvent.changeText(note()!, 'Loves jazz');
    const before = hiddenNote();
    await leaveFor(60_000);
    await later(1000);
    expect(note()).toBeOnTheScreen();
    expect(authenticate).not.toHaveBeenCalled();
    phoneSays('refused');
    await leaveFor(60_001);
    expect(screen.getByTestId('lock-screen')).toBeOnTheScreen();
    expect(note()).toBeNull();
    expect(hiddenNote()).toBe(before);
    expect(authenticate).toHaveBeenCalledTimes(1);
  });

  it('shows the lock screen again after the last one faded out', async () => {
    const timing = jest.spyOn(Animated, 'timing');
    await open();
    // What a phone does, and Jest doesn't: the value the fade ended at arrives late, once the
    // cover is gone. The next cover started out invisible, over a notebook anyone could read.
    const faded = timing.mock.calls.map(([value]) => value as Animated.Value);
    expect(faded).not.toHaveLength(0);
    await act(async () => faded.forEach((value) => value.setValue(0)));
    phoneSays('refused');
    await leaveFor(60_001);
    expect(authenticate).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('lock-screen')).toBeVisible();
    expect(screen.getByTestId('lock-unlock')).toBeVisible();
  });

  it('hides the notebook itself too, in case nothing covers it', async () => {
    await start();
    expect(opacity()).toBe(0);
    phoneSays('allowed');
    await fireEvent.press(screen.getByTestId('lock-unlock'));
    await later(1000);
    expect(opacity()).toBe(1);
    await phoneState('inactive');
    expect(opacity()).toBe(0);
    await phoneState('active');
    await later(1000);
    expect(opacity()).toBe(1);
  });

  it('covers at once when the app is left while the lock screen fades out', async () => {
    await start();
    await act(async () => unlock());
    await later(10);
    await phoneState('inactive');
    await later(1000);
    expect(note()).toBeNull();
    expect(opacity()).toBe(0);
    expect(
      screen.getAllByTestId('privacy-cover', { includeHiddenElements: true }).length,
    ).toBeGreaterThan(0);
  });

  it('locks in the same step as it comes back, so that nothing opens in between', async () => {
    await open();
    await phoneState('inactive');
    await phoneState('background');
    const steps: string[] = [];
    void whenUncovered().then(() => steps.push(isLocked() ? 'open while locked' : 'open'));
    await later(60_001);
    phoneSays('refused');
    await phoneState('active');
    expect(steps).toEqual([]);
    await act(async () => unlock());
    expect(steps).toEqual(['open']);
  });

  it('does not count a system prompt as leaving', async () => {
    await open();
    await phoneState('inactive');
    await later(3_600_000);
    await phoneState('active');
    await later(1000);
    expect(isLocked()).toBe(false);
  });

  it('covers the app while it is not active', async () => {
    await open();
    await phoneState('inactive');
    expect(
      screen.getAllByTestId('privacy-cover', { includeHiddenElements: true }).length,
    ).toBeGreaterThan(0);
    expect(note()).toBeNull();
    await phoneState('active');
    await later(1000);
    expect(screen.queryByTestId('privacy-cover', { includeHiddenElements: true })).toBeNull();
    expect(note()).toBeOnTheScreen();
  });

  it('asks again on every return, but does not loop when its own prompt leaves the app', async () => {
    await start();
    await leaveFor(1000);
    expect(authenticate).toHaveBeenCalledTimes(2);
    let answer = (_: Answer) => {};
    jest.mocked(authenticate).mockReturnValue(new Promise((done) => (answer = done)));
    await fireEvent.press(screen.getByTestId('lock-unlock'));
    await phoneState('background');
    await act(async () => answer('refused'));
    await phoneState('active');
    expect(authenticate).toHaveBeenCalledTimes(3);
  });

  it('is unlocked after a prompt that took more than a minute', async () => {
    let answer = (_: Answer) => {};
    jest.mocked(authenticate).mockReturnValue(new Promise((done) => (answer = done)));
    await start();
    await phoneState('background');
    await later(90_000);
    await act(async () => answer('allowed'));
    await phoneState('active');
    await later(1000);
    expect(note()).toBeOnTheScreen();
    expect(authenticate).toHaveBeenCalledTimes(1);
  });

  it('stays locked without a passcode, says why, and checks again on return', async () => {
    phoneSays('noPasscode');
    await start();
    expect(
      screen.getByText('App lock needs a passcode on this phone. Set one to open your notebook.'),
    ).toBeOnTheScreen();
    expect(screen.queryByText('Unlock')).toBeNull();
    await fireEvent.press(screen.getByText('Open phone settings'));
    expect(openPasscodeSettings).toHaveBeenCalledTimes(1);
    phoneSays('allowed');
    await leaveFor(20_000);
    await later(1000);
    expect(note()).toBeOnTheScreen();
  });

  it('stays up while a screen opens from a notification', async () => {
    await start();
    let release = () => {};
    await act(async () => {
      release = keepCovered();
      unlock();
    });
    await later(1000);
    expect(note()).toBeNull();
    await act(async () => release());
    await later(1000);
    expect(note()).toBeOnTheScreen();
  });

  it('hides open alerts from leaving the app until it is unlocked', async () => {
    await open();
    mockAlerts.mockClear();
    phoneSays('refused');
    await phoneState('inactive');
    expect(mockAlerts.mock.calls).toEqual([['hide']]);
    await phoneState('background');
    await later(60_001);
    await phoneState('active');
    await later(1000);
    expect(mockAlerts.mock.calls).toEqual([['hide']]);
    await act(async () => unlock());
    await later(1000);
    expect(mockAlerts.mock.calls).toEqual([['hide'], ['show']]);
  });

  it('opens no dialog while locked, and an open one can only be cancelled', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    await open();
    const asked = confirm({ title: 'Delete Martín?', confirmLabel: 'Delete' });
    await act(async () => {});
    phoneSays('refused');
    await leaveFor(60_001);
    alert.mock.lastCall![2]![1]!.onPress!();
    expect(await asked).toBe(false);
    alert.mockClear();
    const waiting = confirm({ title: 'Replace everything?', confirmLabel: 'Replace' });
    await act(async () => {});
    expect(alert).not.toHaveBeenCalled();
    await act(async () => unlock());
    expect(alert).toHaveBeenCalledTimes(1);
    alert.mock.lastCall![2]![1]!.onPress!();
    expect(await waiting).toBe(true);
  });
});

it('leaves the app with Android back', async () => {
  jest.replaceProperty(Platform, 'OS', 'android');
  const exit = jest.spyOn(BackHandler, 'exitApp').mockImplementation(() => true);
  await start();
  await fireEvent(screen.getByTestId('lock-screen'), 'requestClose');
  expect(exit).toHaveBeenCalledTimes(1);
});
