import { render, screen } from '@testing-library/react-native';
import * as ReactNative from 'react-native';

const { Platform } = ReactNative;
// Before it loads, because the list reads the platform once.
jest.replaceProperty(Platform, 'OS', 'android');
const { SwitchRow } = jest.requireActual<typeof import('../GroupedList')>('../GroupedList');

/** The colours the native switch gets. */
const switchColors = async (on: boolean) => {
  await render(<SwitchRow testID="lock" label="App lock" on={on} onToggle={() => {}} />);
  const control = screen.getByTestId('lock-control', { includeHiddenElements: true });
  const { thumbTintColor, trackTintColor } = (control.children[0] as typeof control).props;
  return { thumb: thumbTintColor, track: trackTintColor };
};

afterEach(() => jest.mocked(ReactNative.useColorScheme).mockRestore?.());

// In dark, the colour on accent is almost the background's: the thumb looked cut out.
it.each([
  ['light', { thumb: '#FFFFFF', track: '#A84B24' }],
  ['dark', { thumb: '#F2ECE4', track: '#E8916A' }],
] as const)('shows the thumb of a switch that is on in %s', async (scheme, expected) => {
  jest.spyOn(ReactNative, 'useColorScheme').mockReturnValue(scheme);
  expect(await switchColors(true)).toEqual(expected);
});

it('leaves a switch that is off to the phone', async () => {
  expect((await switchColors(false)).thumb).toBeUndefined();
});
