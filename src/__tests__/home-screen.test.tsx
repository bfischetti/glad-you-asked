import { render, screen } from '@testing-library/react-native';

import HomeScreen from '../../app/index';
import { t } from '@/i18n';

describe('HomeScreen placeholder', () => {
  it('shows the app name and placeholder text from i18n', async () => {
    await render(<HomeScreen />);
    expect(screen.getByText(t('app.name'))).toBeOnTheScreen();
    expect(screen.getByText(t('home.placeholder'))).toBeOnTheScreen();
  });
});
