import { useMemo } from 'react';
import { Platform, useColorScheme } from 'react-native';

import { buildTheme, type UseTheme } from './tokens';

/** The design tokens for the device's appearance and platform. */
export const useTheme: UseTheme = () => {
  const scheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  return useMemo(() => buildTheme(scheme, Platform.OS === 'ios' ? 'ios' : 'android'), [scheme]);
};
