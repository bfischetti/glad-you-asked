import { fireEvent, render, screen } from '@testing-library/react-native';

import HomeScreen from '../../app/index';
import { t } from '@/i18n';

const mockPush = jest.fn();

jest.mock('expo-router', () => {
  const { View } = jest.requireActual('react-native');
  return {
    // Renders the native header's title and right button in place.
    Stack: {
      Screen: ({ options }: { options: { title: string; headerRight: () => React.ReactNode } }) => (
        <View accessibilityLabel={options.title}>{options.headerRight()}</View>
      ),
    },
    useRouter: () => ({ push: mockPush }),
  };
});
jest.mock('@expo/vector-icons/Ionicons', () => () => null);

describe('HomeScreen placeholder', () => {
  it('shows the app name, placeholder text and Settings button from i18n', async () => {
    await render(<HomeScreen />);
    expect(screen.getByLabelText(t('app.name'))).toBeOnTheScreen();
    expect(screen.getByText(t('home.placeholder'))).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: t('home.settings') })).toBeOnTheScreen();
  });

  it('opens "Write about…" from the primary action', async () => {
    await render(<HomeScreen />);
    await fireEvent.press(screen.getByText('Write about…'));
    expect(mockPush).toHaveBeenCalledWith('/write');
  });
});
