import { render, screen } from '@testing-library/react-native';

import { PrimaryButton } from '../PrimaryButton';

it('is read out as its label only, without the icon', async () => {
  await render(<PrimaryButton label="Write" trailingIcon="arrow-forward" onPress={() => {}} />);
  expect(screen.getByRole('button').props.accessibilityLabel).toBe('Write');
});
