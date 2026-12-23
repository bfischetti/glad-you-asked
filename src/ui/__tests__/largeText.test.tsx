import { render, screen } from '@testing-library/react-native';

import { ModalHeader } from '../ModalHeader';
import { PrimaryButton } from '../PrimaryButton';

const cap = (text: string) => screen.getByText(text).props.maxFontSizeMultiplier;

it('caps the text of the bars around the content, so large text leaves room for it', async () => {
  await render(
    <>
      <ModalHeader
        title="Write about…"
        onClose={() => {}}
        action={{ label: 'Skip', onPress() {} }}
      />
      <PrimaryButton size="compact" label="Write" onPress={() => {}} />
      <PrimaryButton label="Add note" onPress={() => {}} />
    </>,
  );
  expect(['Cancel', 'Write about…', 'Skip', 'Write'].map(cap)).toEqual([1.5, 1.5, 1.5, 1.5]);
  // A button at the bottom of a screen scales like the text above it.
  expect(cap('Add note')).toBeUndefined();
});
