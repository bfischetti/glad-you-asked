import { render, renderHook, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import * as ReactNative from 'react-native';

import { colors } from '@/theme/tokens';

import { useHeaderOptions } from '../useHeaderOptions';

const { Platform } = ReactNative;

const optionsFor = async (options?: { largeTitle: boolean }) =>
  (await renderHook(() => useHeaderOptions(options))).result.current;

beforeEach(() => jest.spyOn(ReactNative, 'useColorScheme').mockReturnValue('light'));
afterEach(() => jest.restoreAllMocks());

describe('useHeaderOptions', () => {
  it('leaves the background out for a large title from iOS 26, where it hides the title', async () => {
    jest.spyOn(Platform, 'Version', 'get').mockReturnValue('27.3');
    const options = await optionsFor({ largeTitle: true });
    expect(options).toMatchObject({ headerLargeTitleEnabled: true });
    expect(options).not.toHaveProperty('headerStyle');
    expect(options).not.toHaveProperty('headerLargeStyle');
  });

  it('keeps the background everywhere else', async () => {
    const background = { backgroundColor: colors.light.background };
    jest.spyOn(Platform, 'Version', 'get').mockReturnValue('27.3');
    expect(await optionsFor()).toMatchObject({ headerStyle: background });
    jest.spyOn(Platform, 'Version', 'get').mockReturnValue('18.5');
    expect(await optionsFor({ largeTitle: true })).toMatchObject({
      headerStyle: background,
      headerLargeStyle: background,
    });
  });

  it('tells the native header to follow dark mode, back button included', async () => {
    expect(await optionsFor()).toMatchObject({ headerUserInterfaceStyle: 'light' });
    jest.spyOn(ReactNative, 'useColorScheme').mockReturnValue('dark');
    expect(await optionsFor()).toMatchObject({ headerUserInterfaceStyle: 'dark' });
  });

  it('grows the title with the text size on Android, up to 1.5 times', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    const { headerTitle } = await optionsFor();
    if (typeof headerTitle !== 'function') throw new Error('Expected a title component');
    await render(headerTitle({ children: 'Settings' }) as ReactElement);
    const title = screen.getByRole('header', { name: 'Settings' });
    expect(title).toHaveProp('maxFontSizeMultiplier', 1.5);
    expect(title).not.toHaveProp('allowFontScaling', false);
    expect(title).toHaveStyle({ color: colors.light.text });
  });

  it('leaves the title to iOS, where a custom one would replace the large title', async () => {
    expect(await optionsFor({ largeTitle: true })).not.toHaveProperty('headerTitle');
    expect(await optionsFor()).not.toHaveProperty('headerTitle');
  });
});
