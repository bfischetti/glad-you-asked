import { act, render, screen } from '@testing-library/react-native';
import { Keyboard, Platform, Text } from 'react-native';

import { KeyboardFrame } from '../KeyboardFrame';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 34, left: 0, right: 0 }),
}));

const listeners: Record<string, (event: unknown) => void> = {};
beforeEach(() => {
  jest.spyOn(Keyboard, 'scheduleLayoutAnimation').mockImplementation(() => {});
  jest.spyOn(Keyboard, 'metrics').mockReturnValue(undefined);
  jest.spyOn(Keyboard, 'addListener').mockImplementation(((
    name: string,
    listener: (event: unknown) => void,
  ) => {
    listeners[name] = listener;
    return { remove: () => {} };
  }) as unknown as typeof Keyboard.addListener);
});

const realOS = Platform.OS;
afterEach(() => {
  Platform.OS = realOS;
});

describe('KeyboardFrame', () => {
  it.each([
    // iOS counts the bottom safe area in the keyboard's height; Android doesn't.
    ['ios', 'keyboardWillShow', 'keyboardWillHide', 294],
    ['android', 'keyboardDidShow', 'keyboardDidHide', 328],
  ] as const)('ends where the keyboard starts on %s', async (os, show, hide, padding) => {
    Platform.OS = os;
    await render(
      <KeyboardFrame>
        <Text>Save</Text>
      </KeyboardFrame>,
    );
    const frame = () => screen.getByTestId('keyboard-frame');
    expect(frame()).toHaveStyle({ paddingBottom: 0, flex: 1 });
    await act(async () => listeners[show]?.({ endCoordinates: { height: 328 } }));
    expect(frame()).toHaveStyle({ paddingBottom: padding, flex: 1 });
    await act(async () => listeners[hide]?.({ endCoordinates: { height: 328 } }));
    expect(frame()).toHaveStyle({ paddingBottom: 0 });
  });
});
