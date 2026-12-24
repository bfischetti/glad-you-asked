import { fireEvent, render, screen } from '@testing-library/react-native';
import { Platform, ScrollView } from 'react-native';

import { FormScrollView } from '../FormScrollView';
import { TextField } from '../TextField';

const scrollTo = jest.fn();
beforeEach(() => {
  scrollTo.mockClear();
  jest.replaceProperty(Platform, 'OS', 'ios');
  jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation(scrollTo);
});
afterEach(() => jest.restoreAllMocks());

const layout = (y: number, height: number) => ({
  nativeEvent: { layout: { x: 0, y, width: 300, height } },
});

/** Name at 0 to 150 and Note at 170 to 470, in a view that is 600 high. */
async function form() {
  await render(
    <FormScrollView>
      <TextField testID="name" label="Name" value="Luis" />
      <TextField testID="note" label="Note" value="" lines={3} />
    </FormScrollView>,
  );
  const place = async (id: string, y: number, height: number) => {
    await fireEvent(screen.getByTestId(id).parent!, 'layout', layout(y, height));
    await fireEvent(screen.getByTestId(id), 'layout', layout(60, height - 60));
  };
  await fireEvent(screen.getByTestId('form-scroll'), 'layout', layout(0, 600));
  await place('name', 0, 150);
  await place('note', 170, 300);
  return {
    place,
    keyboard: (height: number) =>
      fireEvent(screen.getByTestId('form-scroll'), 'layout', layout(0, height)),
    textHeight: (id: string, height: number) =>
      fireEvent(screen.getByTestId(id), 'contentSizeChange', {
        nativeEvent: { contentSize: { width: 300, height } },
      }),
  };
}

it('scrolls to the next field when it gets the focus under the keyboard', async () => {
  const { keyboard } = await form();
  await fireEvent(screen.getByTestId('name'), 'focus');
  await keyboard(320);
  expect(scrollTo).not.toHaveBeenCalled();
  await fireEvent(screen.getByTestId('note'), 'focus');
  await fireEvent(screen.getByTestId('name'), 'blur');
  expect(scrollTo).toHaveBeenLastCalledWith({ y: 150, animated: true });
});

it('scrolls when the keyboard opens over the focused field, or the field grows', async () => {
  const { keyboard, place } = await form();
  await fireEvent(screen.getByTestId('note'), 'focus');
  expect(scrollTo).not.toHaveBeenCalled();
  await keyboard(400);
  expect(scrollTo).toHaveBeenLastCalledWith({ y: 70, animated: true });
  await place('note', 170, 340);
  expect(scrollTo).toHaveBeenLastCalledWith({ y: 110, animated: true });
});

it('shows the text of a field that is taller than what is left, not its empty lines', async () => {
  const { keyboard, textHeight } = await form();
  await textHeight('note', 80);
  await fireEvent(screen.getByTestId('note'), 'focus');
  await keyboard(200);
  // The label, the first line and its padding: 60 + 80 + 24.
  expect(scrollTo).toHaveBeenLastCalledWith({ y: 170 + 164 - 200, animated: true });
});

it('leaves the form alone without a focused field, and on Android', async () => {
  const { keyboard } = await form();
  await keyboard(100);
  await fireEvent(screen.getByTestId('note'), 'focus');
  await fireEvent(screen.getByTestId('note'), 'blur');
  scrollTo.mockClear();
  await keyboard(90);
  jest.replaceProperty(Platform, 'OS', 'android');
  await fireEvent(screen.getByTestId('note'), 'focus');
  expect(scrollTo).not.toHaveBeenCalled();
});
