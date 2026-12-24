import { act, render, screen } from '@testing-library/react-native';
import { Keyboard, Text } from 'react-native';

import { KeyboardFrame } from '../KeyboardFrame';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 34, left: 0, right: 0 }),
}));

describe('KeyboardFrame on iOS', () => {
  it('ends where the keyboard starts, without counting the bottom safe area twice', async () => {
    const listeners: Record<string, (event: unknown) => void> = {};
    jest.spyOn(Keyboard, 'scheduleLayoutAnimation').mockImplementation(() => {});
    jest.spyOn(Keyboard, 'metrics').mockReturnValue(undefined);
    jest.spyOn(Keyboard, 'addListener').mockImplementation(((
      name: string,
      listener: (event: unknown) => void,
    ) => {
      listeners[name] = listener;
      return { remove: () => {} };
    }) as unknown as typeof Keyboard.addListener);

    await render(
      <KeyboardFrame>
        <Text>Save</Text>
      </KeyboardFrame>,
    );
    const frame = () => screen.getByTestId('keyboard-frame');
    expect(frame()).toHaveStyle({ paddingBottom: 0 });

    await act(async () => listeners.keyboardWillShow?.({ endCoordinates: { height: 328 } }));
    expect(frame()).toHaveStyle({ paddingBottom: 294 });

    await act(async () => listeners.keyboardWillHide?.({ endCoordinates: { height: 328 } }));
    expect(frame()).toHaveStyle({ paddingBottom: 0 });
  });
});
