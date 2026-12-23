import type { Stack } from 'expo-router';
import type { ComponentProps } from 'react';
import { Platform } from 'react-native';

import { useTheme } from '@/theme/useTheme';

type HeaderOptions = Exclude<
  ComponentProps<typeof Stack.Screen>['options'],
  ((...args: never[]) => unknown) | undefined
>;

/** From iOS 26, a header with any background colour doesn't draw its large title. */
const backgroundHidesLargeTitle = () =>
  Platform.OS === 'ios' && parseInt(String(Platform.Version), 10) >= 26;

/** The native header in the app's colours. The back button and title font stay native. */
export function useHeaderOptions({ largeTitle = false } = {}): HeaderOptions {
  const { colors, scheme } = useTheme();
  const background = { backgroundColor: colors.background };
  return {
    headerShown: true,
    headerShadowVisible: false,
    headerLargeTitleEnabled: largeTitle,
    // Without a background, the screen's own (`contentStyle`) shows through.
    ...(largeTitle && backgroundHidesLargeTitle()
      ? {}
      : { headerStyle: background, headerLargeStyle: background }),
    // Otherwise the native back button stays light in dark mode.
    headerUserInterfaceStyle: scheme,
    headerTintColor: colors.accentText,
    headerTitleStyle: { color: colors.text },
    headerLargeTitleStyle: { color: colors.text },
    contentStyle: background,
  };
}
