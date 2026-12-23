import { renderHook } from '@testing-library/react-native';
import * as ReactNative from 'react-native';

import { colors } from '@/theme/tokens';

import { useHeaderOptions } from '../useHeaderOptions';

const { Platform } = ReactNative;

const optionsFor = async (options?: { largeTitle: boolean }) =>
  (await renderHook(() => useHeaderOptions(options))).result.current;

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
});
