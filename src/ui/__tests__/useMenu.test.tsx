import { fireEvent, render, screen } from '@testing-library/react-native';
import { Dimensions, Platform, Pressable } from 'react-native';

import { lightColors } from '@/theme/tokens';

import { useMenu } from '../useMenu';

jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual<object>('react-native-safe-area-context'),
  useSafeAreaInsets: () => ({ top: 24, bottom: 16, left: 0, right: 0 }),
}));

function Opener({ y }: { y?: number }) {
  const { open, menu } = useMenu('Martín', [
    { label: 'Rename', onPress: () => {} },
    { label: 'Delete', destructive: true, onPress: () => {} },
  ]);
  return (
    <>
      <Pressable testID="open" onPress={() => open(y)} />
      {menu}
    </>
  );
}

async function open(y?: number) {
  await render(<Opener y={y} />);
  await fireEvent.press(screen.getByTestId('open'));
}

const { height } = Dimensions.get('window');

beforeEach(() => void jest.replaceProperty(Platform, 'OS', 'android'));
afterEach(() => jest.restoreAllMocks());

it.each([
  ['below the header without a tap to go by', undefined, { top: 28 }],
  ['down from a tap in the upper half', 200, { top: 200, maxHeight: height - 200 - 24 }],
  ['up from a tap in the lower half', height - 50, { bottom: 50, maxHeight: height - 82 }],
])('opens %s, and stays on the screen', async (_, y, style) => {
  await open(y);
  expect(screen.getByTestId('menu')).toHaveStyle(style);
});

it('has an edge, as a card below it can have the same colour', async () => {
  await open();
  expect(screen.getByTestId('menu')).toHaveStyle({
    borderWidth: 1,
    borderColor: lightColors.border,
  });
});

it('shows what deletes in the danger colour', async () => {
  await open();
  expect(screen.getByText('Delete')).toHaveStyle({ color: lightColors.danger });
  expect(screen.getByText('Rename')).toHaveStyle({ color: lightColors.text });
});
