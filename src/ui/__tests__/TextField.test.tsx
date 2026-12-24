import { fireEvent, render, screen } from '@testing-library/react-native';
import { createRef, type ComponentRef } from 'react';
import { Platform, type TextInput } from 'react-native';

import { TextField } from '../TextField';

/** Opens a field that focuses itself, and spies on what it selects. */
async function open(os: 'ios' | 'android', props: { selectTextOnFocus?: boolean }) {
  jest.replaceProperty(Platform, 'OS', os);
  const ref = createRef<ComponentRef<typeof TextInput>>();
  await render(
    <TextField ref={ref} testID="field" label="Name" value="Zoë" autoFocus {...props} />,
  );
  const setSelection = jest.fn();
  ref.current!.setSelection = setSelection;
  return { focus: () => fireEvent(screen.getByTestId('field'), 'focus'), setSelection };
}

afterEach(() => jest.restoreAllMocks());

it('selects the text when it opens on iOS, but not again when tapped later', async () => {
  const { focus, setSelection } = await open('ios', { selectTextOnFocus: true });
  await focus();
  expect(setSelection).toHaveBeenCalledWith(0, 3);
  await focus();
  expect(setSelection).toHaveBeenCalledTimes(1);
});

it('leaves it to Android, which does it by itself, and only does it when asked', async () => {
  const android = await open('android', { selectTextOnFocus: true });
  await android.focus();
  expect(android.setSelection).not.toHaveBeenCalled();
  await screen.unmount();
  const ios = await open('ios', {});
  await ios.focus();
  expect(ios.setSelection).not.toHaveBeenCalled();
});
