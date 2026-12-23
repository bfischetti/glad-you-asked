import type { Stack } from 'expo-router';
import type { ComponentProps } from 'react';

import { useTheme } from '@/theme/useTheme';

type HeaderOptions = Exclude<
  ComponentProps<typeof Stack.Screen>['options'],
  ((...args: never[]) => unknown) | undefined
>;

/** The native header in the app's colours. The back button and title font stay native. */
export function useHeaderOptions(): HeaderOptions {
  const { colors } = useTheme();
  return {
    headerShown: true,
    headerShadowVisible: false,
    headerStyle: { backgroundColor: colors.background },
    headerLargeStyle: { backgroundColor: colors.background },
    headerTintColor: colors.accentText,
    headerTitleStyle: { color: colors.text },
    headerLargeTitleStyle: { color: colors.text },
    contentStyle: { backgroundColor: colors.background },
  };
}
