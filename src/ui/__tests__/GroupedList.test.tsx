import { render, screen } from '@testing-library/react-native';
import { Dimensions, StyleSheet } from 'react-native';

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

describe('the note after the name of an option', () => {
  const option = (
    <ChoiceRow
      testID="option"
      label="Encrypted"
      labelNote="(recommended)"
      description="With words."
      checked
      onPress={() => {}}
    />
  );

  it.each([1, 2])('follows it on the line, in the same size: text at %s', async (fontScale) => {
    withFontScale(fontScale);
    await render(option);
    expect(screen.getByText('Encrypted (recommended)')).toBeOnTheScreen();
  });

  it('stops growing at twice its size, on lines of its own', async () => {
    withFontScale(3);
    await render(option);
    const { fontSize, lineHeight } = StyleSheet.flatten(screen.getByText('Encrypted').props.style);
    expect(screen.getByText('(recommended)')).toHaveStyle({
      fontSize: fontSize * (2 / 3),
      lineHeight: lineHeight * (2 / 3),
    });
  });

  it('is read out with the name', async () => {
    await render(option);
    expect(screen.getByLabelText('Encrypted (recommended), With words.')).toBeOnTheScreen();
  });
});

it.each([
  [1.3, 'center', undefined],
  [3, 'flex-start', 72],
] as const)(
  'puts the mark level with the name in large text: %s',
  async (fontScale, align, height) => {
    withFontScale(fontScale);
    await render(
      <ChoiceRow testID="one" label="One" description="Long." checked onPress={() => {}} />,
    );
    expect(screen.getByTestId('one')).toHaveStyle({ alignItems: align });
    const mark = StyleSheet.flatten(
      screen.getByTestId('one-mark', { includeHiddenElements: true }).props.style,
    );
    expect(mark?.height).toBe(height);
  },
);
