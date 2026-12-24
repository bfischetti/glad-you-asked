import { darkColors, lightColors } from '../tokens';

it("gives Android's own dialogs and pickers the accent of the theme", () => {
  const { ACCENT } = jest.requireActual<{ ACCENT: object }>('../../../plugins/withAndroidAccent');
  expect(ACCENT).toEqual({ light: lightColors.accent, dark: darkColors.accent });
});
