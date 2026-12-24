import { render, screen } from '@testing-library/react-native';
import * as ReactNative from 'react-native';

const { Platform } = ReactNative;
// Before it loads, because the list reads the platform once.
jest.replaceProperty(Platform, 'OS', 'android');
const { ChoiceRow, SwitchRow } =
  jest.requireActual<typeof import('../GroupedList')>('../GroupedList');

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

// Android's own track almost disappeared in dark. The thumb is the phone's.
it.each([
  ['light', '#8F857A'],
  ['dark', '#7E7469'],
] as const)('shows the track of a switch that is off in %s', async (scheme, track) => {
  jest.spyOn(ReactNative, 'useColorScheme').mockReturnValue(scheme);
  expect(await switchColors(false)).toEqual({ thumb: undefined, track });
});

it('puts the radio button of an option level with its name in large text', async () => {
  const { Dimensions } = ReactNative;
  const original = Dimensions.get('window');
  Dimensions.set({ window: { ...original, fontScale: 2 } });
  await render(<ChoiceRow testID="one" label="One" checked={false} onPress={() => {}} />);
  expect(screen.getByTestId('one')).toHaveStyle({ alignItems: 'flex-start' });
  expect(screen.getByTestId('one-mark', { includeHiddenElements: true })).toHaveStyle({
    height: 48,
  });
  Dimensions.set({ window: original });
});
