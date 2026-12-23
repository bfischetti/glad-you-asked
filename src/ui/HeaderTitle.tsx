import { Text } from 'react-native';

import { useTheme } from '@/theme/useTheme';

/** The app bar has a fixed height, so its title can't grow as far as other text. */
const MAX_SCALE = 1.5;

/** The app bar title on Android. The native one ignores the phone's text size. */
export function HeaderTitle({ children }: { children: string }) {
  const { colors, type } = useTheme();
  return (
    <Text
      accessibilityRole="header"
      numberOfLines={1}
      maxFontSizeMultiplier={MAX_SCALE}
      style={[type.heading, { color: colors.text }]}
    >
      {children}
    </Text>
  );
}
