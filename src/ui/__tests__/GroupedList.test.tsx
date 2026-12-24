import { render, screen } from '@testing-library/react-native';
import { Dimensions } from 'react-native';

import { size, space } from '@/theme/tokens';

import { ChoiceRow, Rows, Section, SwitchRow } from '../GroupedList';

const mockIcon = jest.fn((_props: { size: number }) => null);
jest.mock('@expo/vector-icons/Ionicons', () => (props: { size: number }) => mockIcon(props));

const choices = (
  <>
    <ChoiceRow label="One" checked onPress={() => {}} />
    <ChoiceRow label="Two" checked={false} onPress={() => {}} />
  </>
);

beforeEach(() => mockIcon.mockClear());

const original = Dimensions.get('window');
afterAll(() => Dimensions.set({ window: original }));

const withFontScale = (fontScale: number) => Dimensions.set({ window: { ...original, fontScale } });

describe('Section', () => {
  it('separates the rows of a component that renders several', async () => {
    const Three = () => (
      <Rows>
        <ChoiceRow label="One" checked onPress={() => {}} />
        <ChoiceRow label="Two" checked={false} onPress={() => {}} />
        <ChoiceRow label="Three" checked={false} onPress={() => {}} />
      </Rows>
    );
    await render(
      <Section>
        <Three />
      </Section>,
    );
    expect(screen.getAllByTestId('row-separator')).toHaveLength(2);
  });
});

describe('row icons', () => {
  it.each([
    [1, size.icon],
    [1.5, size.icon * 1.5],
    // The largest text sizes would leave no room for the label.
    [3.1, size.icon * 2],
  ])('at text scale %s are %s wide', async (fontScale, expected) => {
    withFontScale(fontScale);
    await render(choices);
    expect(mockIcon).toHaveBeenCalledWith(expect.objectContaining({ size: expected }));
  });
});

it.each([
  ['centred on a label of one line', 1, size.minTapTarget - 2 * space.sm],
  ['level with the first line of large text', 3, null],
])('puts the switch %s', async (_, fontScale, expected) => {
  withFontScale(fontScale);
  await render(<SwitchRow testID="lock" label="App lock" on onToggle={() => {}} />);
  const { lineHeight } = screen.getByText('App lock').props.style.flat(9)[0];
  expect(screen.getByTestId('lock-control', { includeHiddenElements: true })).toHaveStyle({
    height: expected ?? lineHeight * fontScale,
    justifyContent: 'center',
  });
});

it('leaves the track of a switch that is off to iOS', async () => {
  await render(<SwitchRow testID="lock" label="App lock" on={false} onToggle={() => {}} />);
  const control = screen.getByTestId('lock-control', { includeHiddenElements: true });
  const native = control.children[0] as typeof control;
  expect(native.props.onTintColor).toBe('#A84B24');
  expect(native.props.tintColor).toBeUndefined();
});
