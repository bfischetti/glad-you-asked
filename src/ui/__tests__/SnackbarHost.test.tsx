import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, Pressable, Text } from 'react-native';

import { motion } from '@/theme/tokens';

import { SnackbarHost, useSnackbar } from '../SnackbarHost';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 34, left: 0, right: 0 }),
}));

function Buttons() {
  const showSnackbar = useSnackbar();
  return ['Note saved', '2 notes saved'].map((message) => (
    <Pressable key={message} testID={message} onPress={() => showSnackbar(message)}>
      <Text>button</Text>
    </Pressable>
  ));
}

const wait = (ms: number) => act(async () => jest.advanceTimersByTime(ms));

beforeEach(async () => {
  jest.clearAllMocks();
  jest.useFakeTimers();
  jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
  await render(
    <SnackbarHost>
      <Buttons />
    </SnackbarHost>,
  );
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('SnackbarHost', () => {
  it('shows and announces a message, then hides it', async () => {
    await fireEvent.press(screen.getByTestId('Note saved'));
    expect(screen.getByText('Note saved')).toBeOnTheScreen();
    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledWith('Note saved');
    await wait(motion.snackbarMs);
    expect(screen.queryByText('Note saved')).toBeNull();
  });

  it('replaces the current message', async () => {
    await fireEvent.press(screen.getByTestId('Note saved'));
    await fireEvent.press(screen.getByTestId('2 notes saved'));
    expect(screen.queryByText('Note saved')).toBeNull();
    expect(screen.getByText('2 notes saved')).toBeOnTheScreen();
  });

  it('gives a repeated message its full time again', async () => {
    await fireEvent.press(screen.getByTestId('Note saved'));
    await wait(motion.snackbarMs - 1000);
    await fireEvent.press(screen.getByTestId('Note saved'));
    await wait(1500);
    expect(screen.getByText('Note saved')).toBeOnTheScreen();
    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledTimes(2);
  });
});
